<?php
/**
 * API ENDPOINT: LISTAR USUARIOS (RFP-01)
 */
require_once __DIR__ . '/../config/security.php';
requireAnyPermission(['usuarios', 'turnos', 'auditoria'], 'GESTION_USUARIOS');

try {
    $db = getDB();
    $users = $db->query("
        SELECT u.id, u.rut, u.nombre, u.telefono, u.email, u.rol_id, u.rol,
               r.nombre AS rol_nombre, u.activo, u.ultimo_acceso, u.created_at
        FROM usuarios u
        JOIN roles r ON u.rol_id = r.id
        ORDER BY u.id ASC
    ")->fetchAll();

    jsonResponse([
        'success' => true,
        'users' => $users,
        'data' => $users
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
