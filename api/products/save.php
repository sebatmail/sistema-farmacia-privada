<?php
/**
 * API ENDPOINT: CREAR O ACTUALIZAR MEDICAMENTO / INSUMO (RFP-03 + LEY CENABAST N° 21.198)
 */
require_once __DIR__ . '/../config/security.php';
$user = requirePermission('productos', 'CATALOGO_PRODUCTOS');

$data = getJsonInput();
$id = intval($data['id'] ?? 0);
$nombre = trim($data['nombre'] ?? '');
$tipoProducto = strtoupper(trim($data['tipo_producto'] ?? 'MEDICAMENTO'));
if (!in_array($tipoProducto, ['MEDICAMENTO', 'INSUMO', 'OTRO'], true)) {
    $tipoProducto = 'MEDICAMENTO';
}
$principio = trim($data['principio_activo'] ?? $data['principio'] ?? ($tipoProducto === 'INSUMO' ? 'Insumo Clínico' : ''));
$lab = trim($data['laboratorio'] ?? $data['lab'] ?? 'Laboratorio Chile');
$codigoIsp = trim($data['codigo_isp'] ?? '');
$codigoBarra = trim($data['codigo_barra'] ?? '');
$precioCosto = max(0, intval($data['precio_costo'] ?? 0));
$precio = intval($data['precio_venta'] ?? $data['precio'] ?? 0);
$esCenabast = !empty($data['es_cenabast']) ? 1 : 0;
$cenabastMax = ($esCenabast && !empty($data['precio_cenabast_max'])) ? intval($data['precio_cenabast_max']) : null;
$condicion = strtoupper(trim($data['condicion'] ?? 'VENTA_DIRECTA'));
$tipoControladoReq = strtoupper(trim($data['tipo_controlado'] ?? ''));
$categoriaId = intval($data['categoria_id'] ?? ($tipoProducto === 'INSUMO' ? 8 : 1));
$stockMinimo = max(1, intval($data['stock_minimo'] ?? 10));

// Derivar campos regulatorios
$esControlado = 0;
$tipoControlado = 'NINGUNO';
$requiereReceta = 0;

if ($condicion === 'RECETA_CHEQUE' || $tipoControladoReq === 'ESTUPEFACIENTE') {
    $esControlado = 1;
    $tipoControlado = 'ESTUPEFACIENTE';
    $requiereReceta = 1;
    if ($categoriaId === 1) $categoriaId = 5;
} elseif ($condicion === 'RECETA_RETENIDA' || $tipoControladoReq === 'PSICOTROPICO') {
    $esControlado = 1;
    $tipoControlado = 'PSICOTROPICO';
    $requiereReceta = 1;
    if ($categoriaId === 1) $categoriaId = 4;
} elseif ($condicion === 'RECETA_SIMPLE') {
    $requiereReceta = 1;
}

if (empty($nombre) || empty($codigoIsp) || empty($codigoBarra) || $precio <= 0) {
    jsonResponse(['success' => false, 'error' => 'Nombre, Código ISP/SKU, Código de Barras y Precio de venta (> 0) son obligatorios.'], 400);
}

// Bloqueo algorítmico Ley CENABAST N° 21.198
if ($esCenabast && $cenabastMax !== null && $precio > $cenabastMax) {
    jsonResponse([
        'success' => false,
        'error' => "Bloqueo Ley CENABAST N° 21.198: El precio de venta (\${$precio}) excede el tope legal máximo (\${$cenabastMax})."
    ], 422);
}

try {
    $db = getDB();
    if ($id > 0) {
        $stmt = $db->prepare("
            UPDATE productos SET
                nombre = ?, tipo_producto = ?, principio_activo = ?, laboratorio = ?, categoria_id = ?,
                codigo_isp = ?, codigo_barra = ?, precio_costo = ?, precio_venta = ?,
                es_cenabast = ?, precio_cenabast_max = ?, es_controlado = ?, tipo_controlado = ?,
                requiere_receta = ?, stock_minimo = ?
            WHERE id = ?
        ");
        $stmt->execute([
            $nombre, $tipoProducto, $principio, $lab, $categoriaId,
            $codigoIsp, $codigoBarra, $precioCosto, $precio,
            $esCenabast, $cenabastMax, $esControlado, $tipoControlado,
            $requiereReceta, $stockMinimo, $id
        ]);

        logAuditServer($db, 'MODIFICACION_PRODUCTO', 'CATALOGO_PRODUCTOS', "Actualización {$tipoProducto} '{$nombre}' (ISP: {$codigoIsp}, Precio: \${$precio})", $user);
        jsonResponse(['success' => true, 'id' => $id, 'message' => "Producto '{$nombre}' actualizado exitosamente."]);
    } else {
        $stmt = $db->prepare("
            INSERT INTO productos (
                codigo_isp, codigo_barra, nombre, tipo_producto, principio_activo, laboratorio,
                categoria_id, precio_costo, precio_venta, precio_cenabast_max, es_cenabast,
                es_controlado, tipo_controlado, requiere_receta, stock_minimo
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $codigoIsp, $codigoBarra, $nombre, $tipoProducto, $principio, $lab,
            $categoriaId, $precioCosto, $precio, $cenabastMax, $esCenabast,
            $esControlado, $tipoControlado, $requiereReceta, $stockMinimo
        ]);
        $newId = intval($db->lastInsertId());

        // Lote inicial opcional
        $stockVitrina = max(0, intval($data['stock_vitrina'] ?? 0));
        $stockBodega = max(0, intval($data['stock_bodega'] ?? 0));
        if ($stockVitrina > 0 || $stockBodega > 0) {
            $loteNum = trim($data['numero_lote'] ?? ('LT-' . strtoupper(substr(preg_replace('/[^A-Za-z0-9]/', '', $codigoIsp), 0, 6)) . '-' . date('Y')));
            $vence = $data['fecha_vencimiento'] ?? date('Y-m-d', strtotime('+1 year'));
            $db->prepare("INSERT INTO lotes (producto_id, numero_lote, fecha_vencimiento, stock_vitrina, stock_bodega, precio_compra) VALUES (?, ?, ?, ?, ?, ?)")
               ->execute([$newId, $loteNum, $vence, $stockVitrina, $stockBodega, $precioCosto]);
        }

        logAuditServer($db, 'CREACION_PRODUCTO', 'CATALOGO_PRODUCTOS', "Alta de {$tipoProducto} '{$nombre}' (ISP: {$codigoIsp}, Precio: \${$precio})", $user);
        jsonResponse(['success' => true, 'id' => $newId, 'message' => "Producto '{$nombre}' registrado exitosamente."]);
    }
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        jsonResponse(['success' => false, 'error' => 'Ya existe un producto con ese Código ISP o Código de Barras.'], 409);
    }
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
} catch (Exception $e) {
    jsonResponse(['success' => false, 'error' => $e->getMessage()], 500);
}
