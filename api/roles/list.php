<?php
/**
 * API ENDPOINT: LISTAR ROLES Y PERMISOS (RFP-02)
 */
require_once __DIR__ . '/../config/security.php';
requireAuth();

const ALL_PERMISSIONS = [
    ['key' => 'pos', 'label' => 'Terminal POS y Ventas'],
    ['key' => 'facturacion', 'label' => 'Boletas y Facturas Electrónicas'],
    ['key' => 'productos', 'label' => 'Gestión de Productos e Insumos'],
    ['key' => 'inventario', 'label' => 'Inventario Vitrina y Bodega'],
    ['key' => 'lotes', 'label' => 'Control de Lotes y FEFO'],
    ['key' => 'ordenes_compra', 'label' => 'Órdenes de Compra y Proveedores'],
    ['key' => 'recetas', 'label' => 'Gestión de Recetas Médicas'],
    ['key' => 'controlados', 'label' => 'Libro Digital de Controlados ISP'],
    ['key' => 'visar_controlados', 'label' => 'Visación Q.F. de Estupefacientes/Psicotrópicos'],
    ['key' => 'convenios', 'label' => 'Convenios Isapres y Seguros'],
    ['key' => 'dashboard', 'label' => 'Dashboard e Indicadores'],
    ['key' => 'reportes', 'label' => 'Reportes Exportables PDF y Excel'],
    ['key' => 'usuarios', 'label' => 'Gestión de Usuarios'],
    ['key' => 'roles', 'label' => 'Gestión de Roles y Permisos'],
    ['key' => 'auditoria', 'label' => 'Auditoría y Trazabilidad'],
    ['key' => 'turnos', 'label' => 'Horarios y Turnos'],
    ['key' => 'admin_panel', 'label' => 'Acceso a Suite Administrativa (/admin)']
];

try {
    $db = getDB();
    $rows = $db->query("
        SELECT r.*, (SELECT COUNT(*) FROM usuarios u WHERE u.rol_id = r.id) AS total_usuarios
        FROM roles r
        ORDER BY r.id ASC
    ")->fetchAll();

    foreach ($rows as &$r) {
        $perms = json_decode($r['permisos_json'] ?? '[]', true);
        $r['permisos'] = is_array($perms) ? $perms : [];
        unset($r['permisos_json']);
    }

    jsonResponse([
        'success' => true,
        'data' => $rows,
        'catalogo_permisos' => ALL_PERMISSIONS
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
