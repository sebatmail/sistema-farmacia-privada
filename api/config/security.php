<?php
/**
 * NÚCLEO DE SEGURIDAD, RBAC EN SERVIDOR, CIFRADO AES-256-GCM, AUDITORÍA Y VALIDACIÓN RUT/RNPI
 * FarmaRed Chile - Cumplimiento Normativo ISP / Ley 19.628 / OWASP Top 10
 */

require_once __DIR__ . '/database.php';

/**
 * Inicia sesión PHP con cookies seguras (HttpOnly, SameSite=Lax)
 */
function startSecureSession(): void {
    if (session_status() === PHP_SESSION_NONE) {
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['SERVER_PORT'] ?? null) == 443);

        session_name('FARMARED_SESSID');
        session_set_cookie_params([
            'lifetime' => 60 * 60 * 8, // 8 horas de turno
            'path' => '/',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
        session_start();
    }
}

/**
 * Obtiene y refresca desde BD el usuario autenticado y sus permisos de rol vigentes
 */
function getAuthenticatedUser(): ?array {
    startSecureSession();
    if (empty($_SESSION['user_id'])) {
        return null;
    }

    try {
        $db = getDB();
        $stmt = $db->prepare("
            SELECT u.id, u.rut, u.nombre, u.telefono, u.email, u.rol_id, u.activo,
                   r.codigo AS rol, r.nombre AS rol_nombre, r.permisos_json
            FROM usuarios u
            JOIN roles r ON u.rol_id = r.id
            WHERE u.id = ? AND u.activo = 1 AND r.activo = 1
            LIMIT 1
        ");
        $stmt->execute([intval($_SESSION['user_id'])]);
        $user = $stmt->fetch();

        if (!$user) {
            $_SESSION = [];
            return null;
        }

        $permisos = json_decode($user['permisos_json'] ?? '[]', true);
        $user['permisos'] = is_array($permisos) ? $permisos : [];
        unset($user['permisos_json']);

        $_SESSION['user'] = $user;
        return $user;
    } catch (Exception $e) {
        return $_SESSION['user'] ?? null;
    }
}

/**
 * Exige autenticación válida en servidor (HTTP 401 si no hay sesión)
 */
function requireAuth(): array {
    $user = getAuthenticatedUser();
    if (!$user) {
        jsonResponse([
            'success' => false,
            'code' => 'UNAUTHORIZED',
            'error' => 'Sesión no iniciada o expirada. Inicie sesión para continuar.'
        ], 401);
    }
    return $user;
}

/**
 * Exige al menos uno de los permisos indicados según el rol del usuario en BD (HTTP 403)
 */
function requireAnyPermission(array $requiredPerms, string $modulo = 'SISTEMA'): array {
    $user = requireAuth();
    if ($user['rol'] === 'ADMIN') {
        return $user;
    }

    $userPerms = $user['permisos'] ?? [];
    foreach ($requiredPerms as $perm) {
        if (in_array($perm, $userPerms, true)) {
            return $user;
        }
    }

    try {
        $db = getDB();
        logAuditServer(
            $db,
            'ACCESO_DENEGADO_RBAC',
            $modulo,
            "Bloqueo RBAC en servidor: usuario {$user['nombre']} ({$user['rol']}) intentó acción que requiere [" . implode(', ', $requiredPerms) . "]",
            $user
        );
    } catch (Exception $e) {}

    jsonResponse([
        'success' => false,
        'code' => 'FORBIDDEN',
        'error' => "Acceso denegado por política de roles (RBAC). Su perfil ({$user['rol_nombre']}) no cuenta con permisos para esta operación."
    ], 403);
    exit();
}

function requirePermission(string $perm, string $modulo = 'SISTEMA'): array {
    return requireAnyPermission([$perm], $modulo);
}

/**
 * Registra un evento inmutable de auditoría directamente desde el servidor
 */
function logAuditServer(PDO $db, string $accion, string $modulo, string $detalles, ?array $user = null): void {
    try {
        $u = $user ?: ($_SESSION['user'] ?? null);
        $userId = $u ? intval($u['id']) : null;
        $nombre = $u ? ($u['nombre'] ?? 'Sistema') : 'Anónimo / Sistema';
        $rol = $u ? ($u['rol'] ?? 'SISTEMA') : 'ANONIMO';
        $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
        $ua = substr($_SERVER['HTTP_USER_AGENT'] ?? 'API', 0, 250);

        $stmt = $db->prepare("
            INSERT INTO auditoria_usuarios (usuario_id, nombre_usuario, rol, accion, modulo, detalles, ip_origen, user_agent)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$userId, $nombre, $rol, $accion, $modulo, $detalles, $ip, $ua]);
    } catch (Exception $e) {
        // No interrumpir operación principal si falla auditoría secundaria
    }
}

/**
 * Normaliza y valida RUT chileno mediante algoritmo oficial Módulo 11
 */
function cleanRut(string $rut): string {
    return strtoupper(preg_replace('/[^0-9kK]/', '', trim($rut)));
}

function validateRutChile(string $rut): bool {
    $clean = cleanRut($rut);
    if (strlen($clean) < 7 || strlen($clean) > 9) {
        return false;
    }
    $body = substr($clean, 0, -1);
    $dv = substr($clean, -1);
    if (!ctype_digit($body)) {
        return false;
    }

    $sum = 0;
    $mult = 2;
    for ($i = strlen($body) - 1; $i >= 0; $i--) {
        $sum += intval($body[$i]) * $mult;
        $mult = ($mult === 7) ? 2 : $mult + 1;
    }
    $rem = 11 - ($sum % 11);
    $expected = ($rem === 11) ? '0' : (($rem === 10) ? 'K' : strval($rem));
    return $dv === $expected;
}

function formatRutChile(string $rut): string {
    $clean = cleanRut($rut);
    if (strlen($clean) < 2) {
        return trim($rut);
    }
    $body = substr($clean, 0, -1);
    $dv = substr($clean, -1);
    $formattedBody = number_format(intval($body), 0, '', '.');
    return "{$formattedBody}-{$dv}";
}

/**
 * Valida formato de Registro Nacional de Prestadores Individuales (RNPI - Superintendencia de Salud)
 */
function validateRnpi(string $rnpi): bool {
    $clean = preg_replace('/[^0-9]/', '', trim($rnpi));
    return strlen($clean) >= 4 && strlen($clean) <= 8;
}

/**
 * Cifrado autenticado AES-256-GCM para datos sensibles de pacientes y prescripciones (Ley 19.628)
 */
function encryptSensitive(?string $plaintext): ?string {
    if ($plaintext === null || trim($plaintext) === '') {
        return null;
    }
    if (!function_exists('openssl_encrypt')) {
        return base64_encode($plaintext);
    }
    $key = hash('sha256', APP_ENCRYPTION_KEY, true);
    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    if ($cipher === false) {
        return null;
    }
    return 'AESGCM:' . base64_encode($iv . $tag . $cipher);
}

function decryptSensitive(?string $payload): ?string {
    if ($payload === null || trim($payload) === '') {
        return null;
    }
    if (strpos($payload, 'AESGCM:') !== 0) {
        return $payload;
    }
    if (!function_exists('openssl_decrypt')) {
        return '[Cifrado]';
    }
    $raw = base64_decode(substr($payload, 7), true);
    if ($raw === false || strlen($raw) < 29) {
        return null;
    }
    $iv = substr($raw, 0, 12);
    $tag = substr($raw, 12, 16);
    $cipher = substr($raw, 28);
    $key = hash('sha256', APP_ENCRYPTION_KEY, true);
    $plain = openssl_decrypt($cipher, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    return ($plain === false) ? null : $plain;
}

/**
 * Inserta asiento inmutable encadenado SHA-256 en el Libro Oficial ISP (D.S. 404/405)
 */
function appendControlledLedger(PDO $db, array $entry): array {
    $stmtPrev = $db->query("SELECT hash_sha256 FROM libro_controlados_isp ORDER BY id DESC LIMIT 1 FOR UPDATE");
    $prevRow = $stmtPrev ? $stmtPrev->fetch() : null;
    $prevHash = ($prevRow && !empty($prevRow['hash_sha256'])) ? $prevRow['hash_sha256'] : str_repeat('0', 64);

    $fecha = $entry['fecha'] ?? date('Y-m-d H:i:s');
    $digestInput = implode('|', [
        $fecha,
        $entry['producto_id'],
        $entry['lote_id'],
        $entry['tipo_movimiento'],
        $entry['cantidad'],
        $entry['saldo_resultante'],
        $entry['folio_receta'],
        $prevHash
    ]);
    $newHash = hash('sha256', $digestInput);

    $stmt = $db->prepare("
        INSERT INTO libro_controlados_isp (
            fecha, producto_id, lote_id, receta_id, venta_id, orden_compra_id,
            tipo_movimiento, cantidad, saldo_resultante,
            rut_paciente, nombre_paciente, rut_medico, nombre_medico, rnpi_medico,
            folio_receta, firmado_por_qf, qf_usuario_id, hash_sha256, hash_anterior
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([
        $fecha,
        intval($entry['producto_id']),
        intval($entry['lote_id']),
        $entry['receta_id'] ?? null,
        $entry['venta_id'] ?? null,
        $entry['orden_compra_id'] ?? null,
        $entry['tipo_movimiento'],
        intval($entry['cantidad']),
        intval($entry['saldo_resultante']),
        $entry['rut_paciente'],
        $entry['nombre_paciente'],
        $entry['rut_medico'],
        $entry['nombre_medico'],
        $entry['rnpi_medico'],
        $entry['folio_receta'],
        $entry['firmado_por_qf'],
        $entry['qf_usuario_id'] ?? null,
        $newHash,
        $prevHash
    ]);

    return [
        'id' => intval($db->lastInsertId()),
        'hash_sha256' => $newHash,
        'hash_anterior' => $prevHash
    ];
}
