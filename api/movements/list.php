<?php
/**
 * API ENDPOINT: HISTORIAL DE VENTAS Y DOCUMENTOS TRIBUTARIOS (BOLETAS Y FACTURAS DTE) (RFP-06 / RFP-07)
 */
require_once __DIR__ . '/../config/security.php';
requireAnyPermission(['pos', 'facturacion', 'dashboard', 'reportes', 'admin_panel'], 'POS_VENTAS');

$tipoDte = strtoupper(trim($_GET['tipo_dte'] ?? 'TODOS'));
$desde = trim($_GET['desde'] ?? '');
$hasta = trim($_GET['hasta'] ?? '');
$limit = max(1, min(200, intval($_GET['limit'] ?? 100)));

try {
    $db = getDB();
    $where = [];
    $params = [];

    if (in_array($tipoDte, ['BOLETA_ELECTRONICA', 'FACTURA_ELECTRONICA'], true)) {
        $where[] = 'v.tipo_dte = ?';
        $params[] = $tipoDte;
    }
    if (!empty($desde)) {
        $where[] = 'DATE(v.created_at) >= ?';
        $params[] = $desde;
    }
    if (!empty($hasta)) {
        $where[] = 'DATE(v.created_at) <= ?';
        $params[] = $hasta;
    }

    $whereSql = !empty($where) ? ('WHERE ' . implode(' AND ', $where)) : '';

    $stmt = $db->prepare("
        SELECT v.id, v.folio_dte, v.tipo_dte, v.codigo_sii,
               v.subtotal_bruto, v.descuento_comercial_pct, v.descuento_comercial,
               v.descuento_isapre, v.descuento_seguro, v.ahorro_cenabast,
               v.monto_neto, v.monto_iva, v.copago_total, v.metodo_pago,
               v.rut_cliente, v.nombre_cliente, v.receptor_razon_social, v.receptor_giro, v.receptor_direccion,
               v.convenio_salud, v.seguro_nombre, v.timbre_ted_hash,
               v.es_tercero, v.rut_receptor_tercero, v.nombre_receptor_tercero, v.relacion_receptor_tercero, v.telefono_receptor,
               DATE_FORMAT(v.created_at, '%d/%m/%Y %H:%i') AS fecha_hora,
               v.created_at,
               u.nombre AS cajero_nombre,
               r.folio AS receta_folio,
               (SELECT GROUP_CONCAT(CONCAT(vd.cantidad, 'x ', pr.nombre) SEPARATOR ', ')
                FROM venta_detalles vd JOIN productos pr ON vd.producto_id = pr.id
                WHERE vd.venta_id = v.id) AS items_resumen
        FROM ventas v
        LEFT JOIN usuarios u ON v.usuario_id = u.id
        LEFT JOIN recetas r ON v.receta_id = r.id
        {$whereSql}
        ORDER BY v.id DESC
        LIMIT {$limit}
    ");
    $stmt->execute($params);
    $ventas = $stmt->fetchAll();

    jsonResponse([
        'success' => true,
        'total' => count($ventas),
        'data' => $ventas,
        'movements' => $ventas
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
