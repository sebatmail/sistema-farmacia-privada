<?php
/**
 * API ENDPOINT: CREAR, MODIFICAR O ACTIVAR/DESACTIVAR USUARIOS (RFP-01)
 */
require_once __DIR__ . '/../config/security.php';
$admin = requirePermission('usuarios', 'GESTION_USUARIOS');

$data = getJsonInput();
$action = trim($data['action'] ?? 'save');
$id = intval($data['id'] ?? 0);

try {
    $db = getDB();

    // Acción rápida: activar / desactivar usuario en BD
    if ($action === 'toggle_status') {
        if ($id <= 0) {
            jsonResponse(['success' => false, 'error' => 'ID de usuario inválido.'], 400);
        }
        if ($id === intval($admin['id'])) {
            jsonResponse(['success' => false, 'error' => 'No puede desactivar su propia cuenta mientras está en sesión.'], 400);
        }
        $stmtU = $db->prepare("SELECT id, nombre, email, activo FROM usuarios WHERE id = ?");
        $stmtU->execute([$id]);
        $target = $stmtU->fetch();
        if (!$target) {
            jsonResponse(['success' => false, 'error' => 'Usuario no encontrado.'], 404);
        }
        $nuevoEstado = isset($data['activo']) ? (intval($data['activo']) ? 1 : 0) : (intval($target['activo']) ? 0 : 1);
        $db->prepare("UPDATE usuarios SET activo = ? WHERE id = ?")->execute([$nuevoEstado, $id]);

        $estadoTxt = $nuevoEstado ? 'ACTIVO' : 'INACTIVO';
        logAuditServer($db, 'CAMBIO_ESTADO_USUARIO', 'GESTION_USUARIOS', "Usuario {$target['nombre']} ({$target['email']}) cambiado a {$estadoTxt}", $admin);
        jsonResponse(['success' => true, 'activo' => $nuevoEstado, 'message' => "Cuenta de {$target['nombre']} actualizada a {$estadoTxt}."]);
    }

    $rutRaw = trim($data['rut'] ?? '');
    $nombre = trim($data['nombre'] ?? '');
    $telefono = trim($data['telefono'] ?? '');
    $email = strtolower(trim($data['email'] ?? ''));
    $rolId = intval($data['rol_id'] ?? 0);
    $rolCodigo = strtoupper(trim($data['rol'] ?? ''));
    $password = $data['password'] ?? '';
    $activo = isset($data['activo']) ? (intval($data['activo']) ? 1 : 0) : 1;

    if (empty($rutRaw) || empty($nombre) || empty($email)) {
        jsonResponse(['success' => false, 'error' => 'RUT, Nombre y Correo son obligatorios.'], 400);
    }
    if (!validateRutChile($rutRaw)) {
        jsonResponse(['success' => false, 'error' => 'El RUT ingresado no es válido según algoritmo Módulo 11.'], 400);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(['success' => false, 'error' => 'El correo electrónico no tiene un formato válido.'], 400);
    }
    $rut = formatRutChile($rutRaw);

    // Resolver rol desde tabla roles
    if ($rolId > 0) {
        $stmtRol = $db->prepare("SELECT id, codigo FROM roles WHERE id = ? AND activo = 1");
        $stmtRol->execute([$rolId]);
    } else {
        $stmtRol = $db->prepare("SELECT id, codigo FROM roles WHERE codigo = ? AND activo = 1");
        $stmtRol->execute([$rolCodigo ?: 'VENDEDOR']);
    }
    $rolRow = $stmtRol->fetch();
    if (!$rolRow) {
        jsonResponse(['success' => false, 'error' => 'El rol seleccionado no existe o está inactivo.'], 400);
    }

    if ($id > 0) {
        if (!empty($password)) {
            if (strlen($password) < 6) {
                jsonResponse(['success' => false, 'error' => 'La contraseña debe tener al menos 6 caracteres.'], 400);
            }
            $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
            $stmt = $db->prepare("UPDATE usuarios SET rut = ?, nombre = ?, telefono = ?, email = ?, rol_id = ?, rol = ?, activo = ?, password = ? WHERE id = ?");
            $stmt->execute([$rut, $nombre, $telefono ?: null, $email, $rolRow['id'], $rolRow['codigo'], $activo, $hash, $id]);
        } else {
            $stmt = $db->prepare("UPDATE usuarios SET rut = ?, nombre = ?, telefono = ?, email = ?, rol_id = ?, rol = ?, activo = ? WHERE id = ?");
            $stmt->execute([$rut, $nombre, $telefono ?: null, $email, $rolRow['id'], $rolRow['codigo'], $activo, $id]);
        }

        logAuditServer($db, 'MODIFICACION_USUARIO', 'GESTION_USUARIOS', "Modificación de usuario ID #{$id} ({$nombre} - Rol: {$rolRow['codigo']})", $admin);
        jsonResponse(['success' => true, 'id' => $id, 'message' => 'Usuario actualizado exitosamente en MySQL.']);
    } else {
        if (empty($password) || strlen($password) < 6) {
            jsonResponse(['success' => false, 'error' => 'Debe asignar una contraseña inicial de al menos 6 caracteres.'], 400);
        }
        $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
        $stmt = $db->prepare("INSERT INTO usuarios (rut, nombre, telefono, email, rol_id, rol, activo, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([$rut, $nombre, $telefono ?: null, $email, $rolRow['id'], $rolRow['codigo'], $activo, $hash]);
        $newId = intval($db->lastInsertId());

        logAuditServer($db, 'CREACION_USUARIO', 'GESTION_USUARIOS', "Alta de usuario {$nombre} ({$email} - Rol: {$rolRow['codigo']})", $admin);
        jsonResponse(['success' => true, 'id' => $newId, 'message' => "Usuario {$nombre} registrado exitosamente."]);
    }
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        jsonResponse(['success' => false, 'error' => 'Ya existe un usuario registrado con ese RUT o correo electrónico.'], 409);
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
