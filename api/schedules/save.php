<?php
/**
 * API ENDPOINT: MARCACIÓN DE ASISTENCIA Y PROGRAMACIÓN DE TURNOS
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAuth();

$data = getJsonInput();
$action = trim($data['action'] ?? 'clock_in');

try {
    $db = getDB();
    $targetUserId = ($user['rol'] === 'ADMIN' && !empty($data['usuario_id']))
        ? intval($data['usuario_id'])
        : intval($user['id']);

    if ($action === 'clock_in') {
        $horaActual = date('Y-m-d H:i:s');
        $stmtFind = $db->prepare("SELECT id FROM turnos_horarios WHERE usuario_id = ? AND DATE(fecha_inicio) = CURDATE() ORDER BY id DESC LIMIT 1");
        $stmtFind->execute([$targetUserId]);
        $turno = $stmtFind->fetch();

        if ($turno) {
            $db->prepare("UPDATE turnos_horarios SET estado_asistencia = 'PRESENTE', hora_marcacion_entrada = ? WHERE id = ?")
               ->execute([$horaActual, $turno['id']]);
        } else {
            $db->prepare("INSERT INTO turnos_horarios (usuario_id, titulo, tipo_turno, fecha_inicio, fecha_fin, estado_asistencia, hora_marcacion_entrada) VALUES (?, ?, 'MANANA', ?, DATE_ADD(?, INTERVAL 8 HOUR), 'PRESENTE', ?)")
               ->execute([$targetUserId, "Turno Hoy - {$user['nombre']}", $horaActual, $horaActual, $horaActual]);
        }

        logAuditServer($db, 'MARCACION_ENTRADA', 'RELOJ_CONTROL', "Entrada registrada a las " . date('H:i') . " hrs", $user);
        jsonResponse(['success' => true, 'message' => "Entrada registrada a las " . date('H:i') . " hrs.", 'hora' => date('H:i:s')]);
    } elseif ($action === 'clock_out') {
        $horaActual = date('Y-m-d H:i:s');
        $db->prepare("UPDATE turnos_horarios SET estado_asistencia = 'SALIDA_REGISTRADA', hora_marcacion_salida = ? WHERE usuario_id = ? AND DATE(fecha_inicio) = CURDATE()")
           ->execute([$horaActual, $targetUserId]);

        logAuditServer($db, 'MARCACION_SALIDA', 'RELOJ_CONTROL', "Salida registrada a las " . date('H:i') . " hrs", $user);
        jsonResponse(['success' => true, 'message' => "Salida registrada a las " . date('H:i') . " hrs.", 'hora' => date('H:i:s')]);
    } elseif ($action === 'create') {
        requirePermission('usuarios', 'TURNOS');
        $titulo = trim($data['titulo'] ?? 'Turno Asignado');
        $tipoTurno = trim($data['tipo_turno'] ?? 'MANANA');
        $fechaInicio = trim($data['fecha_inicio'] ?? date('Y-m-d 08:30:00'));
        $fechaFin = trim($data['fecha_fin'] ?? date('Y-m-d 16:30:00'));
        $ubicacion = trim($data['ubicacion'] ?? 'FarmaRed Santiago Centro - Alameda #1245');

        $db->prepare("INSERT INTO turnos_horarios (usuario_id, titulo, tipo_turno, fecha_inicio, fecha_fin, ubicacion) VALUES (?, ?, ?, ?, ?, ?)")
           ->execute([$targetUserId, $titulo, $tipoTurno, $fechaInicio, $fechaFin, $ubicacion]);

        logAuditServer($db, 'CREACION_TURNO', 'TURNOS', "Programación turno '{$titulo}' ({$fechaInicio})", $user);
        jsonResponse(['success' => true, 'message' => "Turno '{$titulo}' programado correctamente."]);
    }

    jsonResponse(['success' => false, 'error' => 'Acción inválida.'], 400);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
