<?php
/**
 * API ENDPOINT: REGISTRAR EVENTO DE AUDITORÍA (Siempre vinculado al usuario autenticado en sesión)
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAuth();

$data = getJsonInput();
$accion = strtoupper(substr(trim($data['accion'] ?? 'EVENTO_UI'), 0, 80));
$modulo = strtoupper(substr(trim($data['modulo'] ?? 'SISTEMA'), 0, 50));
$detalles = trim($data['detalles'] ?? '');

if (empty($detalles)) {
    jsonResponse(['success' => false, 'error' => 'El detalle del evento es obligatorio.'], 400);
}

try {
    $db = getDB();
    logAuditServer($db, $accion, $modulo, $detalles, $user);
    jsonResponse(['success' => true, 'message' => 'Evento registrado en auditoría.']);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
