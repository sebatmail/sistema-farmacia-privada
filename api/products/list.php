<?php
/**
 * API ENDPOINT: LISTAR PRODUCTOS E INSUMOS CON STOCK FEFO Y ALERTAS DE REPOSICIÓN (RFP-03 / RFP-04)
 */
require_once __DIR__ . '/../config/security.php';
requireAuth();

try {
    $db = getDB();
    $sql = "
        SELECT p.*,
               c.nombre AS categoria_nombre,
               c.tipo AS categoria_tipo,
               COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_vitrina ELSE 0 END), 0) AS total_vitrina,
               COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_bodega ELSE 0 END), 0) AS total_bodega,
               COALESCE(SUM(CASE WHEN l.fecha_vencimiento < CURDATE() THEN (l.stock_vitrina + l.stock_bodega) ELSE 0 END), 0) AS stock_vencido,
               (SELECT l2.numero_lote FROM lotes l2
                WHERE l2.producto_id = p.id AND l2.fecha_vencimiento >= CURDATE() AND (l2.stock_vitrina + l2.stock_bodega) > 0
                ORDER BY l2.fecha_vencimiento ASC LIMIT 1) AS lote_fefo_asignado,
               (SELECT l2.fecha_vencimiento FROM lotes l2
                WHERE l2.producto_id = p.id AND l2.fecha_vencimiento >= CURDATE() AND (l2.stock_vitrina + l2.stock_bodega) > 0
                ORDER BY l2.fecha_vencimiento ASC LIMIT 1) AS lote_fefo_vencimiento
        FROM productos p
        LEFT JOIN categorias c ON p.categoria_id = c.id
        LEFT JOIN lotes l ON p.id = l.producto_id
        WHERE p.activo = 1
        GROUP BY p.id
        ORDER BY p.nombre ASC
    ";

    $products = $db->query($sql)->fetchAll();
    foreach ($products as &$p) {
        $totalDisp = intval($p['total_vitrina']) + intval($p['total_bodega']);
        $p['stock_total'] = $totalDisp;
        $p['alerta_reposicion'] = ($totalDisp <= intval($p['stock_minimo']));
    }

    $categorias = $db->query("SELECT id, nombre, tipo, descripcion FROM categorias ORDER BY id ASC")->fetchAll();

    jsonResponse([
        'success' => true,
        'data' => $products,
        'categorias' => $categorias
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
