<?php
/**
 * API ENDPOINT: CREAR, MODIFICAR O ACTIVAR/DESACTIVAR CONVENIOS E ISAPRES/SEGUROS (RFP-08)
 */
require_once __DIR__ . '/../config/security.php';
$user = requirePermission('convenios', 'CONVENIOS');

$data = getJsonInput();
$action = trim($data['action'] ?? 'save');
$id = intval($data['id'] ?? 0);

try {
    $db = getDB();

    if ($action === 'toggle_status' && $id > 0) {
        $stmt = $db->prepare("SELECT nombre, activo FROM convenios WHERE id = ?");
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            jsonResponse(['success' => false, 'error' => 'Convenio no encontrado.'], 404);
        }
        $nuevo = intval($row['activo']) ? 0 : 1;
        $db->prepare("UPDATE convenios SET activo = ? WHERE id = ?")->execute([$nuevo, $id]);
        logAuditServer($db, 'CAMBIO_ESTADO_CONVENIO', 'CONVENIOS', "Convenio '{$row['nombre']}' cambiado a " . ($nuevo ? 'ACTIVO' : 'INACTIVO'), $user);
        jsonResponse(['success' => true, 'activo' => $nuevo, 'message' => 'Estado del convenio actualizado.']);
    }

    $codigo = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '-', trim($data['codigo'] ?? '')));
    $nombre = trim($data['nombre'] ?? '');
    $tipo = strtoupper(trim($data['tipo'] ?? 'ISAPRE'));
    $porcentaje = floatval($data['porcentaje_descuento'] ?? 0);
    $tope = !empty($data['tope_monto']) ? intval($data['tope_monto']) : null;
    $detalle = trim($data['cobertura_detalle'] ?? '');
    $reqRut = isset($data['requiere_validacion_rut']) ? (intval($data['requiere_validacion_rut']) ? 1 : 0) : 1;
    $activo = isset($data['activo']) ? (intval($data['activo']) ? 1 : 0) : 1;

    if (!in_array($tipo, ['ISAPRE', 'SEGURO_COMPLEMENTARIO', 'FONASA', 'CONVENIO_COMERCIAL'], true)) {
        $tipo = 'ISAPRE';
    }
    if (empty($nombre) || empty($codigo) || $porcentaje < 0 || $porcentaje > 90) {
        jsonResponse(['success' => false, 'error' => 'Código, Nombre y Porcentaje de descuento (0–90%) son obligatorios.'], 400);
    }

    if ($id > 0) {
        $db->prepare("
            UPDATE convenios SET codigo=?, nombre=?, tipo=?, porcentaje_descuento=?, tope_monto=?, cobertura_detalle=?, requiere_validacion_rut=?, activo=?
            WHERE id=?
        ")->execute([$codigo, $nombre, $tipo, $porcentaje, $tope, $detalle ?: null, $reqRut, $activo, $id]);
        logAuditServer($db, 'MODIFICACION_CONVENIO', 'CONVENIOS', "Actualización convenio {$nombre} ({$tipo}, {$porcentaje}%)", $user);
        jsonResponse(['success' => true, 'id' => $id, 'message' => "Convenio '{$nombre}' actualizado."]);
    } else {
        $db->prepare("
            INSERT INTO convenios (codigo, nombre, tipo, porcentaje_descuento, tope_monto, cobertura_detalle, requiere_validacion_rut, activo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ")->execute([$codigo, $nombre, $tipo, $porcentaje, $tope, $detalle ?: null, $reqRut, $activo]);
        $newId = intval($db->lastInsertId());
        logAuditServer($db, 'CREACION_CONVENIO', 'CONVENIOS', "Creación convenio {$nombre} ({$tipo}, {$porcentaje}%)", $user);
        jsonResponse(['success' => true, 'id' => $newId, 'message' => "Convenio '{$nombre}' registrado correctamente."]);
    }
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        jsonResponse(['success' => false, 'error' => 'Ya existe un convenio con ese código.'], 409);
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
