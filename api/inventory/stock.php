<?php
/**
 * API ENDPOINT: INVENTARIO COMPLETO DE LOTES FEFO, ALERTAS DE VENCIMIENTO Y REPOSICIÓN (RFP-04 / RFP-05)
 */
require_once __DIR__ . '/../config/security.php';
requireAnyPermission(['inventario', 'lotes', 'pos', 'ordenes_compra', 'dashboard'], 'INVENTARIO');

try {
    $db = getDB();
    $sql = "
        SELECT l.*,
               p.nombre AS producto_nombre,
               p.codigo_isp,
               p.codigo_barra,
               p.tipo_producto,
               p.principio_activo,
               p.laboratorio,
               p.stock_minimo,
               p.es_controlado,
               p.tipo_controlado,
               c.nombre AS categoria_nombre,
               DATEDIFF(l.fecha_vencimiento, CURDATE()) AS dias_para_vencer,
               CASE
                 WHEN DATEDIFF(l.fecha_vencimiento, CURDATE()) < 0 THEN 'VENCIDO'
                 WHEN DATEDIFF(l.fecha_vencimiento, CURDATE()) <= 30 THEN 'CRITICO_FEFO'
                 WHEN DATEDIFF(l.fecha_vencimiento, CURDATE()) <= 90 THEN 'ALERTA_90'
                 ELSE 'OPTIMO'
               END AS estado_fefo
        FROM lotes l
        JOIN productos p ON l.producto_id = p.id
        LEFT JOIN categorias c ON p.categoria_id = c.id
        WHERE p.activo = 1
        ORDER BY l.fecha_vencimiento ASC, l.id ASC
    ";
    $lotes = $db->query($sql)->fetchAll();

    // Alertas reales de reposición (productos con stock total vigente <= stock_minimo)
    $alertasReposicion = $db->query("
        SELECT p.id, p.codigo_isp, p.nombre, p.tipo_producto, p.stock_minimo,
               COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_vitrina ELSE 0 END), 0) AS stock_vitrina,
               COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_bodega ELSE 0 END), 0) AS stock_bodega,
               COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN (l.stock_vitrina + l.stock_bodega) ELSE 0 END), 0) AS stock_total
        FROM productos p
        LEFT JOIN lotes l ON p.id = l.producto_id
        WHERE p.activo = 1
        GROUP BY p.id
        HAVING stock_total <= p.stock_minimo
        ORDER BY stock_total ASC
    ")->fetchAll();

    $totalVitrina = 0;
    $totalBodega = 0;
    $lotesCriticos = 0;
    $lotesAlerta90 = 0;
    $lotesVencidos = 0;

    foreach ($lotes as $l) {
        $qty = intval($l['stock_vitrina']) + intval($l['stock_bodega']);
        if ($l['estado_fefo'] === 'VENCIDO') {
            if ($qty > 0) $lotesVencidos++;
        } else {
            $totalVitrina += intval($l['stock_vitrina']);
            $totalBodega += intval($l['stock_bodega']);
            if ($l['estado_fefo'] === 'CRITICO_FEFO' && $qty > 0) $lotesCriticos++;
            if ($l['estado_fefo'] === 'ALERTA_90' && $qty > 0) $lotesAlerta90++;
        }
    }

    $totalProductos = (int)$db->query("SELECT COUNT(*) FROM productos WHERE activo = 1")->fetchColumn();

    jsonResponse([
        'success' => true,
        'data' => $lotes,
        'alertas_reposicion' => $alertasReposicion,
        'resumen' => [
            'total_productos' => $totalProductos,
            'total_lotes' => count($lotes),
            'stock_vitrina' => $totalVitrina,
            'stock_bodega' => $totalBodega,
            'lotes_vencidos' => $lotesVencidos,
            'lotes_criticos_30' => $lotesCriticos,
            'lotes_alerta_90' => $lotesAlerta90,
            'productos_stock_bajo' => count($alertasReposicion)
        ]
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
