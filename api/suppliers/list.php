<?php
/**
 * API ENDPOINT: LISTAR PROVEEDORES (RFP-04)
 */
require_once __DIR__ . '/../config/security.php';
requireAnyPermission(['ordenes_compra', 'inventario', 'productos'], 'COMPRAS');

try {
    $db = getDB();
    $rows = $db->query("SELECT * FROM proveedores WHERE activo = 1 ORDER BY razon_social ASC")->fetchAll();
    jsonResponse(['success' => true, 'data' => $rows]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
