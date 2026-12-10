<?php
/**
 * API ENDPOINT: CHECKOUT ATÓMICO POS - VENTAS, BOLETA/FACTURA DTE, CONVENIOS, RECETAS, FEFO Y LIBRO ISP
 * Cubre RFP-05, RFP-06, RFP-07, RFP-08, RFP-09 y RFP-10 en una transacción InnoDB ACID
 */
require_once __DIR__ . '/../config/security.php';
$user = requireAnyPermission(['pos', 'facturacion'], 'POS_VENTAS');

$data = getJsonInput();
$items = $data['items'] ?? [];
$tipoDte = strtoupper(trim($data['tipo_dte'] ?? 'BOLETA_ELECTRONICA'));
if (!in_array($tipoDte, ['BOLETA_ELECTRONICA', 'FACTURA_ELECTRONICA'], true)) {
    $tipoDte = 'BOLETA_ELECTRONICA';
}
$codigoSii = ($tipoDte === 'FACTURA_ELECTRONICA') ? 33 : 39;

$rutClienteRaw = trim($data['rut_cliente'] ?? '');
$nombreCliente = trim($data['nombre_cliente'] ?? 'Cliente Mostrador');
$receptorRazon = trim($data['receptor_razon_social'] ?? '');
$receptorGiro = trim($data['receptor_giro'] ?? '');
$receptorDireccion = trim($data['receptor_direccion'] ?? '');

$convenioId = !empty($data['convenio_id']) ? intval($data['convenio_id']) : null;
$seguroId = !empty($data['seguro_id']) ? intval($data['seguro_id']) : null;
$descComercialPct = max(0.0, min(50.0, floatval($data['descuento_comercial_pct'] ?? 0)));
$recetaId = !empty($data['receta_id']) ? intval($data['receta_id']) : null;
$folioRecetaInput = strtoupper(trim($data['folio_receta'] ?? ''));

$metodoPago = strtoupper(trim($data['metodo_pago'] ?? 'EFECTIVO'));
$metodosValidos = ['EFECTIVO', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'TRANSFERENCIA', 'IMED'];
if (!in_array($metodoPago, $metodosValidos, true)) {
    $metodoPago = 'EFECTIVO';
}

$esTercero = !empty($data['es_tercero']) ? 1 : 0;
$rutTerceroRaw = trim($data['rut_receptor_tercero'] ?? '');
$nombreTercero = trim($data['nombre_receptor_tercero'] ?? '');
$relacionTercero = trim($data['relacion_receptor_tercero'] ?? '');
$telefonoTercero = trim($data['telefono_receptor'] ?? '');

if (empty($items) || !is_array($items)) {
    jsonResponse(['success' => false, 'message' => 'El carrito de compras está vacío.'], 400);
}
if (empty($rutClienteRaw) || !validateRutChile($rutClienteRaw)) {
    jsonResponse(['success' => false, 'message' => 'Debe ingresar un RUT chileno válido (Módulo 11) para el cliente/receptor.'], 400);
}
$rutCliente = formatRutChile($rutClienteRaw);

if ($esTercero && (!empty($rutTerceroRaw) && !validateRutChile($rutTerceroRaw))) {
    jsonResponse(['success' => false, 'message' => 'El RUT del tercero que retira es inválido (Módulo 11).'], 400);
}
$rutTercero = ($esTercero && !empty($rutTerceroRaw)) ? formatRutChile($rutTerceroRaw) : null;

if ($tipoDte === 'FACTURA_ELECTRONICA') {
    if (empty($receptorRazon) || empty($receptorGiro) || empty($receptorDireccion)) {
        jsonResponse(['success' => false, 'message' => 'Para emitir Factura Electrónica (DTE 33) debe ingresar Razón Social, Giro y Dirección Tributaria del receptor.'], 400);
    }
    $nombreCliente = $receptorRazon;
}

try {
    $db = getDB();
    $db->beginTransaction();

    // 1. Resolver convenio Isapre/Fonasa y Seguro Complementario reales desde BD
    $convenioObj = null;
    if ($convenioId) {
        $stmtC = $db->prepare("SELECT * FROM convenios WHERE id = ? AND activo = 1");
        $stmtC->execute([$convenioId]);
        $convenioObj = $stmtC->fetch() ?: null;
    }

    $seguroObj = null;
    if ($seguroId) {
        $stmtS = $db->prepare("SELECT * FROM convenios WHERE id = ? AND activo = 1");
        $stmtS->execute([$seguroId]);
        $seguroObj = $stmtS->fetch() ?: null;
    }

    // 2. Resolver paciente en BD si existe
    $stmtPac = $db->prepare("SELECT id FROM pacientes WHERE REPLACE(REPLACE(UPPER(rut),'.',''),'-','') = ? LIMIT 1");
    $stmtPac->execute([cleanRut($rutCliente)]);
    $pacRow = $stmtPac->fetch();
    $pacienteId = $pacRow ? intval($pacRow['id']) : null;

    // 3. Resolver receta si se proporcionó ID o folio
    $recetaObj = null;
    if ($recetaId) {
        $stmtR = $db->prepare("SELECT * FROM recetas WHERE id = ? FOR UPDATE");
        $stmtR->execute([$recetaId]);
        $recetaObj = $stmtR->fetch() ?: null;
    } elseif (!empty($folioRecetaInput)) {
        $stmtR = $db->prepare("SELECT * FROM recetas WHERE UPPER(folio) = ? FOR UPDATE");
        $stmtR->execute([$folioRecetaInput]);
        $recetaObj = $stmtR->fetch() ?: null;
        if ($recetaObj) {
            $recetaId = intval($recetaObj['id']);
        }
    }

    $subtotalBruto = 0;
    $ahorroCenabastTotal = 0;
    $subtotalPostCenabast = 0;
    $planDespacho = [];
    $requiereRecetaControlada = false;
    $requiereRecetaCheque = false;
    $cantidadControladaTotal = 0;
    $cantidadRecetaTotal = 0;

    // 4. Validar productos, stock vigente multi-lote FEFO y requisitos de receta
    foreach ($items as $rawIt) {
        $prodId = intval($rawIt['producto_id'] ?? 0);
        $cant = intval($rawIt['cantidad'] ?? 0);
        if ($prodId <= 0 || $cant <= 0) {
            $db->rollBack();
            jsonResponse(['success' => false, 'message' => 'Ítem de venta inválido.'], 400);
        }

        $stmtP = $db->prepare("SELECT * FROM productos WHERE id = ? AND activo = 1 FOR UPDATE");
        $stmtP->execute([$prodId]);
        $prod = $stmtP->fetch();
        if (!$prod) {
            $db->rollBack();
            jsonResponse(['success' => false, 'message' => "Producto ID {$prodId} no existe o está inactivo."], 404);
        }

        if (intval($prod['es_controlado']) === 1) {
            $requiereRecetaControlada = true;
            $cantidadControladaTotal += $cant;
            if ($prod['tipo_controlado'] === 'ESTUPEFACIENTE') {
                $requiereRecetaCheque = true;
            }
        }
        if (intval($prod['requiere_receta']) === 1) {
            $cantidadRecetaTotal += $cant;
        }

        // Obtener TODOS los lotes VIGENTES del producto ordenados estrictamente por FEFO
        $stmtLotes = $db->prepare("
            SELECT * FROM lotes
            WHERE producto_id = ? AND fecha_vencimiento >= CURDATE() AND (stock_vitrina + stock_bodega) > 0
            ORDER BY fecha_vencimiento ASC, id ASC
            FOR UPDATE
        ");
        $stmtLotes->execute([$prodId]);
        $lotesDisp = $stmtLotes->fetchAll();

        $totalDisponible = 0;
        foreach ($lotesDisp as $ld) {
            $totalDisponible += intval($ld['stock_vitrina']) + intval($ld['stock_bodega']);
        }
        if ($totalDisponible < $cant) {
            $db->rollBack();
            jsonResponse([
                'success' => false,
                'message' => "Stock vigente insuficiente para '{$prod['nombre']}' (disponible no vencido: {$totalDisponible} un., solicitado: {$cant} un.)."
            ], 400);
        }

        $precioLista = intval($prod['precio_venta']);
        $precioEfectivo = $precioLista;
        if (intval($prod['es_cenabast']) === 1 && !empty($prod['precio_cenabast_max']) && $precioLista > intval($prod['precio_cenabast_max'])) {
            $ahorroCenabastTotal += ($precioLista - intval($prod['precio_cenabast_max'])) * $cant;
            $precioEfectivo = intval($prod['precio_cenabast_max']);
        }

        $subtotalBruto += $precioLista * $cant;
        $subtotalPostCenabast += $precioEfectivo * $cant;

        // Asignación multi-lote FEFO (primero vitrina, luego bodega, lote por lote)
        $restante = $cant;
        foreach ($lotesDisp as $lote) {
            if ($restante <= 0) break;
            $dispLote = intval($lote['stock_vitrina']) + intval($lote['stock_bodega']);
            $tomar = min($restante, $dispLote);
            $tomarVitrina = min($tomar, intval($lote['stock_vitrina']));
            $tomarBodega = $tomar - $tomarVitrina;

            $planDespacho[] = [
                'producto' => $prod,
                'lote' => $lote,
                'cantidad' => $tomar,
                'tomar_vitrina' => $tomarVitrina,
                'tomar_bodega' => $tomarBodega,
                'precio_unitario' => $precioEfectivo
            ];
            $restante -= $tomar;
        }
    }

    // 5. Validación normativa de Recetas y Medicamentos Controlados (D.S. 404/405)
    if ($requiereRecetaControlada) {
        if (!$recetaObj) {
            $db->rollBack();
            jsonResponse([
                'success' => false,
                'message' => 'Bloqueo Sanitario ISP (D.S. 404/405): La venta contiene medicamentos controlados y exige una Receta Retenida o Cheque registrada y vigente.'
            ], 422);
        }
        if ($recetaObj['fecha_vencimiento'] < date('Y-m-d') || $recetaObj['estado'] === 'CADUCADA') {
            $db->prepare("UPDATE recetas SET estado = 'CADUCADA' WHERE id = ?")->execute([$recetaObj['id']]);
            $db->commit();
            jsonResponse(['success' => false, 'message' => "La receta {$recetaObj['folio']} se encuentra CADUCADA (venció el {$recetaObj['fecha_vencimiento']})."], 422);
        }
        if ($requiereRecetaCheque && $recetaObj['tipo_receta'] !== 'CHEQUE') {
            $db->rollBack();
            jsonResponse(['success' => false, 'message' => "El estupefaciente requiere Receta Cheque (la receta {$recetaObj['folio']} es {$recetaObj['tipo_receta']})."], 422);
        }
        if (!$requiereRecetaCheque && !in_array($recetaObj['tipo_receta'], ['RETENIDA', 'CHEQUE'], true)) {
            $db->rollBack();
            jsonResponse(['success' => false, 'message' => "El psicotrópico requiere Receta Retenida o Cheque (la receta {$recetaObj['folio']} es SIMPLE)."], 422);
        }
        if (intval($recetaObj['dosis_restante']) < $cantidadControladaTotal) {
            $db->rollBack();
            jsonResponse(['success' => false, 'message' => "Saldo insuficiente en receta {$recetaObj['folio']} (saldo disponible: {$recetaObj['dosis_restante']}, solicitado: {$cantidadControladaTotal})."], 422);
        }
        $puedeVisar = in_array('visar_controlados', $user['permisos'] ?? [], true) || $user['rol'] === 'ADMIN';
        if (!$puedeVisar && empty($recetaObj['visado_por_qf'])) {
            $db->rollBack();
            jsonResponse([
                'success' => false,
                'message' => "Bloqueo RBAC Sanitario: La receta controlada {$recetaObj['folio']} debe ser visada previamente por el Químico Farmacéutico Regente."
            ], 403);
        }
    } elseif ($recetaObj) {
        if ($recetaObj['fecha_vencimiento'] < date('Y-m-d') || $recetaObj['estado'] === 'CADUCADA') {
            $db->rollBack();
            jsonResponse(['success' => false, 'message' => "La receta {$recetaObj['folio']} está caducada."], 422);
        }
        $consumoRec = max(1, $cantidadRecetaTotal);
        if (intval($recetaObj['dosis_restante']) < $consumoRec) {
            $db->rollBack();
            jsonResponse(['success' => false, 'message' => "Saldo insuficiente en receta {$recetaObj['folio']} (saldo: {$recetaObj['dosis_restante']})."], 422);
        }
    }

    // 6. Cálculo de Descuentos Comerciales, Convenio Isapre/Fonasa y Seguro Complementario
    $descuentoComercial = intval(round($subtotalPostCenabast * ($descComercialPct / 100)));
    $baseTrasComercial = max(0, $subtotalPostCenabast - $descuentoComercial);

    $descuentoIsapre = 0;
    $convenioNombre = 'PARTICULAR';
    if ($convenioObj) {
        $convenioNombre = $convenioObj['nombre'];
        $calc = intval(round($baseTrasComercial * (floatval($convenioObj['porcentaje_descuento']) / 100)));
        if (!empty($convenioObj['tope_monto'])) {
            $calc = min($calc, intval($convenioObj['tope_monto']));
        }
        $descuentoIsapre = min($baseTrasComercial, $calc);
    }
    $baseTrasIsapre = max(0, $baseTrasComercial - $descuentoIsapre);

    $descuentoSeguro = 0;
    $seguroNombre = null;
    if ($seguroObj) {
        $seguroNombre = $seguroObj['nombre'];
        $calcSeg = intval(round($baseTrasIsapre * (floatval($seguroObj['porcentaje_descuento']) / 100)));
        if (!empty($seguroObj['tope_monto'])) {
            $calcSeg = min($calcSeg, intval($seguroObj['tope_monto']));
        }
        $descuentoSeguro = min($baseTrasIsapre, $calcSeg);
    }

    $copagoTotal = max(0, $baseTrasIsapre - $descuentoSeguro);
    $montoNeto = intval(round($copagoTotal / 1.19));
    $montoIva = $copagoTotal - $montoNeto;

    // 7. Folio correlativo DTE por tipo (39 Boleta / 33 Factura)
    $stmtFolio = $db->prepare("SELECT COALESCE(MAX(folio_dte), ?) + 1 AS next_folio FROM ventas WHERE codigo_sii = ?");
    $baseFolio = ($codigoSii === 33) ? 330000 : 390000;
    $stmtFolio->execute([$baseFolio, $codigoSii]);
    $folioDte = intval($stmtFolio->fetch()['next_folio']);

    $fechaEmisionIso = date('c');
    $tedHash = hash('sha256', "{$codigoSii}|{$folioDte}|{$rutCliente}|{$copagoTotal}|{$fechaEmisionIso}");
    $metadataDte = json_encode([
        'dte_version' => '1.0',
        'tipo_dte' => $codigoSii,
        'nombre_documento' => ($codigoSii === 33) ? 'FACTURA ELECTRONICA' : 'BOLETA ELECTRONICA',
        'folio' => $folioDte,
        'fecha_emision' => $fechaEmisionIso,
        'emisor' => [
            'rut' => '76.849.201-8',
            'razon_social' => 'FARMACIA FARMARED CHILE SpA',
            'giro' => 'VENTA AL POR MENOR DE PRODUCTOS FARMACEUTICOS E INSUMOS MEDICOS',
            'direccion' => "Alameda Lib. B. O'Higgins 1245, Santiago Centro"
        ],
        'receptor' => [
            'rut' => $rutCliente,
            'nombre' => $nombreCliente,
            'giro' => $receptorGiro ?: null,
            'direccion' => $receptorDireccion ?: null
        ],
        'totales' => [
            'neto' => $montoNeto,
            'iva_19' => $montoIva,
            'total' => $copagoTotal
        ],
        'timbre_ted_sha256' => $tedHash
    ], JSON_UNESCAPED_UNICODE);

    // 8. Insertar Venta
    $stmtV = $db->prepare("
        INSERT INTO ventas (
            folio_dte, tipo_dte, codigo_sii, subtotal_bruto, descuento_comercial_pct, descuento_comercial,
            descuento_isapre, descuento_seguro, ahorro_cenabast, monto_neto, monto_iva, copago_total,
            metodo_pago, paciente_id, rut_cliente, nombre_cliente,
            receptor_razon_social, receptor_giro, receptor_direccion,
            convenio_id, convenio_salud, seguro_id, seguro_nombre, receta_id,
            es_tercero, rut_receptor_tercero, nombre_receptor_tercero, relacion_receptor_tercero, telefono_receptor,
            usuario_id, timbre_ted_hash, metadata_dte
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $stmtV->execute([
        $folioDte, $tipoDte, $codigoSii, $subtotalBruto, $descComercialPct, $descuentoComercial,
        $descuentoIsapre, $descuentoSeguro, $ahorroCenabastTotal, $montoNeto, $montoIva, $copagoTotal,
        $metodoPago, $pacienteId, $rutCliente, $nombreCliente,
        $receptorRazon ?: null, $receptorGiro ?: null, $receptorDireccion ?: null,
        $convenioObj ? $convenioObj['id'] : null, $convenioNombre,
        $seguroObj ? $seguroObj['id'] : null, $seguroNombre,
        $recetaObj ? $recetaObj['id'] : null,
        $esTercero, $rutTercero, $nombreTercero ?: null, $relacionTercero ?: null, $telefonoTercero ?: null,
        $user['id'], $tedHash, $metadataDte
    ]);
    $ventaId = intval($db->lastInsertId());

    // 9. Insertar detalles, descontar lotes FEFO y asentar Libro Controlados ISP
    $stmtDet = $db->prepare("
        INSERT INTO venta_detalles (venta_id, producto_id, lote_id, cantidad, precio_unitario, descuento_unitario, copago_unitario, subtotal)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $ratioFinal = ($subtotalPostCenabast > 0) ? ($copagoTotal / $subtotalPostCenabast) : 1.0;

    $qfNombre = $user['nombre'];
    $qfId = $user['id'];
    if ($recetaObj && !empty($recetaObj['visado_por_qf'])) {
        $stmtQf = $db->prepare("SELECT id, nombre FROM usuarios WHERE id = ?");
        $stmtQf->execute([$recetaObj['visado_por_qf']]);
        $qfRow = $stmtQf->fetch();
        if ($qfRow) {
            $qfNombre = $qfRow['nombre'];
            $qfId = intval($qfRow['id']);
        }
    }

    $itemsBoleta = [];
    foreach ($planDespacho as $line) {
        $prod = $line['producto'];
        $lote = $line['lote'];
        $cant = $line['cantidad'];
        $pUnit = $line['precio_unitario'];
        $copUnit = intval(round($pUnit * $ratioFinal));
        $descUnit = max(0, $pUnit - $copUnit);
        $sub = $pUnit * $cant;

        $stmtDet->execute([$ventaId, $prod['id'], $lote['id'], $cant, $pUnit, $descUnit, $copUnit, $sub]);

        $db->prepare("UPDATE lotes SET stock_vitrina = stock_vitrina - ?, stock_bodega = stock_bodega - ? WHERE id = ?")
           ->execute([$line['tomar_vitrina'], $line['tomar_bodega'], $lote['id']]);

        $itemsBoleta[] = [
            'nombre' => $prod['nombre'],
            'lote' => $lote['numero_lote'],
            'vencimiento' => $lote['fecha_vencimiento'],
            'cantidad' => $cant,
            'precio_unitario' => $pUnit,
            'subtotal' => $sub
        ];

        // Libro digital oficial ISP con datos REALES de receta y QF
        if (intval($prod['es_controlado']) === 1 && $recetaObj) {
            $stmtSaldo = $db->prepare("SELECT COALESCE(SUM(stock_vitrina + stock_bodega), 0) AS saldo FROM lotes WHERE producto_id = ?");
            $stmtSaldo->execute([$prod['id']]);
            $saldoActual = intval($stmtSaldo->fetch()['saldo'] ?? 0);

            appendControlledLedger($db, [
                'producto_id' => $prod['id'],
                'lote_id' => $lote['id'],
                'receta_id' => $recetaObj['id'],
                'venta_id' => $ventaId,
                'tipo_movimiento' => 'EGRESO',
                'cantidad' => $cant,
                'saldo_resultante' => $saldoActual,
                'rut_paciente' => $recetaObj['rut_paciente'],
                'nombre_paciente' => $recetaObj['nombre_paciente'],
                'rut_medico' => $recetaObj['rut_medico'],
                'nombre_medico' => $recetaObj['nombre_medico'],
                'rnpi_medico' => $recetaObj['rnpi_medico'],
                'folio_receta' => $recetaObj['folio'],
                'firmado_por_qf' => $qfNombre,
                'qf_usuario_id' => $qfId
            ]);
        }
    }

    // 10. Descontar saldo de receta si fue utilizada
    if ($recetaObj) {
        $consumo = $requiereRecetaControlada ? $cantidadControladaTotal : max(1, $cantidadRecetaTotal);
        $nuevoSaldo = max(0, intval($recetaObj['dosis_restante']) - $consumo);
        $nuevoEstado = ($nuevoSaldo === 0) ? 'CERRADA_SIN_SALDO' : 'DISPENSADA_PARCIAL';
        $db->prepare("UPDATE recetas SET dosis_restante = ?, estado = ? WHERE id = ?")
           ->execute([$nuevoSaldo, $nuevoEstado, $recetaObj['id']]);
    }

    // 11. Actualizar turno de caja abierto si existe
    $db->prepare("UPDATE caja_turnos SET total_esperado = total_esperado + ? WHERE estado = 'ABIERTA' ORDER BY id DESC LIMIT 1")
       ->execute([$copagoTotal]);

    // 12. Auditoría en servidor
    $docLabel = ($codigoSii === 33) ? 'Factura Electrónica DTE 33' : 'Boleta Electrónica DTE 39';
    logAuditServer(
        $db,
        ($codigoSii === 33) ? 'FACTURA_ELECTRONICA' : 'VENTA_DTE',
        'POS_VENTAS',
        "{$docLabel} Folio #{$folioDte} por \${$copagoTotal} (Cliente: {$rutCliente}, Convenio: {$convenioNombre}, Pago: {$metodoPago})",
        $user
    );

    $db->commit();

    jsonResponse([
        'success' => true,
        'message' => "{$docLabel} N° {$folioDte} emitida exitosamente con rebaja FEFO.",
        'dte' => [
            'venta_id' => $ventaId,
            'folio' => $folioDte,
            'tipo_dte' => $tipoDte,
            'codigo_sii' => $codigoSii,
            'subtotal_bruto' => $subtotalBruto,
            'ahorro_cenabast' => $ahorroCenabastTotal,
            'descuento_comercial' => $descuentoComercial,
            'descuento_isapre' => $descuentoIsapre,
            'descuento_seguro' => $descuentoSeguro,
            'monto_neto' => $montoNeto,
            'monto_iva' => $montoIva,
            'copago_total' => $copagoTotal,
            'metodo_pago' => $metodoPago,
            'convenio_salud' => $convenioNombre,
            'seguro_nombre' => $seguroNombre,
            'timbre_ted' => $tedHash,
            'cliente' => $nombreCliente,
            'rut' => $rutCliente,
            'receptor_giro' => $receptorGiro ?: null,
            'receptor_direccion' => $receptorDireccion ?: null,
            'cajero' => $user['nombre'],
            'fecha' => date('d/m/Y H:i:s'),
            'es_tercero' => $esTercero,
            'rut_receptor_tercero' => $rutTercero,
            'nombre_receptor_tercero' => $nombreTercero ?: null,
            'relacion_receptor_tercero' => $relacionTercero ?: null,
            'telefono_receptor' => $telefonoTercero ?: null,
            'items' => $itemsBoleta
        ]
    ]);
} catch (Exception $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    jsonResponse(['success' => false, 'message' => 'Error al procesar la venta: ' . $e->getMessage()], 500);
}
