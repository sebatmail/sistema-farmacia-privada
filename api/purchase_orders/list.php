<?php
/**
 * API ENDPOINT: LISTAR ÓRDENES DE COMPRA CON SUS DETALLES (RFP-04)
 */
require_once __DIR__ . '/../config/security.php';
requirePermission('ordenes_compra', 'COMPRAS');

try {
    $db = getDB();
    $orders = $db->query("
        SELECT oc.*, pr.razon_social AS proveedor_nombre, pr.rut AS proveedor_rut,
               u.nombre AS responsable_nombre
        FROM ordenes_compra oc
        JOIN proveedores pr ON oc.proveedor_id = pr.id
        JOIN usuarios u ON oc.usuario_id = u.id
        ORDER BY oc.id DESC
    ")->fetchAll();

    $stmtDet = $db->prepare("
        SELECT d.*, p.nombre AS producto_nombre, p.codigo_isp, p.tipo_producto, p.es_controlado
        FROM orden_compra_detalles d
        JOIN productos p ON d.producto_id = p.id
        WHERE d.orden_compra_id = ?
    ");

    foreach ($orders as &$oc) {
        $stmtDet->execute([$oc['id']]);
        $oc['detalles'] = $stmtDet->fetchAll();
    }

    jsonResponse(['success' => true, 'data' => $orders]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
