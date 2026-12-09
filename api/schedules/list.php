<?php
/**
 * API ENDPOINT: LISTADO DE TURNOS Y HORARIOS (Valor Agregado)
 */
require_once __DIR__ . '/../config/security.php';
requireAuth();

$usuarioId = isset($_GET['usuario_id']) ? intval($_GET['usuario_id']) : 0;

try {
    $db = getDB();
    $params = [];
    $whereSql = '';
    if ($usuarioId > 0) {
        $whereSql = 'WHERE t.usuario_id = ?';
        $params[] = $usuarioId;
    }

    $stmt = $db->prepare("
        SELECT t.id, t.usuario_id, u.nombre AS trabajador_nombre, u.rol AS trabajador_rol,
               t.titulo, t.tipo_turno, t.fecha_inicio, t.fecha_fin, t.ubicacion,
               t.descripcion, t.estado_asistencia, t.hora_marcacion_entrada, t.hora_marcacion_salida
        FROM turnos_horarios t
        JOIN usuarios u ON t.usuario_id = u.id
        {$whereSql}
        ORDER BY t.fecha_inicio ASC
    ");
    $stmt->execute($params);
    $turnos = $stmt->fetchAll();

    jsonResponse(['success' => true, 'total' => count($turnos), 'data' => $turnos]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
