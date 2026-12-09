<?php
/**
 * API ENDPOINT: CREAR / ACTUALIZAR PACIENTE CON VALIDACIÓN RUT Y CIFRADO AES-256-GCM
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['pos', 'recetas', 'admin_panel'], 'PACIENTES');

$data = getJsonInput();
$id = intval($data['id'] ?? 0);
$rutRaw = trim($data['rut'] ?? '');
$nombre = trim($data['nombre'] ?? '');
$email = trim($data['email'] ?? '');
$telefono = trim($data['telefono'] ?? '');
$direccion = trim($data['direccion'] ?? '');
$convenioId = !empty($data['convenio_id']) ? intval($data['convenio_id']) : null;
$seguroId = !empty($data['seguro_id']) ? intval($data['seguro_id']) : null;
$notasSensibles = $data['datos_sensibles'] ?? null;

if (empty($rutRaw) || empty($nombre)) {
    jsonResponse(['success' => false, 'error' => 'RUT y Nombre del paciente son obligatorios.'], 400);
}
if (!validateRutChile($rutRaw)) {
    jsonResponse(['success' => false, 'error' => 'RUT del paciente inválido según algoritmo Módulo 11.'], 400);
}
$rut = formatRutChile($rutRaw);
$encSensibles = encryptSensitive($notasSensibles);

try {
    $db = getDB();
    if ($id > 0) {
        $stmt = $db->prepare("
            UPDATE pacientes
            SET rut = ?, nombre = ?, email = ?, telefono = ?, direccion = ?, convenio_id = ?, seguro_id = ?,
                datos_sensibles_enc = COALESCE(?, datos_sensibles_enc)
            WHERE id = ?
        ");
        $stmt->execute([$rut, $nombre, $email ?: null, $telefono ?: null, $direccion ?: null, $convenioId, $seguroId, $encSensibles, $id]);
        logAuditServer($db, 'MODIFICACION_PACIENTE', 'PACIENTES', "Actualización ficha paciente {$nombre} ({$rut})", $user);
        jsonResponse(['success' => true, 'id' => $id, 'message' => 'Paciente actualizado correctamente.']);
    } else {
        $stmt = $db->prepare("
            INSERT INTO pacientes (rut, nombre, email, telefono, direccion, convenio_id, seguro_id, datos_sensibles_enc)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$rut, $nombre, $email ?: null, $telefono ?: null, $direccion ?: null, $convenioId, $seguroId, $encSensibles]);
        $newId = intval($db->lastInsertId());
        logAuditServer($db, 'CREACION_PACIENTE', 'PACIENTES', "Registro de nuevo paciente {$nombre} ({$rut})", $user);
        jsonResponse(['success' => true, 'id' => $newId, 'message' => 'Paciente registrado correctamente.']);
    }
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        jsonResponse(['success' => false, 'error' => 'Ya existe un paciente registrado con ese RUT.'], 409);
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
