<?php
/**
 * API ENDPOINT: ESTADO DE CAJA DIARIA, ARQUEO Y HISTORIAL DE TURNOS DE CAJA
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['caja', 'dashboard', 'reportes'], 'CAJA_DIARIA');

try {
    $db = getDB();

    $turnoActivo = $db->query("
        SELECT c.*, u.nombre AS usuario_nombre
        FROM caja_turnos c
        LEFT JOIN usuarios u ON c.usuario_id = u.id
        WHERE c.estado = 'ABIERTA'
        ORDER BY c.id DESC
        LIMIT 1
    ")->fetch();

    $desglosePagos = [];
    if ($turnoActivo) {
        $stmtP = $db->prepare("
            SELECT metodo_pago, COUNT(*) AS transacciones, COALESCE(SUM(copago_total), 0) AS total
            FROM ventas
            WHERE created_at >= ?
            GROUP BY metodo_pago
        ");
        $stmtP->execute([$turnoActivo['fecha_apertura']]);
        $desglosePagos = $stmtP->fetchAll();
    }

    $historial = $db->query("
        SELECT c.*, u.nombre AS usuario_nombre
        FROM caja_turnos c
        LEFT JOIN usuarios u ON c.usuario_id = u.id
        ORDER BY c.id DESC
        LIMIT 15
    ")->fetchAll();

    jsonResponse([
        'success' => true,
        'turno_activo' => $turnoActivo ?: null,
        'desglose_pagos' => $desglosePagos,
        'historial' => $historial
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
