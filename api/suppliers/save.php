<?php
/**
 * API ENDPOINT: CREAR / EDITAR PROVEEDOR CON VALIDACIÓN RUT (RFP-04)
 */
require_once __DIR__ . '/../config/security.php';
$user = requirePermission('ordenes_compra', 'COMPRAS');

$data = getJsonInput();
$id = intval($data['id'] ?? 0);
$rutRaw = trim($data['rut'] ?? '');
$razonSocial = trim($data['razon_social'] ?? '');
$giro = trim($data['giro'] ?? 'Distribución Farmacéutica');
$contacto = trim($data['contacto_nombre'] ?? '');
$email = trim($data['email'] ?? '');
$telefono = trim($data['telefono'] ?? '');
$direccion = trim($data['direccion'] ?? '');

if (empty($rutRaw) || empty($razonSocial)) {
    jsonResponse(['success' => false, 'error' => 'RUT y Razón Social del proveedor son obligatorios.'], 400);
}
if (!validateRutChile($rutRaw)) {
    jsonResponse(['success' => false, 'error' => 'RUT del proveedor inválido (Módulo 11).'], 400);
}
$rut = formatRutChile($rutRaw);

try {
    $db = getDB();
    if ($id > 0) {
        $db->prepare("UPDATE proveedores SET rut=?, razon_social=?, giro=?, contacto_nombre=?, email=?, telefono=?, direccion=? WHERE id=?")
           ->execute([$rut, $razonSocial, $giro, $contacto ?: null, $email ?: null, $telefono ?: null, $direccion ?: null, $id]);
        logAuditServer($db, 'MODIFICACION_PROVEEDOR', 'COMPRAS', "Actualización proveedor {$razonSocial} ({$rut})", $user);
        jsonResponse(['success' => true, 'id' => $id, 'message' => 'Proveedor actualizado correctamente.']);
    } else {
        $db->prepare("INSERT INTO proveedores (rut, razon_social, giro, contacto_nombre, email, telefono, direccion) VALUES (?, ?, ?, ?, ?, ?, ?)")
           ->execute([$rut, $razonSocial, $giro, $contacto ?: null, $email ?: null, $telefono ?: null, $direccion ?: null]);
        $newId = intval($db->lastInsertId());
        logAuditServer($db, 'CREACION_PROVEEDOR', 'COMPRAS', "Alta proveedor {$razonSocial} ({$rut})", $user);
        jsonResponse(['success' => true, 'id' => $newId, 'message' => "Proveedor '{$razonSocial}' registrado."]);
    }
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        jsonResponse(['success' => false, 'error' => 'Ya existe un proveedor con ese RUT.'], 409);
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
