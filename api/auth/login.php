<?php
/**
 * API ENDPOINT: AUTENTICACIÓN SEGURA CON BCRYPT Y SESIONES PHP HTTPONLY
 * FarmaRed Chile - Sin contraseñas maestras ni bypass de cliente
 */

require_once __DIR__ . '/../config/security.php';
startSecureSession();

$data = getJsonInput();
$usuarioOEmail = trim($data['email'] ?? $data['usuario'] ?? '');
$password = $data['password'] ?? '';

if (empty($usuarioOEmail) || empty($password)) {
    jsonResponse(['success' => false, 'message' => 'Correo/usuario y contraseña son obligatorios.'], 400);
}

// Alias amigables que solo resuelven al correo institucional (SIEMPRE pasan por password_verify)
$aliasMap = [
    'admin'     => 'admin@farmacia.cl',
    'qf'        => 'qf@farmacia.cl',
    'sebastian' => 'qf@farmacia.cl',
    'vendedor'  => 'vendedor@farmacia.cl',
    'vicente'   => 'vendedor@farmacia.cl',
    'cajero'    => 'vendedor@farmacia.cl',
    'tecnico'   => 'tecnico@farmacia.cl',
    'camila'    => 'tecnico@farmacia.cl',
    'bodega'    => 'bodega@farmacia.cl'
];

$lowerInput = strtolower($usuarioOEmail);
$targetEmail = $aliasMap[$lowerInput] ?? $lowerInput;

try {
    $db = getDB();
    $stmt = $db->prepare("
        SELECT u.id, u.rut, u.nombre, u.telefono, u.email, u.password, u.rol_id, u.activo,
               r.codigo AS rol, r.nombre AS rol_nombre, r.permisos_json, r.activo AS rol_activo
        FROM usuarios u
        JOIN roles r ON u.rol_id = r.id
        WHERE LOWER(u.email) = ?
        LIMIT 1
    ");
    $stmt->execute([$targetEmail]);
    $user = $stmt->fetch();

    if (!$user || intval($user['activo']) !== 1 || intval($user['rol_activo']) !== 1) {
        logAuditServer($db, 'LOGIN_FALLIDO', 'AUTENTICACION', "Intento fallido para cuenta inexistente o inactiva: {$usuarioOEmail}");
        jsonResponse(['success' => false, 'message' => 'Credenciales inválidas o usuario desactivado.'], 401);
    }

    if (!password_verify($password, $user['password'])) {
        logAuditServer($db, 'LOGIN_FALLIDO', 'AUTENTICACION', "Contraseña incorrecta para {$user['email']}", $user);
        jsonResponse(['success' => false, 'message' => 'Credenciales inválidas. Verifique correo y contraseña.'], 401);
    }

    // Regenerar ID de sesión contra Session Fixation (OWASP A07)
    session_regenerate_id(true);

    $permisos = json_decode($user['permisos_json'] ?? '[]', true);
    $sessionUser = [
        'id' => intval($user['id']),
        'rut' => $user['rut'],
        'nombre' => $user['nombre'],
        'telefono' => $user['telefono'],
        'email' => $user['email'],
        'rol_id' => intval($user['rol_id']),
        'rol' => $user['rol'],
        'rol_nombre' => $user['rol_nombre'],
        'permisos' => is_array($permisos) ? $permisos : []
    ];

    $_SESSION['user_id'] = $sessionUser['id'];
    $_SESSION['user'] = $sessionUser;

    $db->prepare("UPDATE usuarios SET ultimo_acceso = NOW() WHERE id = ?")->execute([$sessionUser['id']]);
    logAuditServer($db, 'INICIO_SESION', 'AUTENTICACION', "Inicio de sesión verificado ({$sessionUser['rol']})", $sessionUser);

    jsonResponse([
        'success' => true,
        'message' => "Bienvenido(a), {$sessionUser['nombre']}",
        'user' => $sessionUser
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => 'Error de autenticación: ' . $e->getMessage()], 500);
}
