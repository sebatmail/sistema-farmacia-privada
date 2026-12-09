<?php
/**
 * CONFIGURACIÓN Y CONEXIÓN PDO A BASE DE DATOS MYSQL
 * FarmaRed Chile - Sistema de Farmacia Privada Comercial
 * Compatible con cPanel / phpMyAdmin / MariaDB / MySQL 8.x / XAMPP Localhost
 */

if (!headers_sent()) {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if (!empty($origin)) {
        header("Access-Control-Allow-Origin: {$origin}");
        header("Access-Control-Allow-Credentials: true");
    }
    header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
    header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
    header("X-Content-Type-Options: nosniff");
    header("X-Frame-Options: SAMEORIGIN");
}

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// ============================================================================
// CREDENCIALES DE BASE DE DATOS (CONFIGURAR VÍA VARIABLES DE ENTORNO O AQUÍ)
// ============================================================================
define('DB_HOST', getenv('DB_HOST') ?: 'localhost');
define('DB_NAME', getenv('DB_NAME') ?: 'altoplagas_farmacia');
define('DB_USER', getenv('DB_USER') ?: 'altoplagas_farmauser');
define('DB_PASS', getenv('DB_PASS') ?: 'inacap2026');
define('DB_PORT', getenv('DB_PORT') ?: '3306');

// Clave maestra para cifrado AES-256-GCM de datos sensibles (Ley 19.628 / 20.584)
// En producción definir la variable de entorno APP_ENCRYPTION_KEY
define('APP_ENCRYPTION_KEY', getenv('APP_ENCRYPTION_KEY') ?: 'FarmaRedChile-AES256-SecretKey-2026-ChangeInProd');

/**
 * Obtiene la instancia singleton de conexión PDO a MySQL
 */
function getDB(): PDO {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci"
    ];

    $candidates = [
        ['host' => DB_HOST, 'name' => DB_NAME, 'user' => DB_USER, 'pass' => DB_PASS, 'port' => DB_PORT],
        ['host' => 'localhost', 'name' => 'farmacia_db', 'user' => 'farmacia_user', 'pass' => 'inacap2026', 'port' => '3306'],
        ['host' => 'localhost', 'name' => DB_NAME, 'user' => 'root', 'pass' => '', 'port' => '3306'],
        ['host' => 'localhost', 'name' => 'farmacia_db', 'user' => 'root', 'pass' => '', 'port' => '3306']
    ];

    $lastError = '';
    foreach ($candidates as $cand) {
        try {
            $dsn = "mysql:host={$cand['host']};port={$cand['port']};dbname={$cand['name']};charset=utf8mb4";
            $pdo = new PDO($dsn, $cand['user'], $cand['pass'], $options);
            require_once __DIR__ . '/migrate.php';
            ensureSchemaMigrated($pdo);
            return $pdo;
        } catch (PDOException $e) {
            $lastError = $e->getMessage();
            continue;
        }
    }

    jsonResponse([
        'success' => false,
        'error' => 'No se pudo conectar a la base de datos MySQL.',
        'diagnostico' => [
            'mensaje' => 'Verifique credenciales en api/config/database.php e importe database.sql en phpMyAdmin.',
            'bd_intentada' => DB_NAME,
            'usuario_intentado' => DB_USER,
            'detalle_tecnico' => $lastError
        ]
    ], 500);
    exit();
}

/**
 * Emite una respuesta JSON estandarizada con código HTTP
 */
function jsonResponse(array $data, int $statusCode = 200): void {
    http_response_code($statusCode);
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit();
}

/**
 * Lee y decodifica el payload JSON del cuerpo HTTP
 */
function getJsonInput(): array {
    $input = file_get_contents('php://input');
    $decoded = json_decode($input ?: '', true);
    return is_array($decoded) ? $decoded : [];
}
