<?php
/**
 * API ENDPOINT: LISTAR CATEGORÍAS CON STOCK ACTUAL POR CATEGORÍA E INDICADORES COMERCIALES
 * Cumple Alcance: "Categorización de productos" + "Dashboard: Número de stock por categoría"
 */
require_once __DIR__ . '/../config/security.php';
requireAnyPermission(['pos', 'productos', 'categorias', 'inventario', 'dashboard', 'admin_panel'], 'CATEGORIAS');

try {
    $db = getDB();
    $rows = $db->query("
        SELECT
            c.id,
            c.nombre,
            c.tipo,
            c.descripcion,
            COUNT(DISTINCT p.id) AS total_productos,
            COALESCE(lagg.stock_vitrina, 0) AS stock_vitrina,
            COALESCE(lagg.stock_bodega, 0) AS stock_bodega,
            COALESCE(lagg.stock_vitrina, 0) + COALESCE(lagg.stock_bodega, 0) AS stock_total,
            COALESCE(lagg.valor_venta_stock, 0) AS valor_stock_venta,
            COALESCE(vagg.unidades_vendidas, 0) AS unidades_vendidas,
            COALESCE(vagg.monto_vendido, 0) AS monto_vendido
        FROM categorias c
        LEFT JOIN productos p ON p.categoria_id = c.id AND p.activo = 1
        LEFT JOIN (
            SELECT pr.categoria_id,
                   SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_vitrina ELSE 0 END) AS stock_vitrina,
                   SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_bodega ELSE 0 END) AS stock_bodega,
                   SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN (l.stock_vitrina + l.stock_bodega) * pr.precio_venta ELSE 0 END) AS valor_venta_stock
            FROM productos pr
            JOIN lotes l ON l.producto_id = pr.id
            WHERE pr.activo = 1
            GROUP BY pr.categoria_id
        ) lagg ON lagg.categoria_id = c.id
        LEFT JOIN (
            SELECT pr.categoria_id,
                   SUM(vd.cantidad) AS unidades_vendidas,
                   SUM(vd.subtotal) AS monto_vendido
            FROM productos pr
            JOIN venta_detalles vd ON vd.producto_id = pr.id
            WHERE pr.activo = 1
            GROUP BY pr.categoria_id
        ) vagg ON vagg.categoria_id = c.id
        GROUP BY c.id, c.nombre, c.tipo, c.descripcion, lagg.stock_vitrina, lagg.stock_bodega, lagg.valor_venta_stock, vagg.unidades_vendidas, vagg.monto_vendido
        ORDER BY c.id ASC
    ")->fetchAll();

    foreach ($rows as &$r) {
        $r['id'] = intval($r['id']);
        $r['total_productos'] = intval($r['total_productos']);
        $r['stock_vitrina'] = intval($r['stock_vitrina']);
        $r['stock_bodega'] = intval($r['stock_bodega']);
        $r['stock_total'] = intval($r['stock_total']);
        $r['valor_stock_venta'] = intval($r['valor_stock_venta']);
        $r['unidades_vendidas'] = intval($r['unidades_vendidas']);
        $r['monto_vendido'] = intval($r['monto_vendido']);
    }

    jsonResponse(['success' => true, 'data' => $rows]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
