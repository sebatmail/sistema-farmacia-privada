<?php
/**
 * API ENDPOINT: TRANSFERENCIA ATÓMICA BODEGA -> VITRINA BAJO FEFO (RFP-04 / RFP-05)
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['inventario', 'lotes'], 'INVENTARIO');

$data = getJsonInput();
$loteId = intval($data['lote_id'] ?? 0);
$productoId = intval($data['producto_id'] ?? 0);
$cantidad = intval($data['cantidad'] ?? 0);
$observacion = trim($data['observacion'] ?? '');

if ($cantidad <= 0) {
    jsonResponse(['success' => false, 'message' => 'La cantidad a transferir debe ser mayor a 0.'], 400);
}

try {
    $db = getDB();
    $db->beginTransaction();

    if ($loteId <= 0 && $productoId > 0) {
        $stmtFind = $db->prepare("
            SELECT id FROM lotes
            WHERE producto_id = ? AND stock_bodega > 0 AND fecha_vencimiento >= CURDATE()
            ORDER BY fecha_vencimiento ASC LIMIT 1 FOR UPDATE
        ");
        $stmtFind->execute([$productoId]);
        $found = $stmtFind->fetch();
        if ($found) {
            $loteId = intval($found['id']);
        }
    }

    if ($loteId <= 0) {
        $db->rollBack();
        jsonResponse(['success' => false, 'message' => 'No existen lotes vigentes con stock en bodega para transferir.'], 404);
    }

    $stmt = $db->prepare("
        SELECT l.id, l.producto_id, l.numero_lote, l.fecha_vencimiento, l.stock_bodega, l.stock_vitrina, p.nombre AS producto_nombre
        FROM lotes l
        JOIN productos p ON l.producto_id = p.id
        WHERE l.id = ? FOR UPDATE
    ");
    $stmt->execute([$loteId]);
    $lote = $stmt->fetch();

    if (!$lote) {
        $db->rollBack();
        jsonResponse(['success' => false, 'message' => 'Lote no encontrado.'], 404);
    }
    if ($lote['fecha_vencimiento'] < date('Y-m-d')) {
        $db->rollBack();
        jsonResponse(['success' => false, 'message' => "Bloqueo FEFO: El lote {$lote['numero_lote']} se encuentra vencido ({$lote['fecha_vencimiento']}) y no puede pasar a vitrina."], 422);
    }
    if (intval($lote['stock_bodega']) < $cantidad) {
        $db->rollBack();
        jsonResponse(['success' => false, 'message' => "Stock insuficiente en bodega (disponible: {$lote['stock_bodega']} un.)."], 400);
    }

    $db->prepare("UPDATE lotes SET stock_bodega = stock_bodega - ?, stock_vitrina = stock_vitrina + ? WHERE id = ?")
       ->execute([$cantidad, $cantidad, $loteId]);

    $obsFinal = $observacion ?: "Traspaso FEFO de {$cantidad} un. del lote {$lote['numero_lote']} a Vitrina";
    $db->prepare("INSERT INTO transferencias_internas (producto_id, lote_id, cantidad, usuario_id, observacion) VALUES (?, ?, ?, ?, ?)")
       ->execute([$lote['producto_id'], $loteId, $cantidad, $user['id'], $obsFinal]);

    logAuditServer($db, 'TRASLADO_VITRINA', 'INVENTARIO', "{$obsFinal} ({$lote['producto_nombre']})", $user);

    $db->commit();
    jsonResponse([
        'success' => true,
        'message' => "Transferidas {$cantidad} un. de {$lote['producto_nombre']} (Lote {$lote['numero_lote']}) a Vitrina.",
        'lote_id' => $loteId,
        'nuevo_stock_vitrina' => intval($lote['stock_vitrina']) + $cantidad,
        'nuevo_stock_bodega' => intval($lote['stock_bodega']) - $cantidad
    ]);
} catch (Exception $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
