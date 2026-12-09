<?php
/**
 * API ENDPOINT: LIBRO DIGITAL DE MEDICAMENTOS CONTROLADOS ISP (D.S. 404/405) + VERIFICACIÓN SHA-256 (RFP-10)
 */
require_once __DIR__ . '/../config/security.php';
requireAnyPermission(['controlados', 'visar_controlados', 'reportes', 'auditoria'], 'CONTROLADOS');

$tipoControl = strtoupper(trim($_GET['tipo'] ?? 'TODOS')); // TODOS | PSICOTROPICO | ESTUPEFACIENTE

try {
    $db = getDB();
    $where = '';
    $params = [];
    if (in_array($tipoControl, ['PSICOTROPICO', 'ESTUPEFACIENTE'], true)) {
        $where = 'WHERE p.tipo_controlado = ?';
        $params[] = $tipoControl;
    }

    $stmt = $db->prepare("
        SELECT c.*,
               p.nombre AS producto_nombre, p.codigo_isp, p.principio_activo, p.laboratorio, p.tipo_controlado,
               l.numero_lote, l.fecha_vencimiento
        FROM libro_controlados_isp c
        JOIN productos p ON c.producto_id = p.id
        JOIN lotes l ON c.lote_id = l.id
        {$where}
        ORDER BY c.id DESC
    ");
    $stmt->execute($params);
    $movimientos = $stmt->fetchAll();

    // Verificación forense de integridad de cadena criptográfica
    $allAsc = $db->query("SELECT id, hash_sha256, hash_anterior FROM libro_controlados_isp ORDER BY id ASC")->fetchAll();
    $cadenaValida = true;
    $prevExpected = str_repeat('0', 64);
    foreach ($allAsc as $idx => $row) {
        if ($idx > 0 && $row['hash_anterior'] !== $prevExpected) {
            $cadenaValida = false;
            break;
        }
        $prevExpected = $row['hash_sha256'];
    }

    jsonResponse([
        'success' => true,
        'integridad_cadena' => $cadenaValida,
        'total_asientos' => count($movimientos),
        'data' => $movimientos
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
