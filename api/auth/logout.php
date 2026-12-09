<?php
/**
 * API ENDPOINT: CIERRE SEGURO DE SESIÓN PHP
 */
require_once __DIR__ . '/../config/security.php';
startSecureSession();

$user = $_SESSION['user'] ?? null;
if ($user) {
    try {
        $db = getDB();
        logAuditServer($db, 'CIERRE_SESION', 'AUTENTICACION', "Cierre de sesión de {$user['nombre']}", $user);
    } catch (Exception $e) {}
}

$_SESSION = [];
if (ini_get('session.use_cookies')) {
    $params = session_get_cookie_params();
    setcookie(
        session_name(),
        '',
        time() - 42000,
        $params['path'],
        $params['domain'] ?? '',
        $params['secure'],
        $params['httponly']
    );
}
session_destroy();

jsonResponse(['success' => true, 'message' => 'Sesión cerrada de forma segura.']);
