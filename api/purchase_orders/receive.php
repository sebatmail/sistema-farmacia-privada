<?php
/**
 * API ENDPOINT: RECEPCIONAR ORDEN DE COMPRA -> INGRESA LOTES FEFO A BODEGA Y LIBRO ISP (RFP-04 / RFP-05 / RFP-10)
 */
require_once __DIR__ . '/../config/security.php';
$user = requirePermission('ordenes_compra', 'COMPRAS');

$data = getJsonInput();
$ocId = intval($data['orden_compra_id'] ?? $data['id'] ?? 0);
$recepciones = $data['items'] ?? []; // Opcional: [{detalle_id, numero_lote, fecha_vencimiento, cantidad_recibida}]

if ($ocId <= 0) {
    jsonResponse(['success' => false, 'error' => 'ID de Orden de Compra inválido.'], 400);
}

try {
    $db = getDB();
    $db->beginTransaction();

    $stmtOc = $db->prepare("
        SELECT oc.*, pr.razon_social AS proveedor_nombre, pr.rut AS proveedor_rut
        FROM ordenes_compra oc
        JOIN proveedores pr ON oc.proveedor_id = pr.id
        WHERE oc.id = ? FOR UPDATE
    ");
    $stmtOc->execute([$ocId]);
    $oc = $stmtOc->fetch();

    if (!$oc) {
        $db->rollBack();
        jsonResponse(['success' => false, 'error' => 'Orden de compra no encontrada.'], 404);
    }
    if ($oc['estado'] !== 'EMITIDA') {
        $db->rollBack();
        jsonResponse(['success' => false, 'error' => "La orden {$oc['folio_oc']} está en estado '{$oc['estado']}' y no puede recepcionarse."], 400);
    }

    $stmtDet = $db->prepare("
        SELECT d.*, p.nombre AS producto_nombre, p.codigo_isp, p.es_controlado
        FROM orden_compra_detalles d
        JOIN productos p ON d.producto_id = p.id
        WHERE d.orden_compra_id = ?
    ");
    $stmtDet->execute([$ocId]);
    $detalles = $stmtDet->fetchAll();

    // Indexar datos enviados por detalle_id si el usuario los personalizó
    $recMap = [];
    if (is_array($recepciones)) {
        foreach ($recepciones as $r) {
            if (!empty($r['detalle_id'])) {
                $recMap[intval($r['detalle_id'])] = $r;
            }
        }
    }

    $lotesCreados = 0;
    foreach ($detalles as $d) {
        $custom = $recMap[intval($d['id'])] ?? [];
        $cantRec = isset($custom['cantidad_recibida']) ? max(1, intval($custom['cantidad_recibida'])) : intval($d['cantidad_solicitada']);
        $numLote = strtoupper(trim($custom['numero_lote'] ?? ('LT-' . preg_replace('/[^A-Za-z0-9]/', '', $oc['folio_oc']) . '-' . $d['producto_id'])));
        $fechaVenc = trim($custom['fecha_vencimiento'] ?? date('Y-m-d', strtotime('+365 days')));

        if ($fechaVenc < date('Y-m-d')) {
            $db->rollBack();
            jsonResponse(['success' => false, 'error' => "No se puede recepcionar lote vencido ({$fechaVenc}) para {$d['producto_nombre']}."], 422);
        }

        // Crear o incrementar lote en Bodega Central
        $stmtChk = $db->prepare("SELECT id FROM lotes WHERE producto_id = ? AND numero_lote = ? FOR UPDATE");
        $stmtChk->execute([$d['producto_id'], $numLote]);
        $ex = $stmtChk->fetch();

        if ($ex) {
            $loteId = intval($ex['id']);
            $db->prepare("UPDATE lotes SET stock_bodega = stock_bodega + ?, fecha_vencimiento = ?, precio_compra = ?, orden_compra_id = ? WHERE id = ?")
               ->execute([$cantRec, $fechaVenc, $d['precio_unitario'], $ocId, $loteId]);
        } else {
            $db->prepare("INSERT INTO lotes (producto_id, numero_lote, fecha_vencimiento, stock_vitrina, stock_bodega, precio_compra, orden_compra_id) VALUES (?, ?, ?, 0, ?, ?, ?)")
               ->execute([$d['producto_id'], $numLote, $fechaVenc, $cantRec, $d['precio_unitario'], $ocId]);
            $loteId = intval($db->lastInsertId());
        }

        $db->prepare("UPDATE orden_compra_detalles SET cantidad_recibida = ?, numero_lote_recibido = ?, fecha_vencimiento_recibida = ? WHERE id = ?")
           ->execute([$cantRec, $numLote, $fechaVenc, $d['id']]);

        // Si el producto es controlado, asentar INGRESO en Libro Oficial ISP
        if (intval($d['es_controlado']) === 1) {
            $stmtSaldo = $db->prepare("SELECT COALESCE(SUM(stock_vitrina + stock_bodega), 0) AS saldo FROM lotes WHERE producto_id = ?");
            $stmtSaldo->execute([$d['producto_id']]);
            $saldo = intval($stmtSaldo->fetch()['saldo'] ?? 0);

            appendControlledLedger($db, [
                'producto_id' => $d['producto_id'],
                'lote_id' => $loteId,
                'orden_compra_id' => $ocId,
                'tipo_movimiento' => 'INGRESO',
                'cantidad' => $cantRec,
                'saldo_resultante' => $saldo,
                'rut_paciente' => $oc['proveedor_rut'],
                'nombre_paciente' => $oc['proveedor_nombre'],
                'rut_medico' => 'NO_APLICA',
                'nombre_medico' => "Recepción {$oc['folio_oc']}",
                'rnpi_medico' => 'PROVEEDOR',
                'folio_receta' => $oc['folio_oc'],
                'firmado_por_qf' => $user['nombre'],
                'qf_usuario_id' => $user['id']
            ]);
        }
        $lotesCreados++;
    }

    $db->prepare("UPDATE ordenes_compra SET estado = 'RECIBIDA', fecha_recepcion = NOW() WHERE id = ?")->execute([$ocId]);
    logAuditServer($db, 'RECEPCION_OC', 'COMPRAS', "Recepción conforme de Orden {$oc['folio_oc']} ({$lotesCreados} lotes ingresados a Bodega Central)", $user);

    $db->commit();
    jsonResponse([
        'success' => true,
        'message' => "Orden {$oc['folio_oc']} recepcionada exitosamente. {$lotesCreados} lote(s) ingresados a Bodega Central."
    ]);
} catch (Exception $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
