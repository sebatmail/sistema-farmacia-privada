<?php
/**
 * API ENDPOINT: DASHBOARD DE INDICADORES COMERCIALES, POR CATEGORÍA Y PRODUCTO (RFP-11)
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['dashboard', 'reportes', 'inventario', 'lotes', 'ordenes_compra', 'pos', 'caja'], 'DASHBOARD');
$canViewFinances = ($user['rol'] === 'ADMIN') || count(array_intersect($user['permisos'] ?? [], ['dashboard', 'reportes'])) > 0;

try {
    $db = getDB();

    $ventasTotales = $db->query("
        SELECT
            COALESCE(SUM(copago_total), 0) AS total_ingresos,
            COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN copago_total ELSE 0 END), 0) AS ventas_hoy,
            COUNT(id) AS total_ventas,
            SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS transacciones_hoy,
            SUM(CASE WHEN codigo_sii = 39 THEN 1 ELSE 0 END) AS total_boletas,
            SUM(CASE WHEN codigo_sii = 33 THEN 1 ELSE 0 END) AS total_facturas,
            COALESCE(SUM(ahorro_cenabast), 0) AS ahorro_cenabast,
            COALESCE(SUM(descuento_isapre + descuento_seguro + descuento_comercial), 0) AS total_descuentos
        FROM ventas
    ")->fetch();

    $inventario = $db->query("
        SELECT
            COALESCE(SUM(CASE WHEN fecha_vencimiento >= CURDATE() THEN stock_vitrina ELSE 0 END), 0) AS stock_vitrina,
            COALESCE(SUM(CASE WHEN fecha_vencimiento >= CURDATE() THEN stock_bodega ELSE 0 END), 0) AS stock_bodega,
            SUM(CASE WHEN DATEDIFF(fecha_vencimiento, CURDATE()) <= 30 AND (stock_vitrina + stock_bodega) > 0 THEN 1 ELSE 0 END) AS lotes_criticos_30,
            SUM(CASE WHEN DATEDIFF(fecha_vencimiento, CURDATE()) BETWEEN 31 AND 90 AND (stock_vitrina + stock_bodega) > 0 THEN 1 ELSE 0 END) AS lotes_alerta_90
        FROM lotes
    ")->fetch();

    $totalProductos = (int)$db->query("SELECT COUNT(*) FROM productos WHERE activo = 1")->fetchColumn();

    $productosStockBajo = (int)$db->query("
        SELECT COUNT(*) FROM (
            SELECT p.id, p.stock_minimo,
                   COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN (l.stock_vitrina + l.stock_bodega) ELSE 0 END), 0) AS st
            FROM productos p
            LEFT JOIN lotes l ON p.id = l.producto_id
            WHERE p.activo = 1
            GROUP BY p.id
            HAVING st <= p.stock_minimo
        ) t
    ")->fetchColumn();

    $recetas = $db->query("
        SELECT
            SUM(CASE WHEN dosis_restante > 0 AND fecha_vencimiento >= CURDATE() AND estado IN ('ACTIVA','DISPENSADA_PARCIAL') THEN 1 ELSE 0 END) AS con_saldo,
            SUM(CASE WHEN dosis_restante = 0 OR estado = 'CERRADA_SIN_SALDO' THEN 1 ELSE 0 END) AS sin_saldo,
            SUM(CASE WHEN fecha_vencimiento < CURDATE() OR estado = 'CADUCADA' THEN 1 ELSE 0 END) AS caducadas
        FROM recetas
    ")->fetch();

    $ocPendientes = (int)$db->query("SELECT COUNT(*) FROM ordenes_compra WHERE estado = 'EMITIDA'")->fetchColumn();
    $turnosHoy = (int)$db->query("SELECT COUNT(*) FROM turnos_horarios WHERE DATE(fecha_inicio) = CURDATE()")->fetchColumn();

    // Indicadores por categoría (Alcance: "Número de stock por categoría" + "Indicadores por producto y categoría")
    $porCategoria = $db->query("
        SELECT c.id, c.nombre AS categoria, c.tipo,
               COUNT(DISTINCT p.id) AS total_productos,
               COALESCE(lagg.stock_vitrina, 0) AS stock_vitrina,
               COALESCE(lagg.stock_bodega, 0) AS stock_bodega,
               COALESCE(lagg.stock_vitrina, 0) + COALESCE(lagg.stock_bodega, 0) AS stock_total,
               COALESCE(vagg.unidades_vendidas, 0) AS unidades_vendidas,
               COALESCE(vagg.monto_vendido, 0) AS monto_vendido
        FROM categorias c
        LEFT JOIN productos p ON p.categoria_id = c.id AND p.activo = 1
        LEFT JOIN (
            SELECT pr.categoria_id,
                   SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_vitrina ELSE 0 END) AS stock_vitrina,
                   SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_bodega ELSE 0 END) AS stock_bodega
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
        GROUP BY c.id, c.nombre, c.tipo, lagg.stock_vitrina, lagg.stock_bodega, vagg.unidades_vendidas, vagg.monto_vendido
        ORDER BY stock_total DESC, monto_vendido DESC
    ")->fetchAll();

    // Contadores para el módulo visual de Flujo de Procesos en vivo
    $procesos = [
        'recetas_pendientes_qf' => (int)$db->query("SELECT COUNT(*) FROM recetas WHERE tipo_receta IN ('RETENIDA','CHEQUE') AND visado_por_qf IS NULL AND estado = 'ACTIVA'")->fetchColumn(),
        'recetas_con_saldo' => intval($recetas['con_saldo'] ?? 0),
        'oc_emitidas' => $ocPendientes,
        'oc_recibidas' => (int)$db->query("SELECT COUNT(*) FROM ordenes_compra WHERE estado = 'RECIBIDA'")->fetchColumn(),
        'lotes_en_bodega' => (int)$db->query("SELECT COUNT(*) FROM lotes WHERE stock_bodega > 0 AND fecha_vencimiento >= CURDATE()")->fetchColumn(),
        'traspasos_realizados' => (int)$db->query("SELECT COUNT(*) FROM transferencias_internas")->fetchColumn(),
        'ventas_terceros' => (int)$db->query("SELECT COUNT(*) FROM ventas WHERE es_tercero = 1")->fetchColumn(),
        'eventos_auditoria' => (int)$db->query("SELECT COUNT(*) FROM auditoria_usuarios")->fetchColumn(),
        'asientos_isp' => (int)$db->query("SELECT COUNT(*) FROM libro_controlados_isp")->fetchColumn()
    ];

    // Indicadores por producto (Top productos vendidos y margen)
    $porProducto = $db->query("
        SELECT p.id, p.codigo_isp, p.nombre, p.tipo_producto, c.nombre AS categoria,
               p.precio_venta, p.precio_costo,
               COALESCE(SUM(vd.cantidad), 0) AS unidades_vendidas,
               COALESCE(SUM(vd.subtotal), 0) AS monto_vendido,
               COALESCE(SUM(vd.cantidad * (vd.precio_unitario - p.precio_costo)), 0) AS margen_estimado
        FROM productos p
        LEFT JOIN categorias c ON p.categoria_id = c.id
        LEFT JOIN venta_detalles vd ON vd.producto_id = p.id
        WHERE p.activo = 1
        GROUP BY p.id
        ORDER BY monto_vendido DESC, unidades_vendidas DESC
        LIMIT 10
    ")->fetchAll();

    // Distribución por convenio / previsión
    $porConvenio = $db->query("
        SELECT convenio_salud AS convenio,
               COUNT(id) AS cantidad_ventas,
               COALESCE(SUM(copago_total), 0) AS total_copago,
               COALESCE(SUM(descuento_isapre + descuento_seguro), 0) AS total_bonificado
        FROM ventas
        GROUP BY convenio_salud
        ORDER BY total_copago DESC
    ")->fetchAll();

    jsonResponse([
        'success' => true,
        'kpis' => [
            'total_ingresos' => $canViewFinances ? intval($ventasTotales['total_ingresos']) : 0,
            'ventas_hoy' => $canViewFinances ? intval($ventasTotales['ventas_hoy']) : 0,
            'total_ventas' => $canViewFinances ? intval($ventasTotales['total_ventas']) : 0,
            'transacciones_hoy' => $canViewFinances ? intval($ventasTotales['transacciones_hoy']) : 0,
            'total_boletas' => $canViewFinances ? intval($ventasTotales['total_boletas']) : 0,
            'total_facturas' => $canViewFinances ? intval($ventasTotales['total_facturas']) : 0,
            'ahorro_cenabast' => $canViewFinances ? intval($ventasTotales['ahorro_cenabast']) : 0,
            'total_descuentos' => $canViewFinances ? intval($ventasTotales['total_descuentos']) : 0,
            'total_productos' => $totalProductos,
            'stock_vitrina' => intval($inventario['stock_vitrina']),
            'stock_bodega' => intval($inventario['stock_bodega']),
            'lotes_criticos_30' => intval($inventario['lotes_criticos_30']),
            'lotes_alerta_90' => intval($inventario['lotes_alerta_90']),
            'productos_stock_bajo' => $productosStockBajo,
            'recetas_con_saldo' => intval($recetas['con_saldo'] ?? 0),
            'recetas_sin_saldo' => intval($recetas['sin_saldo'] ?? 0),
            'recetas_caducadas' => intval($recetas['caducadas'] ?? 0),
            'oc_pendientes' => $ocPendientes,
            'turnos_hoy' => $turnosHoy
        ],
        'por_categoria' => $canViewFinances ? $porCategoria : [],
        'por_producto' => $canViewFinances ? $porProducto : [],
        'por_convenio' => $canViewFinances ? $porConvenio : [],
        'procesos' => $procesos
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
