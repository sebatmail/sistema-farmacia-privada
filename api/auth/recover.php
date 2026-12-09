<?php
/**
 * API ENDPOINT: RECUPERACIÓN SEGURA DE CONTRASEÑA CON TOKEN HASHEADO (SHA-256)
 */
require_once __DIR__ . '/../config/security.php';

$data = getJsonInput();
$action = trim($data['action'] ?? 'request_link');
$email = strtolower(trim($data['email'] ?? ''));

if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['success' => false, 'message' => 'Ingrese un correo electrónico válido.'], 400);
}

try {
    $db = getDB();
    $stmtUser = $db->prepare("SELECT id, nombre, email, rol FROM usuarios WHERE LOWER(email) = ? AND activo = 1 LIMIT 1");
    $stmtUser->execute([$email]);
    $user = $stmtUser->fetch();

    if ($action === 'request_link' || $action === 'request') {
        if ($user) {
            $plainToken = bin2hex(random_bytes(16));
            $tokenHash = hash('sha256', $plainToken);
            $expiraAt = date('Y-m-d H:i:s', strtotime('+30 minutes'));

            $db->prepare("UPDATE recuperaciones_password SET usado = 1 WHERE usuario_id = ?")->execute([$user['id']]);
            $db->prepare("INSERT INTO recuperaciones_password (usuario_id, email, token_codigo, expira_at) VALUES (?, ?, ?, ?)")
               ->execute([$user['id'], $user['email'], $tokenHash, $expiraAt]);

            logAuditServer($db, 'SOLICITUD_RECUPERACION', 'AUTENTICACION', "Token de recuperación generado para {$user['email']}", $user);

            // Envío de correo si el servidor cPanel tiene mail() habilitado
            $subject = 'FarmaRed Chile - Restablecimiento de Contraseña';
            $body = "Hola {$user['nombre']},\n\nTu código de recuperación (válido por 30 minutos) es: {$plainToken}\n";
            @mail($user['email'], $subject, $body, 'From: no-reply@farmared.cl');
        }

        // Respuesta genérica para prevenir enumeración de usuarios (OWASP)
        jsonResponse([
            'success' => true,
            'message' => 'Si el correo se encuentra registrado y activo, recibirá las instrucciones de restablecimiento en su casilla.'
        ]);
    } elseif ($action === 'reset_with_token' || $action === 'reset') {
        $token = trim($data['token'] ?? ($data['codigo'] ?? ''));
        $nuevaPassword = $data['nueva_password'] ?? '';

        if (!$user || empty($token) || strlen($nuevaPassword) < 8) {
            jsonResponse(['success' => false, 'message' => 'Token inválido o la nueva contraseña debe tener al menos 8 caracteres.'], 400);
        }

        $tokenHash = hash('sha256', $token);
        $stmtCheck = $db->prepare("
            SELECT id FROM recuperaciones_password
            WHERE usuario_id = ? AND token_codigo = ? AND usado = 0 AND expira_at > NOW()
            ORDER BY id DESC LIMIT 1
        ");
        $stmtCheck->execute([$user['id'], $tokenHash]);
        $rec = $stmtCheck->fetch();

        if (!$rec) {
            jsonResponse(['success' => false, 'message' => 'El token es inválido, ya fue utilizado o ha expirado.'], 400);
        }

        $hashPass = password_hash($nuevaPassword, PASSWORD_BCRYPT, ['cost' => 12]);
        $db->prepare("UPDATE usuarios SET password = ? WHERE id = ?")->execute([$hashPass, $user['id']]);
        $db->prepare("UPDATE recuperaciones_password SET usado = 1 WHERE id = ?")->execute([$rec['id']]);

        logAuditServer($db, 'PASSWORD_RESTABLECIDA', 'AUTENTICACION', "Contraseña restablecida mediante token verificado para {$user['email']}", $user);

        jsonResponse(['success' => true, 'message' => 'Contraseña restablecida exitosamente.']);
    }

    jsonResponse(['success' => false, 'message' => 'Acción no reconocida.'], 400);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
