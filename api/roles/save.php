<?php
/**
 * API ENDPOINT: CREAR, MODIFICAR O DESACTIVAR ROLES Y PERMISOS (RFP-02)
 */
require_once __DIR__ . '/../config/security.php';
$admin = requirePermission('roles', 'GESTION_ROLES');

$data = getJsonInput();
$id = intval($data['id'] ?? 0);
$codigo = strtoupper(preg_replace('/[^A-Za-z0-9_]/', '_', trim($data['codigo'] ?? '')));
$nombre = trim($data['nombre'] ?? '');
$descripcion = trim($data['descripcion'] ?? '');
$permisos = $data['permisos'] ?? [];
$activo = isset($data['activo']) ? (intval($data['activo']) ? 1 : 0) : 1;

if (empty($nombre) || ($id <= 0 && empty($codigo))) {
    jsonResponse(['success' => false, 'error' => 'Código y Nombre del rol son obligatorios.'], 400);
}
if (!is_array($permisos)) {
    $permisos = [];
}
$permisosClean = array_values(array_unique(array_map('strval', $permisos)));
$permisosJson = json_encode($permisosClean, JSON_UNESCAPED_UNICODE);

try {
    $db = getDB();
    if ($id > 0) {
        $stmtChk = $db->prepare("SELECT id, codigo, es_sistema FROM roles WHERE id = ?");
        $stmtChk->execute([$id]);
        $existing = $stmtChk->fetch();
        if (!$existing) {
            jsonResponse(['success' => false, 'error' => 'Rol no encontrado.'], 404);
        }
        if ($existing['codigo'] === 'ADMIN' && $activo === 0) {
            jsonResponse(['success' => false, 'error' => 'El rol ADMIN no puede ser desactivado.'], 400);
        }

        $stmt = $db->prepare("UPDATE roles SET nombre = ?, descripcion = ?, permisos_json = ?, activo = ? WHERE id = ?");
        $stmt->execute([$nombre, $descripcion ?: null, $permisosJson, $activo, $id]);

        logAuditServer($db, 'MODIFICACION_ROL', 'GESTION_ROLES', "Actualización de permisos del rol {$existing['codigo']} ({$nombre})", $admin);
        jsonResponse(['success' => true, 'id' => $id, 'message' => "Rol '{$nombre}' actualizado correctamente."]);
    } else {
        $stmt = $db->prepare("INSERT INTO roles (codigo, nombre, descripcion, permisos_json, es_sistema, activo) VALUES (?, ?, ?, ?, 0, ?)");
        $stmt->execute([$codigo, $nombre, $descripcion ?: null, $permisosJson, $activo]);
        $newId = intval($db->lastInsertId());

        logAuditServer($db, 'CREACION_ROL', 'GESTION_ROLES', "Creación de nuevo perfil {$codigo} ({$nombre}) con " . count($permisosClean) . " permisos", $admin);
        jsonResponse(['success' => true, 'id' => $newId, 'message' => "Rol '{$nombre}' creado correctamente."]);
    }
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        jsonResponse(['success' => false, 'error' => 'Ya existe un rol con ese código.'], 409);
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
