<?php
/**
 * API ENDPOINT: CREAR O CANCELAR ORDEN DE COMPRA (RFP-04)
 */
require_once __DIR__ . '/../config/security.php';
$user = requirePermission('ordenes_compra', 'COMPRAS');

$data = getJsonInput();
$action = trim($data['action'] ?? 'create');

try {
    $db = getDB();

    if ($action === 'cancel') {
        $ocId = intval($data['id'] ?? 0);
        $stmt = $db->prepare("SELECT folio_oc, estado FROM ordenes_compra WHERE id = ?");
        $stmt->execute([$ocId]);
        $oc = $stmt->fetch();
        if (!$oc) {
            jsonResponse(['success' => false, 'error' => 'Orden de compra no encontrada.'], 404);
        }
        if ($oc['estado'] === 'RECIBIDA') {
            jsonResponse(['success' => false, 'error' => 'No se puede cancelar una orden ya recepcionada.'], 400);
        }
        $db->prepare("UPDATE ordenes_compra SET estado = 'CANCELADA' WHERE id = ?")->execute([$ocId]);
        logAuditServer($db, 'CANCELACION_OC', 'COMPRAS', "Cancelación de Orden de Compra {$oc['folio_oc']}", $user);
        jsonResponse(['success' => true, 'message' => "Orden {$oc['folio_oc']} cancelada."]);
    }

    $proveedorId = intval($data['proveedor_id'] ?? 0);
    $fechaEsperada = trim($data['fecha_esperada'] ?? date('Y-m-d', strtotime('+5 days')));
    $observaciones = trim($data['observaciones'] ?? '');
    $items = $data['items'] ?? [];

    if ($proveedorId <= 0 || empty($items) || !is_array($items)) {
        jsonResponse(['success' => false, 'error' => 'Debe seleccionar un proveedor y al menos un producto/insumo.'], 400);
    }

    $db->beginTransaction();

    $subtotalNeto = 0;
    $validatedItems = [];
    foreach ($items as $it) {
        $prodId = intval($it['producto_id'] ?? 0);
        $cant = intval($it['cantidad'] ?? 0);
        $precioUnit = max(1, intval($it['precio_unitario'] ?? 0));
        if ($prodId <= 0 || $cant <= 0) {
            $db->rollBack();
            jsonResponse(['success' => false, 'error' => 'Cada línea debe tener un producto válido y cantidad mayor a 0.'], 400);
        }
        $sub = $cant * $precioUnit;
        $subtotalNeto += $sub;
        $validatedItems[] = ['producto_id' => $prodId, 'cantidad' => $cant, 'precio_unitario' => $precioUnit, 'subtotal' => $sub];
    }

    $iva = intval(round($subtotalNeto * 0.19));
    $total = $subtotalNeto + $iva;
    $seq = (int)$db->query("SELECT COALESCE(MAX(id), 0) + 1 FROM ordenes_compra")->fetchColumn();
    $folioOc = sprintf('OC-%s-%04d', date('Y'), $seq);

    $stmtOc = $db->prepare("
        INSERT INTO ordenes_compra (folio_oc, proveedor_id, usuario_id, estado, fecha_emision, fecha_esperada, subtotal_neto, iva, total, observaciones)
        VALUES (?, ?, ?, 'EMITIDA', CURDATE(), ?, ?, ?, ?, ?)
    ");
    $stmtOc->execute([$folioOc, $proveedorId, $user['id'], $fechaEsperada ?: null, $subtotalNeto, $iva, $total, $observaciones ?: null]);
    $ocId = intval($db->lastInsertId());

    $stmtDet = $db->prepare("
        INSERT INTO orden_compra_detalles (orden_compra_id, producto_id, cantidad_solicitada, precio_unitario, subtotal)
        VALUES (?, ?, ?, ?, ?)
    ");
    foreach ($validatedItems as $vi) {
        $stmtDet->execute([$ocId, $vi['producto_id'], $vi['cantidad'], $vi['precio_unitario'], $vi['subtotal']]);
    }

    logAuditServer($db, 'CREACION_OC', 'COMPRAS', "Emisión de Orden de Compra {$folioOc} por total \${$total} (" . count($validatedItems) . " ítems)", $user);

    $db->commit();
    jsonResponse([
        'success' => true,
        'id' => $ocId,
        'folio_oc' => $folioOc,
        'total' => $total,
        'message' => "Orden de Compra {$folioOc} emitida correctamente."
    ]);
} catch (Exception $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
