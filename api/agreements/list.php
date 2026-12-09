<?php
/**
 * API ENDPOINT: LISTAR CONVENIOS (ISAPRES, SEGUROS COMPLEMENTARIOS, FONASA, COMERCIALES) (RFP-08)
 */
require_once __DIR__ . '/../config/security.php';
requireAuth();

$onlyActive = isset($_GET['active']) && $_GET['active'] === '1';

try {
    $db = getDB();
    $where = $onlyActive ? 'WHERE activo = 1' : '';
    $rows = $db->query("SELECT * FROM convenios {$where} ORDER BY tipo ASC, nombre ASC")->fetchAll();
    jsonResponse(['success' => true, 'data' => $rows]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
