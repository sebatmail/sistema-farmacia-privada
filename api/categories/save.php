<?php
/**
 * API ENDPOINT: CREAR O ACTUALIZAR CATEGORÍA DE PRODUCTOS / INSUMOS
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['categorias', 'productos'], 'CATEGORIAS');

$data = getJsonInput();
$action = trim($data['action'] ?? 'save');
$id = intval($data['id'] ?? 0);

try {
    $db = getDB();

    if ($action === 'delete' && $id > 0) {
        $used = intval($db->prepare("SELECT COUNT(*) FROM productos WHERE categoria_id = ? AND activo = 1")->execute([$id]) ? 0 : 0);
        $stmtChk = $db->prepare("SELECT COUNT(*) FROM productos WHERE categoria_id = ? AND activo = 1");
        $stmtChk->execute([$id]);
        $cnt = intval($stmtChk->fetchColumn());
        if ($cnt > 0) {
            jsonResponse(['success' => false, 'error' => "No se puede eliminar la categoría porque tiene {$cnt} producto(s) activo(s) asignado(s)."], 409);
        }
        $db->prepare("DELETE FROM categorias WHERE id = ?")->execute([$id]);
        logAuditServer($db, 'ELIMINACION_CATEGORIA', 'CATEGORIAS', "Eliminación de categoría ID #{$id}", $user);
        jsonResponse(['success' => true, 'message' => 'Categoría eliminada correctamente.']);
    }

    $nombre = trim($data['nombre'] ?? '');
    $tipo = strtoupper(trim($data['tipo'] ?? 'MEDICAMENTO'));
    $descripcion = trim($data['descripcion'] ?? '');

    if (!in_array($tipo, ['MEDICAMENTO', 'INSUMO', 'OTRO'], true)) {
        $tipo = 'MEDICAMENTO';
    }
    if (empty($nombre) || strlen($nombre) < 3) {
        jsonResponse(['success' => false, 'error' => 'El nombre de la categoría es obligatorio (mín. 3 caracteres).'], 400);
    }

    if ($id > 0) {
        $stmt = $db->prepare("UPDATE categorias SET nombre = ?, tipo = ?, descripcion = ? WHERE id = ?");
        $stmt->execute([$nombre, $tipo, $descripcion ?: null, $id]);
        logAuditServer($db, 'MODIFICACION_CATEGORIA', 'CATEGORIAS', "Categoría '{$nombre}' ({$tipo}) actualizada", $user);
        jsonResponse(['success' => true, 'id' => $id, 'message' => "Categoría '{$nombre}' actualizada correctamente."]);
    } else {
        $stmt = $db->prepare("INSERT INTO categorias (nombre, tipo, descripcion) VALUES (?, ?, ?)");
        $stmt->execute([$nombre, $tipo, $descripcion ?: null]);
        $newId = intval($db->lastInsertId());
        logAuditServer($db, 'CREACION_CATEGORIA', 'CATEGORIAS', "Nueva categoría '{$nombre}' ({$tipo}) creada", $user);
        jsonResponse(['success' => true, 'id' => $newId, 'message' => "Categoría '{$nombre}' registrada exitosamente."]);
    }
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        jsonResponse(['success' => false, 'error' => 'Ya existe una categoría con ese nombre.'], 409);
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
