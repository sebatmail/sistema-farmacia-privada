<?php
/**
 * API ENDPOINT: REGISTRAR O INCREMENTAR LOTE FEFO (RFP-05 + INGRESO LIBRO CONTROLADOS ISP)
 */
require_once __DIR__ . '/../config/security.php';
$user = requirePermission('lotes', 'INVENTARIO_LOTES');

$data = getJsonInput();
$productoId = intval($data['producto_id'] ?? 0);
$numeroLote = strtoupper(trim($data['numero_lote'] ?? ''));
$fechaVencimiento = trim($data['fecha_vencimiento'] ?? '');
$stockBodega = max(0, intval($data['stock_bodega'] ?? 0));
$stockVitrina = max(0, intval($data['stock_vitrina'] ?? 0));
$precioCompra = max(0, intval($data['precio_compra'] ?? 0));
$documentoRespaldo = trim($data['documento_respaldo'] ?? 'ING-DIRECTO');

if ($productoId <= 0 || empty($numeroLote) || empty($fechaVencimiento) || ($stockBodega + $stockVitrina) <= 0) {
    jsonResponse(['success' => false, 'message' => 'Medicamento, número de lote, fecha de vencimiento y cantidad > 0 son obligatorios.'], 400);
}

if (strtotime($fechaVencimiento) === false || $fechaVencimiento < date('Y-m-d')) {
    jsonResponse(['success' => false, 'message' => 'No se permite recepcionar un lote con fecha de vencimiento vencida o inválida.'], 400);
}

try {
    $db = getDB();
    $db->beginTransaction();

    $stmtP = $db->prepare("SELECT id, nombre, es_controlado, tipo_controlado, precio_costo FROM productos WHERE id = ? AND activo = 1 FOR UPDATE");
    $stmtP->execute([$productoId]);
    $prod = $stmtP->fetch();

    if (!$prod) {
        $db->rollBack();
        jsonResponse(['success' => false, 'message' => "Producto ID {$productoId} no encontrado."], 404);
    }

    $costoFinal = $precioCompra > 0 ? $precioCompra : intval($prod['precio_costo']);

    // Verificar si ya existe el lote
    $stmtExist = $db->prepare("SELECT id FROM lotes WHERE producto_id = ? AND numero_lote = ? FOR UPDATE");
    $stmtExist->execute([$productoId, $numeroLote]);
    $existing = $stmtExist->fetch();

    if ($existing) {
        $loteId = intval($existing['id']);
        $db->prepare("UPDATE lotes SET stock_bodega = stock_bodega + ?, stock_vitrina = stock_vitrina + ?, fecha_vencimiento = ?, precio_compra = ? WHERE id = ?")
           ->execute([$stockBodega, $stockVitrina, $fechaVencimiento, $costoFinal, $loteId]);
    } else {
        $db->prepare("INSERT INTO lotes (producto_id, numero_lote, fecha_vencimiento, stock_bodega, stock_vitrina, precio_compra) VALUES (?, ?, ?, ?, ?, ?)")
           ->execute([$productoId, $numeroLote, $fechaVencimiento, $stockBodega, $stockVitrina, $costoFinal]);
        $loteId = intval($db->lastInsertId());
    }

    $totalIngresado = $stockBodega + $stockVitrina;

    // Si es medicamento controlado (Psicotrópico / Estupefaciente), asentar INGRESO en Libro Oficial ISP
    if (intval($prod['es_controlado']) === 1) {
        $stmtSaldo = $db->prepare("SELECT COALESCE(SUM(stock_vitrina + stock_bodega), 0) AS saldo FROM lotes WHERE producto_id = ?");
        $stmtSaldo->execute([$productoId]);
        $saldoActual = intval($stmtSaldo->fetch()['saldo'] ?? 0);

        appendControlledLedger($db, [
            'producto_id' => $productoId,
            'lote_id' => $loteId,
            'tipo_movimiento' => 'INGRESO',
            'cantidad' => $totalIngresado,
            'saldo_resultante' => $saldoActual,
            'rut_paciente' => 'BODEGA-ISP',
            'nombre_paciente' => 'Recepción Bodega Central FarmaRed',
            'rut_medico' => 'NO_APLICA',
            'nombre_medico' => "Ingreso Lote {$numeroLote}",
            'rnpi_medico' => 'RECEPCION',
            'folio_receta' => $documentoRespaldo,
            'firmado_por_qf' => $user['nombre'],
            'qf_usuario_id' => $user['id']
        ]);
    }

    logAuditServer($db, 'RECEPCION_LOTE', 'BODEGA_FEFO', "Ingreso lote {$numeroLote} de '{$prod['nombre']}' (+{$stockBodega} bodega, +{$stockVitrina} vitrina, vence {$fechaVencimiento})", $user);

    $db->commit();
    jsonResponse([
        'success' => true,
        'lote_id' => $loteId,
        'message' => "Lote {$numeroLote} para '{$prod['nombre']}' registrado exitosamente (+{$totalIngresado} un.)."
    ]);
} catch (Exception $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
