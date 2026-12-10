<?php
/**
 * API ENDPOINT: DATOS REALES PARA EXPORTACIÓN DE REPORTES PDF Y EXCEL (RFP-12)
 */
require_once __DIR__ . '/../config/security.php';
$tipo = strtolower(trim($_GET['tipo'] ?? 'ventas_sii'));
if ($tipo === 'ordenes_compra') {
    $user = requireAnyPermission(['reportes', 'ordenes_compra'], 'COMPRAS');
} elseif ($tipo === 'stock_por_categoria') {
    $user = requireAnyPermission(['reportes', 'dashboard', 'categorias', 'inventario'], 'REPORTES');
} else {
    $user = requirePermission('reportes', 'REPORTES');
}
$desde = trim($_GET['desde'] ?? '');
$hasta = trim($_GET['hasta'] ?? '');

try {
    $db = getDB();
    $rows = [];
    $titulo = '';
    $columnas = [];

    if ($tipo === 'ventas_sii') {
        $titulo = 'Libro Electronico de Ventas DTE (Boletas y Facturas SII)';
        $where = [];
        $params = [];
        if (!empty($desde)) { $where[] = 'DATE(v.created_at) >= ?'; $params[] = $desde; }
        if (!empty($hasta)) { $where[] = 'DATE(v.created_at) <= ?'; $params[] = $hasta; }
        $wSql = !empty($where) ? ('WHERE ' . implode(' AND ', $where)) : '';

        $stmt = $db->prepare("
            SELECT v.folio_dte AS Folio,
                   CONCAT(v.codigo_sii, ' - ', v.tipo_dte) AS Tipo_DTE,
                   DATE_FORMAT(v.created_at, '%d/%m/%Y %H:%i') AS Fecha_Emision,
                   v.rut_cliente AS RUT_Cliente,
                   v.nombre_cliente AS Cliente,
                   v.convenio_salud AS Convenio,
                   COALESCE(v.seguro_nombre, 'Ninguno') AS Seguro_Comp,
                   v.subtotal_bruto AS Bruto,
                   (v.descuento_comercial + v.descuento_isapre + v.descuento_seguro + v.ahorro_cenabast) AS Descuentos,
                   v.monto_neto AS Neto,
                   v.monto_iva AS IVA_19,
                   v.copago_total AS Total_Pagado,
                   v.metodo_pago AS Medio_Pago,
                   u.nombre AS Cajero,
                   SUBSTRING(v.timbre_ted_hash, 1, 16) AS Timbre_TED
            FROM ventas v
            LEFT JOIN usuarios u ON v.usuario_id = u.id
            {$wSql}
            ORDER BY v.id DESC
        ");
        $stmt->execute($params);
        $rows = $stmt->fetchAll();
    } elseif ($tipo === 'controlados_isp') {
        $titulo = 'Libro Oficial Digital de Medicamentos Controlados ISP (D.S. 404/405)';
        $rows = $db->query("
            SELECT c.id AS Asiento,
                   DATE_FORMAT(c.fecha, '%d/%m/%Y %H:%i') AS Fecha,
                   c.tipo_movimiento AS Movimiento,
                   p.tipo_controlado AS Clasificacion,
                   p.codigo_isp AS Codigo_ISP,
                   p.nombre AS Medicamento,
                   l.numero_lote AS Lote,
                   c.folio_receta AS Folio_Receta,
                   c.rut_paciente AS RUT_Paciente,
                   c.nombre_paciente AS Paciente,
                   c.nombre_medico AS Medico,
                   c.rnpi_medico AS RNPI,
                   c.cantidad AS Cantidad,
                   c.saldo_resultante AS Saldo,
                   c.firmado_por_qf AS QF_Responsable,
                   SUBSTRING(c.hash_sha256, 1, 16) AS Hash_SHA256
            FROM libro_controlados_isp c
            JOIN productos p ON c.producto_id = p.id
            JOIN lotes l ON c.lote_id = l.id
            ORDER BY c.id DESC
        ")->fetchAll();
    } elseif ($tipo === 'inventario_fefo') {
        $titulo = 'Inventario Dual (Vitrina y Bodega) y Matriz de Vencimientos FEFO';
        $rows = $db->query("
            SELECT p.codigo_isp AS Codigo_ISP,
                   p.tipo_producto AS Tipo,
                   p.nombre AS Producto,
                   c.nombre AS Categoria,
                   l.numero_lote AS Lote,
                   l.fecha_vencimiento AS Vencimiento,
                   DATEDIFF(l.fecha_vencimiento, CURDATE()) AS Dias_Restantes,
                   l.stock_vitrina AS Stock_Vitrina,
                   l.stock_bodega AS Stock_Bodega,
                   (l.stock_vitrina + l.stock_bodega) AS Stock_Total,
                   p.stock_minimo AS Stock_Minimo,
                   p.precio_venta AS Precio_Venta
            FROM lotes l
            JOIN productos p ON l.producto_id = p.id
            LEFT JOIN categorias c ON p.categoria_id = c.id
            WHERE p.activo = 1
            ORDER BY l.fecha_vencimiento ASC
        ")->fetchAll();
    } elseif ($tipo === 'recetas') {
        $titulo = 'Reporte de Recetas Medicas (Fisicas y Digitales - Control de Saldos)';
        $rows = $db->query("
            SELECT r.folio AS Folio,
                   r.formato AS Formato,
                   r.tipo_receta AS Tipo,
                   r.rut_paciente AS RUT_Paciente,
                   r.nombre_paciente AS Paciente,
                   r.nombre_medico AS Medico,
                   r.rnpi_medico AS RNPI,
                   COALESCE(p.nombre, 'General') AS Medicamento,
                   r.fecha_emision AS Emision,
                   r.fecha_vencimiento AS Vencimiento,
                   r.dosis_autorizada AS Dosis_Aut,
                   r.dosis_restante AS Saldo,
                   r.estado AS Estado
            FROM recetas r
            LEFT JOIN productos p ON r.producto_id = p.id
            ORDER BY r.id DESC
        ")->fetchAll();
    } elseif ($tipo === 'ordenes_compra') {
        $titulo = 'Reporte de Ordenes de Compra y Abastecimiento';
        $rows = $db->query("
            SELECT oc.folio_oc AS Folio_OC,
                   pr.rut AS RUT_Proveedor,
                   pr.razon_social AS Proveedor,
                   oc.estado AS Estado,
                   oc.fecha_emision AS Fecha_Emision,
                   COALESCE(oc.fecha_esperada, '-') AS Fecha_Esperada,
                   oc.subtotal_neto AS Neto,
                   oc.iva AS IVA,
                   oc.total AS Total,
                   u.nombre AS Responsable
            FROM ordenes_compra oc
            JOIN proveedores pr ON oc.proveedor_id = pr.id
            JOIN usuarios u ON oc.usuario_id = u.id
            ORDER BY oc.id DESC
        ")->fetchAll();
    } elseif ($tipo === 'categoria_producto') {
        $titulo = 'Indicadores Comerciales y Stock Disponible por Categoria y Producto';
        $rows = $db->query("
            SELECT c.nombre AS Categoria,
                   p.codigo_isp AS Codigo_ISP,
                   p.tipo_producto AS Tipo,
                   p.nombre AS Producto,
                   COALESCE((SELECT SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_vitrina ELSE 0 END) FROM lotes l WHERE l.producto_id = p.id), 0) AS Stock_Vitrina,
                   COALESCE((SELECT SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_bodega ELSE 0 END) FROM lotes l WHERE l.producto_id = p.id), 0) AS Stock_Bodega,
                   p.precio_costo AS Costo,
                   p.precio_venta AS Precio_Venta,
                   COALESCE(SUM(vd.cantidad), 0) AS Unidades_Vendidas,
                   COALESCE(SUM(vd.subtotal), 0) AS Total_Vendido,
                   COALESCE(SUM(vd.cantidad * (vd.precio_unitario - p.precio_costo)), 0) AS Margen_Bruto
            FROM productos p
            LEFT JOIN categorias c ON p.categoria_id = c.id
            LEFT JOIN venta_detalles vd ON vd.producto_id = p.id
            WHERE p.activo = 1
            GROUP BY p.id
            ORDER BY Total_Vendido DESC
        ")->fetchAll();
    } elseif ($tipo === 'stock_por_categoria') {
        $titulo = 'Resumen de Stock Disponible y Ventas por Categoria';
        $rows = $db->query("
            SELECT c.nombre AS Categoria,
                   c.tipo AS Tipo_Categoria,
                   COUNT(DISTINCT p.id) AS Cant_Productos,
                   COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_vitrina ELSE 0 END), 0) AS Stock_Vitrina,
                   COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN l.stock_bodega ELSE 0 END), 0) AS Stock_Bodega,
                   COALESCE(SUM(CASE WHEN l.fecha_vencimiento >= CURDATE() THEN (l.stock_vitrina + l.stock_bodega) ELSE 0 END), 0) AS Stock_Total
            FROM categorias c
            LEFT JOIN productos p ON p.categoria_id = c.id AND p.activo = 1
            LEFT JOIN lotes l ON l.producto_id = p.id
            GROUP BY c.id, c.nombre, c.tipo
            ORDER BY Stock_Total DESC
        ")->fetchAll();
    } else {
        jsonResponse(['success' => false, 'error' => 'Tipo de reporte no soportado.'], 400);
    }

    if (!empty($rows)) {
        $columnas = array_keys($rows[0]);
    }

    logAuditServer($db, 'EXPORTACION_REPORTE', 'REPORTES', "Generación de reporte '{$tipo}' (" . count($rows) . " filas)", $user);

    jsonResponse([
        'success' => true,
        'tipo' => $tipo,
        'titulo' => $titulo,
        'generado_en' => date('d/m/Y H:i:s'),
        'generado_por' => $user['nombre'],
        'columnas' => $columnas,
        'total_registros' => count($rows),
        'data' => $rows
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
