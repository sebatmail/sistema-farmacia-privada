<?php
/**
 * API ENDPOINT: VISUALIZACIÓN SEGURA DE ARCHIVO DE RECETA DIGITAL ADJUNTO
 */
require_once __DIR__ . '/../config/security.php';
requireAnyPermission(['recetas', 'controlados', 'visar_controlados'], 'RECETAS');

$file = basename(trim($_GET['file'] ?? ''));
if (empty($file) || !preg_match('/^[A-Za-z0-9._-]+$/', $file)) {
    http_response_code(400);
    echo 'Nombre de archivo inválido.';
    exit();
}

$fullPath = __DIR__ . '/../../storage/recetas/' . $file;
if (!file_exists($fullPath)) {
    http_response_code(404);
    echo 'Archivo de receta no encontrado.';
    exit();
}

$ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
$mimeMap = [
    'pdf' => 'application/pdf',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png' => 'image/png'
];
$mime = $mimeMap[$ext] ?? 'application/octet-stream';

header('Content-Type: ' . $mime);
header('X-Content-Type-Options: nosniff');
header('Content-Disposition: inline; filename="' . $file . '"');
header('Content-Length: ' . filesize($fullPath));
readfile($fullPath);
exit();
