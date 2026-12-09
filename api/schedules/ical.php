<?php
/**
 * API ENDPOINT: EXPORTACIÓN CALENDARIO RFC 5545 (.ics Apple / Outlook / Google)
 */
require_once __DIR__ . '/../config/security.php';
requireAuth();

$usuarioId = isset($_GET['usuario_id']) ? intval($_GET['usuario_id']) : 0;
$turnoId = isset($_GET['turno_id']) ? intval($_GET['turno_id']) : 0;

try {
    $db = getDB();
    $where = [];
    $params = [];
    if ($turnoId > 0) {
        $where[] = 't.id = ?';
        $params[] = $turnoId;
    } elseif ($usuarioId > 0) {
        $where[] = 't.usuario_id = ?';
        $params[] = $usuarioId;
    }
    $whereSql = !empty($where) ? ('WHERE ' . implode(' AND ', $where)) : '';

    $stmt = $db->prepare("
        SELECT t.*, u.nombre AS trabajador_nombre
        FROM turnos_horarios t
        JOIN usuarios u ON t.usuario_id = u.id
        {$whereSql}
        ORDER BY t.fecha_inicio ASC
    ");
    $stmt->execute($params);
    $events = $stmt->fetchAll();

    header('Content-Type: text/calendar; charset=utf-8');
    header('Content-Disposition: attachment; filename="farmared_turnos.ics"');

    echo "BEGIN:VCALENDAR\r\n";
    echo "VERSION:2.0\r\n";
    echo "PRODID:-//FarmaRed Chile//Turnos Farmaceuticos//ES\r\n";
    echo "CALSCALE:GREGORIAN\r\n";
    echo "METHOD:PUBLISH\r\n";
    echo "X-WR-CALNAME:FarmaRed - Turnos de Farmacia\r\n";
    echo "X-WR-TIMEZONE:America/Santiago\r\n";

    foreach ($events as $ev) {
        $dtStart = date('Ymd\THis', strtotime($ev['fecha_inicio']));
        $dtEnd = date('Ymd\THis', strtotime($ev['fecha_fin']));
        $uid = "turno-{$ev['id']}-farmared@farmared.cl";
        $summary = str_replace(["\r", "\n"], ' ', $ev['titulo']);
        $desc = str_replace(["\r", "\n"], ['', '\n'], "Trabajador: {$ev['trabajador_nombre']}\nTipo: {$ev['tipo_turno']}\nEstado: {$ev['estado_asistencia']}\n{$ev['descripcion']}");
        $loc = str_replace(["\r", "\n"], ' ', $ev['ubicacion']);

        echo "BEGIN:VEVENT\r\n";
        echo "UID:{$uid}\r\n";
        echo "DTSTAMP:" . gmdate('Ymd\THis\Z') . "\r\n";
        echo "DTSTART;TZID=America/Santiago:{$dtStart}\r\n";
        echo "DTEND;TZID=America/Santiago:{$dtEnd}\r\n";
        echo "SUMMARY:{$summary}\r\n";
        echo "DESCRIPTION:{$desc}\r\n";
        echo "LOCATION:{$loc}\r\n";
        echo "STATUS:CONFIRMED\r\n";
        echo "END:VEVENT\r\n";
    }
    echo "END:VCALENDAR\r\n";
    exit();
} catch (Exception $e) {
    http_response_code(500);
    echo "Error generando calendario: " . $e->getMessage();
}
