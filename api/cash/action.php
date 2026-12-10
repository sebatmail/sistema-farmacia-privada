<?php
/**
 * API ENDPOINT: APERTURA Y CIERRE CIEGO DE CAJA DIARIA CON AUDITORÍA INMUTABLE
 */
require_once __DIR__ . '/../config/security.php';
$user = requirePermission('caja', 'CAJA_DIARIA');

$data = getJsonInput();
$action = strtolower(trim($data['action'] ?? ''));

try {
    $db = getDB();

    if ($action === 'abrir') {
        $abierta = $db->query("SELECT id FROM caja_turnos WHERE estado = 'ABIERTA' LIMIT 1")->fetch();
        if ($abierta) {
            jsonResponse(['success' => false, 'error' => 'Ya existe una caja abierta activa. Debe cerrarla antes de abrir otra.'], 409);
        }
        $fondoInicial = max(0, intval($data['fondo_inicial'] ?? 50000));
        $stmt = $db->prepare("
            INSERT INTO caja_turnos (usuario_id, fondo_inicial, total_esperado, estado, fecha_apertura)
            VALUES (?, ?, ?, 'ABIERTA', NOW())
        ");
        $stmt->execute([$user['id'], $fondoInicial, $fondoInicial]);
        $newId = intval($db->lastInsertId());

        logAuditServer($db, 'APERTURA_CAJA', 'CAJA_DIARIA', "Apertura de caja #{$newId} con fondo inicial \$" . number_format($fondoInicial, 0, ',', '.'), $user);
        jsonResponse(['success' => true, 'id' => $newId, 'message' => "Caja abierta con fondo inicial de $" . number_format($fondoInicial, 0, ',', '.') . "."]);
    } elseif ($action === 'cerrar') {
        $abierta = $db->query("SELECT * FROM caja_turnos WHERE estado = 'ABIERTA' ORDER BY id DESC LIMIT 1")->fetch();
        if (!$abierta) {
            jsonResponse(['success' => false, 'error' => 'No hay ninguna caja abierta para cerrar.'], 400);
        }
        $declarado = max(0, intval($data['total_declarado_ciego'] ?? 0));
        $esperado = intval($abierta['total_esperado']);
        $diferencia = $declarado - $esperado;

        $stmt = $db->prepare("
            UPDATE caja_turnos
            SET total_declarado_ciego = ?, diferencia = ?, estado = 'CERRADA', fecha_cierre = NOW()
            WHERE id = ?
        ");
        $stmt->execute([$declarado, $diferencia, $abierta['id']]);

        logAuditServer($db, 'CIERRE_CAJA', 'CAJA_DIARIA', "Cierre ciego caja #{$abierta['id']}: Esperado \${$esperado}, Declarado \${$declarado}, Diferencia \${$diferencia}", $user);
        jsonResponse([
            'success' => true,
            'esperado' => $esperado,
            'declarado' => $declarado,
            'diferencia' => $diferencia,
            'message' => "Caja #{$abierta['id']} cerrada. Diferencia de arqueo: $" . number_format($diferencia, 0, ',', '.') . "."
        ]);
    } else {
        jsonResponse(['success' => false, 'error' => 'Acción de caja no válida (use abrir o cerrar).'], 400);
    }
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
