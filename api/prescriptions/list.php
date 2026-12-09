<?php
/**
 * API ENDPOINT: LISTAR Y MONITOREAR RECETAS (CON SALDO, SIN SALDO, VIGENTES, CADUCADAS) (RFP-09)
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['recetas', 'pos', 'controlados'], 'RECETAS');

$filtroSaldo = strtoupper(trim($_GET['saldo'] ?? 'TODAS')); // TODAS | CON_SALDO | SIN_SALDO | CADUCADA
$tipo = strtoupper(trim($_GET['tipo'] ?? 'TODOS'));
$rut = trim($_GET['rut'] ?? '');

try {
    $db = getDB();
    // Actualizar vigencia automáticamente
    $db->query("UPDATE recetas SET estado = 'CADUCADA' WHERE fecha_vencimiento < CURDATE() AND estado IN ('ACTIVA', 'DISPENSADA_PARCIAL')");

    $where = [];
    $params = [];

    if ($filtroSaldo === 'CON_SALDO') {
        $where[] = "r.dosis_restante > 0 AND r.estado IN ('ACTIVA', 'DISPENSADA_PARCIAL')";
    } elseif ($filtroSaldo === 'SIN_SALDO') {
        $where[] = "(r.dosis_restante = 0 OR r.estado = 'CERRADA_SIN_SALDO')";
    } elseif ($filtroSaldo === 'CADUCADA') {
        $where[] = "r.estado = 'CADUCADA'";
    }

    if (in_array($tipo, ['SIMPLE', 'RETENIDA', 'CHEQUE'], true)) {
        $where[] = "r.tipo_receta = ?";
        $params[] = $tipo;
    }

    if (!empty($rut)) {
        $where[] = "REPLACE(REPLACE(UPPER(r.rut_paciente), '.', ''), '-', '') LIKE ?";
        $params[] = '%' . cleanRut($rut) . '%';
    }

    $whereSql = !empty($where) ? ('WHERE ' . implode(' AND ', $where)) : '';

    $stmt = $db->prepare("
        SELECT r.*,
               p.nombre AS producto_nombre, p.codigo_isp, p.es_controlado, p.tipo_controlado,
               u1.nombre AS registrado_por_nombre,
               u2.nombre AS visado_por_qf_nombre,
               DATEDIFF(r.fecha_vencimiento, CURDATE()) AS dias_vigencia_restantes
        FROM recetas r
        LEFT JOIN productos p ON r.producto_id = p.id
        LEFT JOIN usuarios u1 ON r.registrado_por = u1.id
        LEFT JOIN usuarios u2 ON r.visado_por_qf = u2.id
        {$whereSql}
        ORDER BY r.id DESC
    ");
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$r) {
        $r['indicaciones'] = decryptSensitive($r['indicaciones_enc']);
        unset($r['indicaciones_enc']);
    }

    $resumen = $db->query("
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN dosis_restante > 0 AND estado IN ('ACTIVA','DISPENSADA_PARCIAL') THEN 1 ELSE 0 END) AS con_saldo,
            SUM(CASE WHEN dosis_restante = 0 OR estado = 'CERRADA_SIN_SALDO' THEN 1 ELSE 0 END) AS sin_saldo,
            SUM(CASE WHEN estado = 'CADUCADA' THEN 1 ELSE 0 END) AS caducadas,
            SUM(CASE WHEN tipo_receta IN ('RETENIDA','CHEQUE') THEN 1 ELSE 0 END) AS controladas
        FROM recetas
    ")->fetch();

    jsonResponse([
        'success' => true,
        'data' => $rows,
        'resumen' => $resumen
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
