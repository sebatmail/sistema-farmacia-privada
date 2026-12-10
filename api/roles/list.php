<?php
/**
 * API ENDPOINT: LISTAR ROLES Y PERMISOS (RFP-02)
 */
require_once __DIR__ . '/../config/security.php';
requireAuth();

const ALL_PERMISSIONS = [
    ['key' => 'pos', 'label' => 'Terminal POS y Ventas Directas'],
    ['key' => 'facturacion', 'label' => 'Boletas (39) y Facturas (33) Electrónicas'],
    ['key' => 'caja', 'label' => 'Apertura, Arqueo y Cierre Ciego de Caja'],
    ['key' => 'productos', 'label' => 'Gestión del Catálogo de Productos e Insumos'],
    ['key' => 'categorias', 'label' => 'Mantenedor de Categorías e Indicadores'],
    ['key' => 'inventario', 'label' => 'Inventario Vitrina / Bodega y Traslados'],
    ['key' => 'lotes', 'label' => 'Control de Lotes y Algoritmo FEFO'],
    ['key' => 'ordenes_compra', 'label' => 'Órdenes de Compra, Plantilla PDF y Proveedores'],
    ['key' => 'recetas', 'label' => 'Registro, Subida Segura y Saldo de Recetas'],
    ['key' => 'pacientes', 'label' => 'Directorio Clínico de Pacientes (AES-256)'],
    ['key' => 'controlados', 'label' => 'Libro Digital de Controlados ISP (D.S. 404/405)'],
    ['key' => 'visar_controlados', 'label' => 'Visación Q.F. de Psicotrópicos / Estupefacientes'],
    ['key' => 'convenios', 'label' => 'Convenios Isapres, Seguros y Descuentos'],
    ['key' => 'dashboard', 'label' => 'Dashboard Ejecutivo e Indicadores'],
    ['key' => 'reportes', 'label' => 'Reportes Exportables PDF y Excel (SII / ISP)'],
    ['key' => 'usuarios', 'label' => 'Gestión de Usuarios y Claves'],
    ['key' => 'roles', 'label' => 'Gestión de Roles y Matriz RBAC'],
    ['key' => 'auditoria', 'label' => 'Auditoría Inmutable y Trazabilidad Forense'],
    ['key' => 'turnos', 'label' => 'Horarios, Turnos y Google/Apple Calendar'],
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
