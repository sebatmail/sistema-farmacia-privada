<?php
/**
 * API ENDPOINT: VALIDACIÓN DE COBERTURA DE BENEFICIOS (RUT + ISAPRE + SEGURO COMPLEMENTARIO) (RFP-08)
 */
require_once __DIR__ . '/../config/security.php';
requireAnyPermission(['pos', 'convenios', 'recetas'], 'CONVENIOS');

$data = getJsonInput();
$rutRaw = trim($data['rut'] ?? '');
$convenioId = !empty($data['convenio_id']) ? intval($data['convenio_id']) : null;
$seguroId = !empty($data['seguro_id']) ? intval($data['seguro_id']) : null;

if (empty($rutRaw) || !validateRutChile($rutRaw)) {
    jsonResponse(['success' => false, 'valido' => false, 'error' => 'RUT del beneficiario inválido según Módulo 11.'], 400);
}

$rutFormateado = formatRutChile($rutRaw);
$rutClean = cleanRut($rutRaw);

try {
    $db = getDB();

    // Buscar ficha de paciente si existe
    $stmtPac = $db->prepare("
        SELECT p.id, p.rut, p.nombre, p.convenio_id, p.seguro_id,
               c.nombre AS convenio_nombre, c.tipo AS convenio_tipo, c.porcentaje_descuento AS convenio_pct, c.tope_monto AS convenio_tope,
               s.nombre AS seguro_nombre, s.porcentaje_descuento AS seguro_pct, s.tope_monto AS seguro_tope
        FROM pacientes p
        LEFT JOIN convenios c ON p.convenio_id = c.id AND c.activo = 1
        LEFT JOIN convenios s ON p.seguro_id = s.id AND s.activo = 1
        WHERE REPLACE(REPLACE(UPPER(p.rut), '.', ''), '-', '') = ? AND p.activo = 1
        LIMIT 1
    ");
    $stmtPac->execute([$rutClean]);
    $paciente = $stmtPac->fetch();

    $convObj = null;
    if ($convenioId) {
        $stmtC = $db->prepare("SELECT * FROM convenios WHERE id = ? AND activo = 1");
        $stmtC->execute([$convenioId]);
        $convObj = $stmtC->fetch() ?: null;
    } elseif ($paciente && !empty($paciente['convenio_id'])) {
        $stmtC = $db->prepare("SELECT * FROM convenios WHERE id = ? AND activo = 1");
        $stmtC->execute([$paciente['convenio_id']]);
        $convObj = $stmtC->fetch() ?: null;
    }

    $segObj = null;
    if ($seguroId) {
        $stmtS = $db->prepare("SELECT * FROM convenios WHERE id = ? AND activo = 1");
        $stmtS->execute([$seguroId]);
        $segObj = $stmtS->fetch() ?: null;
    } elseif ($paciente && !empty($paciente['seguro_id'])) {
        $stmtS = $db->prepare("SELECT * FROM convenios WHERE id = ? AND activo = 1");
        $stmtS->execute([$paciente['seguro_id']]);
        $segObj = $stmtS->fetch() ?: null;
    }

    // Recetas activas con saldo del paciente
    $db->query("UPDATE recetas SET estado = 'CADUCADA' WHERE fecha_vencimiento < CURDATE() AND estado IN ('ACTIVA','DISPENSADA_PARCIAL')");
    $stmtRec = $db->prepare("
        SELECT r.id, r.folio, r.formato, r.tipo_receta, r.estado, r.dosis_autorizada, r.dosis_restante,
               r.fecha_vencimiento, r.nombre_medico, r.rnpi_medico, r.producto_id, p.nombre AS producto_nombre
        FROM recetas r
        LEFT JOIN productos p ON r.producto_id = p.id
        WHERE REPLACE(REPLACE(UPPER(r.rut_paciente), '.', ''), '-', '') = ?
          AND r.estado IN ('ACTIVA', 'DISPENSADA_PARCIAL')
          AND r.dosis_restante > 0
          AND r.fecha_vencimiento >= CURDATE()
        ORDER BY r.fecha_vencimiento ASC
    ");
    $stmtRec->execute([$rutClean]);
    $recetasActivas = $stmtRec->fetchAll();

    jsonResponse([
        'success' => true,
        'valido' => true,
        'rut_formateado' => $rutFormateado,
        'paciente' => $paciente ?: null,
        'convenio' => $convObj,
        'seguro' => $segObj,
        'recetas_activas' => $recetasActivas,
        'mensaje' => $convObj
            ? "Cobertura validada: {$convObj['nombre']} ({$convObj['porcentaje_descuento']}%)" . ($segObj ? " + {$segObj['nombre']} ({$segObj['porcentaje_descuento']}%)" : '')
            : 'RUT válido. Atención Particular sin convenio activo.'
    ]);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
