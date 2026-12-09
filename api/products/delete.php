<?php
/**
 * API ENDPOINT: ELIMINAR O DESACTIVAR PRODUCTO PRESERVANDO TRAZABILIDAD HISTÓRICA (RFP-03)
 */
require_once __DIR__ . '/../config/security.php';
$user = requirePermission('productos', 'CATALOGO_PRODUCTOS');

$data = getJsonInput();
$id = intval($data['id'] ?? 0);

if ($id <= 0) {
    jsonResponse(['success' => false, 'error' => 'ID de producto inválido.'], 400);
}

try {
    $db = getDB();
    $stmtProd = $db->prepare("SELECT nombre, codigo_isp FROM productos WHERE id = ?");
    $stmtProd->execute([$id]);
    $prod = $stmtProd->fetch();
    if (!$prod) {
        jsonResponse(['success' => false, 'error' => 'Producto no encontrado.'], 404);
    }

    $ventasCount = (int)$db->query("SELECT COUNT(*) FROM venta_detalles WHERE producto_id = {$id}")->fetchColumn();
    $ispCount = (int)$db->query("SELECT COUNT(*) FROM libro_controlados_isp WHERE producto_id = {$id}")->fetchColumn();
    $ocCount = (int)$db->query("SELECT COUNT(*) FROM orden_compra_detalles WHERE producto_id = {$id}")->fetchColumn();

    if ($ventasCount > 0 || $ispCount > 0 || $ocCount > 0) {
        $db->prepare("UPDATE productos SET activo = 0 WHERE id = ?")->execute([$id]);
        $db->prepare("UPDATE lotes SET stock_vitrina = 0, stock_bodega = 0 WHERE producto_id = ?")->execute([$id]);
        logAuditServer($db, 'DESACTIVACION_PRODUCTO', 'CATALOGO_PRODUCTOS', "Producto '{$prod['nombre']}' desactivado lógicamente por tener historial contable/ISP", $user);
        jsonResponse([
            'success' => true,
            'warning' => true,
            'message' => "El producto '{$prod['nombre']}' posee historial de ventas/compras/ISP. Fue desactivado comercialmente preservando su trazabilidad."
        ]);
    }

    $db->prepare("DELETE FROM transferencias_internas WHERE producto_id = ?")->execute([$id]);
    $db->prepare("DELETE FROM lotes WHERE producto_id = ?")->execute([$id]);
    $db->prepare("DELETE FROM productos WHERE id = ?")->execute([$id]);

    logAuditServer($db, 'ELIMINACION_PRODUCTO', 'CATALOGO_PRODUCTOS', "Eliminación definitiva de '{$prod['nombre']}' ({$prod['codigo_isp']})", $user);
    jsonResponse(['success' => true, 'message' => "Producto '{$prod['nombre']}' eliminado correctamente."]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => 'Error al eliminar: ' . $e->getMessage()], 500);
}
