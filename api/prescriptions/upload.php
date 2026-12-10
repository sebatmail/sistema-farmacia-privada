<?php
/**
 * API ENDPOINT: SUBIDA SEGURA DE RECETA MÉDICA DIGITAL CON VALIDACIÓN ESTRICTA
 * Cumple RNF Seguridad Mínima: "Validación de archivos subidos (no permitir cualquier cosa)"
 * Verifica extensión, doble extensión, tamaño máximo y MIME real mediante magic bytes (finfo)
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['recetas', 'controlados', 'visar_controlados'], 'RECETAS');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Método no permitido.'], 405);
}

if (empty($_FILES['archivo']) || !is_array($_FILES['archivo'])) {
    jsonResponse(['success' => false, 'error' => 'No se recibió ningún archivo adjunto.'], 400);
}

$file = $_FILES['archivo'];
$db = getDB();

if ($file['error'] !== UPLOAD_ERR_OK) {
    jsonResponse(['success' => false, 'error' => 'Error en la carga del archivo (código ' . intval($file['error']) . ').'], 400);
}

$maxBytes = 5 * 1024 * 1024; // 5 MB máximo
if ($file['size'] <= 0 || $file['size'] > $maxBytes) {
    logAuditServer($db, 'ARCHIVO_RECHAZADO_SEGURIDAD', 'RECETAS', "Archivo rechazado por tamaño inválido ({$file['size']} bytes): {$file['name']}", $user);
    jsonResponse(['success' => false, 'error' => 'Archivo rechazado: el tamaño debe ser mayor a 0 bytes y máximo 5 MB.'], 400);
}

$originalName = basename($file['name']);
$ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
$allowedExt = ['pdf', 'jpg', 'jpeg', 'png'];

// Rechazar extensiones peligrosas o dobles extensiones (ej: shell.php.jpg)
if (!in_array($ext, $allowedExt, true) || preg_match('/\.(php|phtml|php5|exe|bat|sh|js|html|htm|svg|phar|cgi|pl)\b/i', $originalName)) {
    logAuditServer($db, 'ARCHIVO_RECHAZADO_SEGURIDAD', 'RECETAS', "Bloqueo de seguridad por extensión no permitida: {$originalName}", $user);
    jsonResponse([
        'success' => false,
        'error' => "Archivo rechazado por seguridad: solo se permiten documentos PDF, JPG o PNG (recibido '.{$ext}')."
    ], 422);
}

// Validación real de Magic Bytes / MIME Type en servidor
$realMime = '';
if (function_exists('finfo_open')) {
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $realMime = finfo_file($finfo, $file['tmp_name']) ?: '';
    finfo_close($finfo);
} elseif (function_exists('mime_content_type')) {
    $realMime = mime_content_type($file['tmp_name']) ?: '';
}

$allowedMimes = [
    'pdf'  => ['application/pdf'],
    'jpg'  => ['image/jpeg', 'image/pjpeg'],
    'jpeg' => ['image/jpeg', 'image/pjpeg'],
    'png'  => ['image/png']
];

if (!in_array($realMime, $allowedMimes[$ext] ?? [], true)) {
    logAuditServer($db, 'ARCHIVO_RECHAZADO_SEGURIDAD', 'RECETAS', "Spoofing detectado: '{$originalName}' declara .{$ext} pero su firma MIME real es '{$realMime}'", $user);
    jsonResponse([
        'success' => false,
        'error' => "Validación anti-spoofing: el contenido real ({$realMime}) no coincide con un archivo {$ext} válido."
    ], 422);
}

// Almacenar en carpeta protegida fuera de acceso directo web
$storageDir = __DIR__ . '/../../storage/recetas';
if (!is_dir($storageDir)) {
    mkdir($storageDir, 0755, true);
}
$htaccessPath = $storageDir . '/.htaccess';
if (!file_exists($htaccessPath)) {
    file_put_contents($htaccessPath, "Order allow,deny\nDeny from all\n");
}

$safeFileName = 'rx_' . date('Ymd_His') . '_' . bin2hex(random_bytes(8)) . '.' . $ext;
$destPath = $storageDir . '/' . $safeFileName;

if (!move_uploaded_file($file['tmp_name'], $destPath)) {
    jsonResponse(['success' => false, 'error' => 'No se pudo almacenar el archivo validado en el servidor.'], 500);
}

logAuditServer($db, 'SUBIDA_RECETA_VALIDADA', 'RECETAS', "Archivo de receta digital validado ({$realMime}, " . round($file['size'] / 1024, 1) . " KB): {$originalName} -> {$safeFileName}", $user);

jsonResponse([
    'success' => true,
    'file_name' => $safeFileName,
    'original_name' => $originalName,
    'mime' => $realMime,
    'size_kb' => round($file['size'] / 1024, 1),
    'message' => "Archivo '{$originalName}' verificado (firma {$realMime}) y almacenado de forma segura."
]);
