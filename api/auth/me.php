<?php
/**
 * API ENDPOINT: VERIFICAR SESIÓN ACTIVA Y PERMISOS VIGENTES EN SERVIDOR
 */
require_once __DIR__ . '/../config/security.php';

$user = getAuthenticatedUser();
if (!$user) {
    jsonResponse(['success' => false, 'authenticated' => false], 401);
}

jsonResponse([
    'success' => true,
    'authenticated' => true,
    'user' => $user
]);
