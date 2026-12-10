<?php
/**
 * API ENDPOINT: LISTAR Y BUSCAR CLIENTES / PACIENTES (Con descifrado AES-256-GCM autorizado)
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['pos', 'recetas', 'pacientes', 'convenios', 'admin_panel'], 'PACIENTES');

$q = trim($_GET['q'] ?? '');
$rut = trim($_GET['rut'] ?? '');

try {
    $db = getDB();
    $where = ['p.activo = 1'];
    $params = [];

    if (!empty($rut)) {
        $where[] = 'REPLACE(REPLACE(UPPER(p.rut), ".", ""), "-", "") = ?';
        $params[] = cleanRut($rut);
    } elseif (!empty($q)) {
        $where[] = '(p.nombre LIKE ? OR p.rut LIKE ? OR p.email LIKE ?)';
        $params[] = "%{$q}%";
        $params[] = "%{$q}%";
        $params[] = "%{$q}%";
    }

    $sql = "
        SELECT p.*,
               c.nombre AS convenio_nombre, c.porcentaje_descuento AS convenio_descuento, c.tipo AS convenio_tipo,
               s.nombre AS seguro_nombre, s.porcentaje_descuento AS seguro_descuento
        FROM pacientes p
        LEFT JOIN convenios c ON p.convenio_id = c.id AND c.activo = 1
        LEFT JOIN convenios s ON p.seguro_id = s.id AND s.activo = 1
        WHERE " . implode(' AND ', $where) . "
        ORDER BY p.nombre ASC
        LIMIT 100
    ";
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $canSeeSensitive = in_array($user['rol'], ['ADMIN', 'QUIMICO_FARMACEUTICO'], true);
    foreach ($rows as &$row) {
        $row['datos_sensibles'] = $canSeeSensitive ? decryptSensitive($row['datos_sensibles_enc']) : null;
        unset($row['datos_sensibles_enc']);
    }

    jsonResponse(['success' => true, 'data' => $rows]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
