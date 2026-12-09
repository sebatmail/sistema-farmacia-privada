<?php
/**
 * API ENDPOINT: CAMBIO DE CONTRASEÑA DE USUARIO POR ADMINISTRADOR (RFP-01)
 */
require_once __DIR__ . '/../config/security.php';
$admin = requirePermission('usuarios', 'GESTION_USUARIOS');

$data = getJsonInput();
$userId = intval($data['user_id'] ?? 0);
$newPassword = $data['new_password'] ?? '';

if ($userId <= 0 || strlen($newPassword) < 6) {
    jsonResponse(['success' => false, 'error' => 'ID inválido o la contraseña debe tener al menos 6 caracteres.'], 400);
}

try {
    $db = getDB();
    $stmtUser = $db->prepare("SELECT id, nombre, email, rol FROM usuarios WHERE id = ?");
    $stmtUser->execute([$userId]);
    $user = $stmtUser->fetch();

    if (!$user) {
        jsonResponse(['success' => false, 'error' => 'Usuario no encontrado.'], 404);
    }

    $hash = password_hash($newPassword, PASSWORD_BCRYPT, ['cost' => 12]);
    $db->prepare("UPDATE usuarios SET password = ? WHERE id = ?")->execute([$hash, $userId]);

    logAuditServer($db, 'CAMBIO_PASSWORD_ADMIN', 'GESTION_USUARIOS', "Contraseña actualizada para {$user['nombre']} ({$user['email']})", $admin);

    jsonResponse([
        'success' => true,
        'message' => "Contraseña actualizada exitosamente para {$user['nombre']}."
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
