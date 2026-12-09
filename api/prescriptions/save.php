<?php
/**
 * API ENDPOINT: REGISTRAR RECETA FÍSICA/DIGITAL, VALIDAR RUT/MÉDICO/VIGENCIA Y VISAR Q.F. (RFP-09 / RFP-10)
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['recetas', 'controlados', 'visar_controlados'], 'RECETAS');

$data = getJsonInput();
$action = trim($data['action'] ?? 'create');

try {
    $db = getDB();

    // Visación exclusiva por Químico Farmacéutico (o Admin) para recetas retenidas / cheque
    if ($action === 'visar') {
        $qf = requireAnyPermission(['visar_controlados'], 'CONTROLADOS');
        $recetaId = intval($data['id'] ?? 0);
        $stmt = $db->prepare("SELECT id, folio, tipo_receta, estado FROM recetas WHERE id = ?");
        $stmt->execute([$recetaId]);
        $rec = $stmt->fetch();
        if (!$rec) {
            jsonResponse(['success' => false, 'error' => 'Receta no encontrada.'], 404);
        }
        $db->prepare("UPDATE recetas SET visado_por_qf = ? WHERE id = ?")->execute([$qf['id'], $recetaId]);
        logAuditServer($db, 'VISACION_RECETA_QF', 'CONTROLADOS', "Receta {$rec['folio']} ({$rec['tipo_receta']}) visada por {$qf['nombre']}", $qf);
        jsonResponse(['success' => true, 'message' => "Receta {$rec['folio']} visada conforme por {$qf['nombre']}."]);
    }

    $folio = strtoupper(trim($data['folio'] ?? ''));
    $formato = strtoupper(trim($data['formato'] ?? 'FISICA'));
    if (!in_array($formato, ['FISICA', 'DIGITAL'], true)) $formato = 'FISICA';

    $rutPacRaw = trim($data['rut_paciente'] ?? '');
    $nombrePac = trim($data['nombre_paciente'] ?? '');
    $rutMedRaw = trim($data['rut_medico'] ?? '');
    $nombreMed = trim($data['nombre_medico'] ?? '');
    $rnpiMed = preg_replace('/[^0-9]/', '', trim($data['rnpi_medico'] ?? ''));
    $productoId = !empty($data['producto_id']) ? intval($data['producto_id']) : null;
    $fechaEmision = trim($data['fecha_emision'] ?? date('Y-m-d'));
    $vigenciaDias = max(1, min(180, intval($data['vigencia_dias'] ?? 30)));
    $dosisAutorizada = max(1, intval($data['dosis_autorizada'] ?? 1));
    $tipoReceta = strtoupper(trim($data['tipo_receta'] ?? 'SIMPLE'));
    $indicaciones = trim($data['indicaciones'] ?? '');
    $archivoAdjunto = trim($data['archivo_adjunto'] ?? '');

    if (!in_array($tipoReceta, ['SIMPLE', 'RETENIDA', 'CHEQUE'], true)) {
        $tipoReceta = 'SIMPLE';
    }

    if (empty($folio)) {
        $prefix = $tipoReceta === 'CHEQUE' ? 'CHE' : ($tipoReceta === 'RETENIDA' ? 'RET' : 'REC');
        $folio = $prefix . '-' . date('Y') . '-' . rand(1000, 9999);
    }

    // Validaciones obligatorias RFP-09
    if (empty($rutPacRaw) || !validateRutChile($rutPacRaw)) {
        jsonResponse(['success' => false, 'error' => 'RUT del paciente inválido (Módulo 11).'], 400);
    }
    if (empty($nombrePac)) {
        jsonResponse(['success' => false, 'error' => 'El nombre completo del paciente es obligatorio.'], 400);
    }
    if (empty($rutMedRaw) || !validateRutChile($rutMedRaw)) {
        jsonResponse(['success' => false, 'error' => 'RUT del médico prescriptor inválido (Módulo 11).'], 400);
    }
    if (empty($nombreMed)) {
        jsonResponse(['success' => false, 'error' => 'El nombre del médico prescriptor es obligatorio.'], 400);
    }
    if (!validateRnpi($rnpiMed)) {
        jsonResponse(['success' => false, 'error' => 'El código RNPI del médico prescriptor debe tener entre 4 y 8 dígitos numéricos.'], 400);
    }
    if (strtotime($fechaEmision) === false) {
        jsonResponse(['success' => false, 'error' => 'Fecha de emisión inválida.'], 400);
    }

    $rutPac = formatRutChile($rutPacRaw);
    $rutMed = formatRutChile($rutMedRaw);
    $fechaVenc = date('Y-m-d', strtotime("{$fechaEmision} +{$vigenciaDias} days"));
    $estadoInicial = ($fechaVenc < date('Y-m-d')) ? 'CADUCADA' : 'ACTIVA';

    // Vincular o crear ficha de paciente si existe
    $stmtPac = $db->prepare("SELECT id FROM pacientes WHERE REPLACE(REPLACE(UPPER(rut),'.',''),'-','') = ? LIMIT 1");
    $stmtPac->execute([cleanRut($rutPac)]);
    $pacRow = $stmtPac->fetch();
    $pacienteId = $pacRow ? intval($pacRow['id']) : null;

    // Auto-visar si registra directamente el Químico Farmacéutico
    $visadoPorQf = ($user['rol'] === 'QUIMICO_FARMACEUTICO' && in_array($tipoReceta, ['RETENIDA', 'CHEQUE'], true))
        ? intval($user['id'])
        : null;

    // Validar nombre seguro de archivo adjunto digital
    $safeAdjunto = null;
    if ($formato === 'DIGITAL' && !empty($archivoAdjunto)) {
        $safeAdjunto = preg_replace('/[^A-Za-z0-9._-]/', '_', basename($archivoAdjunto));
    }

    $indicacionesEnc = encryptSensitive($indicaciones);

    $stmt = $db->prepare("
        INSERT INTO recetas (
            folio, formato, archivo_adjunto, paciente_id, rut_paciente, nombre_paciente,
            rut_medico, nombre_medico, rnpi_medico, producto_id, fecha_emision,
            vigencia_dias, fecha_vencimiento, dosis_autorizada, dosis_restante,
            tipo_receta, estado, indicaciones_enc, registrado_por, visado_por_qf
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([
        $folio, $formato, $safeAdjunto, $pacienteId, $rutPac, $nombrePac,
        $rutMed, $nombreMed, $rnpiMed, $productoId, $fechaEmision,
        $vigenciaDias, $fechaVenc, $dosisAutorizada, $dosisAutorizada,
        $tipoReceta, $estadoInicial, $indicacionesEnc, $user['id'], $visadoPorQf
    ]);
    $newId = intval($db->lastInsertId());

    logAuditServer($db, 'REGISTRO_RECETA', 'RECETAS', "Receta {$formato} {$tipoReceta} Folio {$folio} (Paciente {$rutPac}, Médico RNPI {$rnpiMed}, Dosis: {$dosisAutorizada}, Vence: {$fechaVenc})", $user);

    jsonResponse([
        'success' => true,
        'id' => $newId,
        'folio' => $folio,
        'estado' => $estadoInicial,
        'fecha_vencimiento' => $fechaVenc,
        'message' => "Receta {$folio} registrada y validada (vigencia hasta {$fechaVenc})."
    ]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        jsonResponse(['success' => false, 'error' => 'Ya existe una receta registrada con ese folio.'], 409);
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
