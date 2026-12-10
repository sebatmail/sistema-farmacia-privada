<?php
/**
 * AUTO-MIGRACIÓN IDEMPOTENTE DE BASE DE DATOS (ZERO-TOUCH PARA CPANEL / PRODUCCIÓN)
 * Si el código se despliega vía GitHub en un servidor que aún tiene el esquema antiguo,
 * la primera solicitud PHP actualiza tablas, columnas, roles y seeds automáticamente
 * SIN borrar ni perder ningún dato existente.
 */

const FARMARED_SCHEMA_VERSION = '2026_12_rfp_rbac_v5';

function columnExists(PDO $db, string $table, string $column): bool {
    $stmt = $db->prepare("
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
    ");
    $stmt->execute([$table, $column]);
    return intval($stmt->fetchColumn()) > 0;
}

function addColumnIfMissing(PDO $db, string $table, string $column, string $definition): void {
    if (!columnExists($db, $table, $column)) {
        $db->exec("ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}");
    }
}

function ensureSchemaMigrated(PDO $db): void {
    static $checkedInProcess = false;
    if ($checkedInProcess) {
        return;
    }
    $checkedInProcess = true;

    // Fast-path: verificar si esta versión de esquema ya fue aplicada (<1 ms)
    try {
        $stmt = $db->prepare("SELECT 1 FROM `schema_migrations` WHERE `version` = ? LIMIT 1");
        $stmt->execute([FARMARED_SCHEMA_VERSION]);
        if ($stmt->fetchColumn()) {
            return;
        }
    } catch (Exception $e) {
        // Tabla schema_migrations aún no existe: continuar con migración
    }

    try {
        // 1. Tabla de control de versiones de esquema
        $db->exec("
            CREATE TABLE IF NOT EXISTS `schema_migrations` (
                `version` VARCHAR(60) PRIMARY KEY,
                `applied_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        // 2. Nuevas tablas requeridas por RFP-01..RFP-12
        $db->exec("
            CREATE TABLE IF NOT EXISTS `roles` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `codigo` VARCHAR(40) NOT NULL UNIQUE,
                `nombre` VARCHAR(80) NOT NULL,
                `descripcion` VARCHAR(255) DEFAULT NULL,
                `permisos_json` TEXT NOT NULL,
                `es_sistema` TINYINT(1) NOT NULL DEFAULT 0,
                `activo` TINYINT(1) NOT NULL DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $db->exec("
            CREATE TABLE IF NOT EXISTS `convenios` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `codigo` VARCHAR(30) NOT NULL UNIQUE,
                `nombre` VARCHAR(100) NOT NULL,
                `tipo` ENUM('ISAPRE', 'SEGURO_COMPLEMENTARIO', 'FONASA', 'CONVENIO_COMERCIAL') NOT NULL DEFAULT 'ISAPRE',
                `porcentaje_descuento` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
                `tope_monto` INT UNSIGNED DEFAULT NULL,
                `cobertura_detalle` VARCHAR(255) DEFAULT NULL,
                `requiere_validacion_rut` TINYINT(1) NOT NULL DEFAULT 1,
                `activo` TINYINT(1) NOT NULL DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $db->exec("
            CREATE TABLE IF NOT EXISTS `pacientes` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `rut` VARCHAR(12) NOT NULL UNIQUE,
                `nombre` VARCHAR(120) NOT NULL,
                `email` VARCHAR(100) DEFAULT NULL,
                `telefono` VARCHAR(20) DEFAULT NULL,
                `direccion` VARCHAR(180) DEFAULT NULL,
                `convenio_id` INT UNSIGNED DEFAULT NULL,
                `seguro_id` INT UNSIGNED DEFAULT NULL,
                `datos_sensibles_enc` TEXT DEFAULT NULL,
                `activo` TINYINT(1) NOT NULL DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $db->exec("
            CREATE TABLE IF NOT EXISTS `proveedores` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `rut` VARCHAR(12) NOT NULL UNIQUE,
                `razon_social` VARCHAR(120) NOT NULL,
                `giro` VARCHAR(150) DEFAULT 'Distribución Farmacéutica e Insumos Médicos',
                `contacto_nombre` VARCHAR(100) DEFAULT NULL,
                `email` VARCHAR(100) DEFAULT NULL,
                `telefono` VARCHAR(20) DEFAULT NULL,
                `direccion` VARCHAR(180) DEFAULT NULL,
                `activo` TINYINT(1) NOT NULL DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $db->exec("
            CREATE TABLE IF NOT EXISTS `ordenes_compra` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `folio_oc` VARCHAR(30) NOT NULL UNIQUE,
                `proveedor_id` INT UNSIGNED NOT NULL,
                `usuario_id` INT UNSIGNED NOT NULL,
                `estado` ENUM('BORRADOR', 'EMITIDA', 'RECIBIDA', 'CANCELADA') NOT NULL DEFAULT 'EMITIDA',
                `fecha_emision` DATE NOT NULL,
                `fecha_esperada` DATE DEFAULT NULL,
                `fecha_recepcion` DATETIME DEFAULT NULL,
                `subtotal_neto` INT UNSIGNED NOT NULL DEFAULT 0,
                `iva` INT UNSIGNED NOT NULL DEFAULT 0,
                `total` INT UNSIGNED NOT NULL DEFAULT 0,
                `observaciones` VARCHAR(255) DEFAULT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $db->exec("
            CREATE TABLE IF NOT EXISTS `orden_compra_detalles` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `orden_compra_id` INT UNSIGNED NOT NULL,
                `producto_id` INT UNSIGNED NOT NULL,
                `cantidad_solicitada` INT UNSIGNED NOT NULL,
                `cantidad_recibida` INT UNSIGNED NOT NULL DEFAULT 0,
                `precio_unitario` INT UNSIGNED NOT NULL,
                `numero_lote_recibido` VARCHAR(30) DEFAULT NULL,
                `fecha_vencimiento_recibida` DATE DEFAULT NULL,
                `subtotal` INT UNSIGNED NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        // 3. Semillar y actualizar permisos RBAC granulares de los 5 roles de sistema
        $systemRoles = [
            [1, 'ADMIN', 'Administrador General', 'Administración integral del sistema, usuarios, roles, compras, categorías, caja, reportes y auditoría.', '["pos","facturacion","caja","inventario","lotes","ordenes_compra","productos","categorias","recetas","pacientes","controlados","visar_controlados","convenios","dashboard","reportes","usuarios","roles","auditoria","turnos","admin_panel"]'],
            [2, 'QUIMICO_FARMACEUTICO', 'Químico Farmacéutico', 'Dirección técnica sanitaria (D.S. 466/404/405), visación Q.F., libro ISP, inventario, categorías, compras, caja y auditoría (sin gestión de usuarios/roles).', '["pos","facturacion","caja","inventario","lotes","ordenes_compra","productos","categorias","recetas","pacientes","controlados","visar_controlados","convenios","dashboard","reportes","auditoria","turnos","admin_panel"]'],
            [3, 'TECNICO_FARMACIA', 'Técnico en Farmacia', 'Dispensación clínica en mostrador, registro y control de recetas simples, pacientes, inventario dual y traslados FEFO (sin controlados ISP ni admin).', '["pos","facturacion","inventario","lotes","recetas","pacientes","turnos"]'],
            [4, 'VENDEDOR', 'Vendedor / Cajero POS', 'Atención comercial POS, boletas y facturas SII, convenios, apertura/cierre ciego de caja diaria y consulta de pacientes (sin registro clínico de recetas ni ISP).', '["pos","facturacion","caja","pacientes","turnos"]'],
            [5, 'BODEGUERO', 'Operador de Bodega', 'Recepción de órdenes de compra, gestión de lotes FEFO y reposición de bodega a vitrina (sin acceso a POS, caja, recetas, ISP ni datos financieros).', '["inventario","lotes","ordenes_compra","turnos","admin_panel"]']
        ];
        $stmtInsRole = $db->prepare("INSERT IGNORE INTO `roles` (`id`, `codigo`, `nombre`, `descripcion`, `permisos_json`, `es_sistema`, `activo`) VALUES (?, ?, ?, ?, ?, 1, 1)");
        $stmtUpdRole = $db->prepare("UPDATE `roles` SET `nombre` = ?, `descripcion` = ?, `permisos_json` = ? WHERE `codigo` = ? AND `es_sistema` = 1");
        foreach ($systemRoles as $sr) {
            $stmtInsRole->execute([$sr[0], $sr[1], $sr[2], $sr[3], $sr[4]]);
            $stmtUpdRole->execute([$sr[2], $sr[3], $sr[4], $sr[1]]);
        }

        // 4. Actualizar columnas de tablas preexistentes sin perder datos
        addColumnIfMissing($db, 'usuarios', 'telefono', 'VARCHAR(20) DEFAULT NULL');
        addColumnIfMissing($db, 'usuarios', 'rol_id', 'INT UNSIGNED NOT NULL DEFAULT 4');
        addColumnIfMissing($db, 'usuarios', 'ultimo_acceso', 'DATETIME DEFAULT NULL');
        try {
            $db->exec("ALTER TABLE `usuarios` MODIFY COLUMN `rol` VARCHAR(40) NOT NULL DEFAULT 'VENDEDOR'");
        } catch (Exception $e) {}

        // Enlazar rol_id de usuarios existentes según su columna rol
        $db->exec("
            UPDATE `usuarios` u
            JOIN `roles` r ON r.codigo = u.rol
            SET u.rol_id = r.id
        ");

        // Asegurar cuentas demo estándar (sin sobrescribir las existentes)
        $hashDemo = '$2y$10$xn27GK9O/tdct590DlmA9OtSMKcGVvELCYIKUkcS/qxByoETcPMp6'; // inacap2026
        $demoUsers = [
            ['11.111.111-1', 'Administrador General', '+56 9 8100 1001', 'admin@farmacia.cl', 1, 'ADMIN'],
            ['18.765.432-7', 'Sebastián Torres (Q.F.)', '+56 9 8100 1002', 'qf@farmacia.cl', 2, 'QUIMICO_FARMACEUTICO'],
            ['19.876.543-0', 'Vicente Flores', '+56 9 8100 1003', 'vendedor@farmacia.cl', 4, 'VENDEDOR'],
            ['16.543.210-K', 'Camila Rojas Soto', '+56 9 8100 1004', 'tecnico@farmacia.cl', 3, 'TECNICO_FARMACIA'],
            ['14.444.444-2', 'Operador de Bodega', '+56 9 8100 1005', 'bodega@farmacia.cl', 5, 'BODEGUERO']
        ];
        $stmtChkUser = $db->prepare("SELECT id FROM usuarios WHERE LOWER(email) = ? LIMIT 1");
        $stmtChkRut = $db->prepare("SELECT id FROM usuarios WHERE rut = ? LIMIT 1");
        $stmtInsUser = $db->prepare("INSERT INTO usuarios (rut, nombre, telefono, email, password, rol_id, rol, activo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)");
        foreach ($demoUsers as $du) {
            $stmtChkUser->execute([$du[3]]);
            if ($stmtChkUser->fetch()) continue;
            $rutToUse = $du[0];
            $stmtChkRut->execute([$rutToUse]);
            if ($stmtChkRut->fetch()) {
                // Evitar colisión de RUT si la cuenta vieja tenía un correo distinto
                $rutToUse = substr($du[0], 0, 2) . '.' . rand(100, 999) . '.' . rand(100, 999) . '-0';
            }
            try {
                $stmtInsUser->execute([$rutToUse, $du[1], $du[2], $du[3], $hashDemo, $du[4], $du[5]]);
            } catch (Exception $e) {}
        }

        // Categorias & Productos
        addColumnIfMissing($db, 'categorias', 'tipo', "ENUM('MEDICAMENTO','INSUMO','OTRO') NOT NULL DEFAULT 'MEDICAMENTO'");
        addColumnIfMissing($db, 'productos', 'tipo_producto', "ENUM('MEDICAMENTO','INSUMO','OTRO') NOT NULL DEFAULT 'MEDICAMENTO'");
        addColumnIfMissing($db, 'productos', 'precio_costo', 'INT UNSIGNED NOT NULL DEFAULT 0');
        addColumnIfMissing($db, 'productos', 'activo', 'TINYINT(1) NOT NULL DEFAULT 1');
        $db->exec("UPDATE `productos` SET `precio_costo` = ROUND(`precio_venta` * 0.55) WHERE `precio_costo` = 0");

        $db->exec("INSERT IGNORE INTO `categorias` (`nombre`, `tipo`, `descripcion`) VALUES
            ('Insumos Médicos y Curación', 'INSUMO', 'Jeringas, gasas, termómetros, guantes y material clínico'),
            ('Endocrinología y Diabetes', 'MEDICAMENTO', 'Control glicémico, hipoglicemiantes orales e insulina'),
            ('Antihistamínicos y Alergias', 'MEDICAMENTO', 'Tratamiento de alergias respiratorias y dermatológicas OTC')
        ");
        $catInsumoId = intval($db->query("SELECT id FROM categorias WHERE tipo = 'INSUMO' LIMIT 1")->fetchColumn() ?: 1);
        $catEndoId = intval($db->query("SELECT id FROM categorias WHERE nombre LIKE 'Endocrinolog%' LIMIT 1")->fetchColumn() ?: 1);
        $catAlergiaId = intval($db->query("SELECT id FROM categorias WHERE nombre LIKE 'Antihistam%' LIMIT 1")->fetchColumn() ?: 1);

        $stmtInsProd = $db->prepare("
            INSERT IGNORE INTO `productos` (`codigo_isp`, `codigo_barra`, `nombre`, `tipo_producto`, `principio_activo`, `laboratorio`, `categoria_id`, `precio_costo`, `precio_venta`, `precio_cenabast_max`, `es_cenabast`, `es_controlado`, `tipo_controlado`, `requiere_receta`, `stock_minimo`, `activo`)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'NINGUNO', ?, ?, 1)
        ");
        $stmtInsProd->execute(['INS-00101', '780000002001', 'Termómetro Digital Infrarrojo Clínico', 'INSUMO', 'Dispositivo Médico', 'Omron Healthcare', $catInsumoId, 9500, 16990, null, 0, 0, 8]);
        $stmtInsProd->execute(['INS-00102', '780000002002', 'Pack Gasas Estériles 10x10cm (50 un.)', 'INSUMO', 'Algodón Quirúrgico', '3M Medical', $catInsumoId, 3200, 6490, null, 0, 0, 25]);
        $stmtInsProd->execute(['INS-00103', '780000002003', 'Alcohol Gel Clínico 70° 500mL', 'INSUMO', 'Etanol 70%', 'Reutter', $catInsumoId, 1800, 3990, null, 0, 0, 20]);
        $stmtInsProd->execute(['INS-00104', '780000002004', 'Guantes de Nitrilo M Libre Látex (Caja 100 un.)', 'INSUMO', 'Nitrilo Clínico', 'Medline', $catInsumoId, 4500, 8990, null, 0, 0, 10]);
        $stmtInsProd->execute(['F-19410', '780000001009', 'Metformina 850mg (30 Comp.)', 'MEDICAMENTO', 'Metformina Clorhidrato', 'Merck', $catEndoId, 2100, 4490, 4490, 1, 1, 15]);
        $stmtInsProd->execute(['F-13055', '780000001010', 'Loratadina 10mg (30 Comp.)', 'MEDICAMENTO', 'Loratadina', 'Mintlab', $catAlergiaId, 1600, 3490, null, 0, 0, 18]);

        // Garantizar que todo producto activo quede debidamente catalogado
        $db->prepare("UPDATE `productos` SET `categoria_id` = ? WHERE `categoria_id` IS NULL AND `tipo_producto` = 'INSUMO'")->execute([$catInsumoId]);
        $db->prepare("UPDATE `productos` SET `categoria_id` = 1 WHERE `categoria_id` IS NULL")->execute();

        // Lotes
        addColumnIfMissing($db, 'lotes', 'precio_compra', 'INT UNSIGNED NOT NULL DEFAULT 0');
        addColumnIfMissing($db, 'lotes', 'orden_compra_id', 'INT UNSIGNED DEFAULT NULL');

        // Asegurar lotes para productos e insumos recién agregados
        $insProds = $db->query("SELECT id, codigo_isp, precio_costo FROM productos WHERE codigo_isp IN ('INS-00101','INS-00102','INS-00103','INS-00104','F-19410','F-13055')")->fetchAll();
        foreach ($insProds as $ip) {
            $cntL = intval($db->query("SELECT COUNT(*) FROM lotes WHERE producto_id = " . intval($ip['id']))->fetchColumn());
            if ($cntL === 0) {
                $db->prepare("INSERT IGNORE INTO lotes (producto_id, numero_lote, fecha_vencimiento, stock_vitrina, stock_bodega, precio_compra) VALUES (?, ?, DATE_ADD(CURDATE(), INTERVAL 360 DAY), 18, 40, ?)")
                   ->execute([$ip['id'], 'LT-' . $ip['codigo_isp'], $ip['precio_costo']]);
            }
        }

        // Recetas
        addColumnIfMissing($db, 'recetas', 'formato', "ENUM('FISICA','DIGITAL') NOT NULL DEFAULT 'FISICA'");
        addColumnIfMissing($db, 'recetas', 'archivo_adjunto', 'VARCHAR(255) DEFAULT NULL');
        addColumnIfMissing($db, 'recetas', 'paciente_id', 'INT UNSIGNED DEFAULT NULL');
        addColumnIfMissing($db, 'recetas', 'producto_id', 'INT UNSIGNED DEFAULT NULL');
        addColumnIfMissing($db, 'recetas', 'fecha_vencimiento', 'DATE DEFAULT NULL');
        addColumnIfMissing($db, 'recetas', 'indicaciones_enc', 'TEXT DEFAULT NULL');
        addColumnIfMissing($db, 'recetas', 'registrado_por', 'INT UNSIGNED DEFAULT NULL');
        addColumnIfMissing($db, 'recetas', 'visado_por_qf', 'INT UNSIGNED DEFAULT NULL');
        $db->exec("UPDATE `recetas` SET `fecha_vencimiento` = DATE_ADD(`fecha_emision`, INTERVAL `vigencia_dias` DAY) WHERE `fecha_vencimiento` IS NULL");

        // Ventas & Venta Detalles
        addColumnIfMissing($db, 'ventas', 'codigo_sii', 'TINYINT UNSIGNED NOT NULL DEFAULT 39');
        addColumnIfMissing($db, 'ventas', 'descuento_comercial_pct', 'DECIMAL(5,2) NOT NULL DEFAULT 0.00');
        addColumnIfMissing($db, 'ventas', 'descuento_comercial', 'INT UNSIGNED NOT NULL DEFAULT 0');
        addColumnIfMissing($db, 'ventas', 'descuento_seguro', 'INT UNSIGNED NOT NULL DEFAULT 0');
        addColumnIfMissing($db, 'ventas', 'monto_neto', 'INT UNSIGNED NOT NULL DEFAULT 0');
        addColumnIfMissing($db, 'ventas', 'monto_iva', 'INT UNSIGNED NOT NULL DEFAULT 0');
        addColumnIfMissing($db, 'ventas', 'paciente_id', 'INT UNSIGNED DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'receptor_razon_social', 'VARCHAR(150) DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'receptor_giro', 'VARCHAR(150) DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'receptor_direccion', 'VARCHAR(180) DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'convenio_id', 'INT UNSIGNED DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'seguro_id', 'INT UNSIGNED DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'seguro_nombre', 'VARCHAR(80) DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'receta_id', 'INT UNSIGNED DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'metadata_dte', 'TEXT DEFAULT NULL');
        addColumnIfMissing($db, 'ventas', 'relacion_receptor_tercero', 'VARCHAR(50) DEFAULT NULL');
        try {
            $db->exec("ALTER TABLE `ventas` MODIFY COLUMN `tipo_dte` VARCHAR(30) NOT NULL DEFAULT 'BOLETA_ELECTRONICA'");
            $db->exec("ALTER TABLE `ventas` MODIFY COLUMN `metodo_pago` ENUM('EFECTIVO','TARJETA_DEBITO','TARJETA_CREDITO','TRANSFERENCIA','IMED') NOT NULL DEFAULT 'EFECTIVO'");
        } catch (Exception $e) {}
        $db->exec("UPDATE `ventas` SET `monto_neto` = ROUND(`copago_total` / 1.19), `monto_iva` = `copago_total` - ROUND(`copago_total` / 1.19) WHERE `monto_neto` = 0 AND `copago_total` > 0");

        addColumnIfMissing($db, 'venta_detalles', 'descuento_unitario', 'INT UNSIGNED NOT NULL DEFAULT 0');

        // Libro Controlados ISP
        addColumnIfMissing($db, 'libro_controlados_isp', 'orden_compra_id', 'INT UNSIGNED DEFAULT NULL');
        addColumnIfMissing($db, 'libro_controlados_isp', 'qf_usuario_id', 'INT UNSIGNED DEFAULT NULL');

        // Auditoría: permitir usuario_id NULL para intentos fallidos de login
        try {
            $db->exec("ALTER TABLE `auditoria_usuarios` MODIFY COLUMN `usuario_id` INT UNSIGNED DEFAULT NULL");
        } catch (Exception $e) {}

        // 5. Semillar Convenios, Pacientes, Proveedores y 1 OC de ejemplo si están vacíos
        $db->exec("
            INSERT IGNORE INTO `convenios` (`codigo`, `nombre`, `tipo`, `porcentaje_descuento`, `tope_monto`, `cobertura_detalle`, `requiere_validacion_rut`, `activo`) VALUES
            ('ISAPRE-BAN', 'Isapre Banmédica', 'ISAPRE', 40.00, 35000, 'Bonificación 40% en medicamentos ambulatorios con receta.', 1, 1),
            ('ISAPRE-CON', 'Isapre Consalud', 'ISAPRE', 35.00, 30000, 'Bonificación 35% en canasta farmacéutica preferente.', 1, 1),
            ('ISAPRE-COL', 'Isapre Colmena', 'ISAPRE', 30.00, 28000, 'Cobertura 30% en fármacos crónicos y antibióticos.', 1, 1),
            ('FONASA-BC', 'Fonasa Tramo B/C/D', 'FONASA', 20.00, 15000, 'Descuento preferente 20% en convenios medicamentos.', 1, 1),
            ('SEG-BICE', 'Seguro Complementario Bice Vida', 'SEGURO_COMPLEMENTARIO', 25.00, 25000, 'Cobertura adicional 25% sobre copago tras Isapre/Fonasa.', 1, 1),
            ('SEG-MET', 'Seguro Complementario MetLife', 'SEGURO_COMPLEMENTARIO', 30.00, 30000, 'Reembolso directo 30% sobre saldo farmacéutico.', 1, 1),
            ('COM-AM', 'Convenio Adulto Mayor (60+)', 'CONVENIO_COMERCIAL', 15.00, 20000, 'Descuento comercial permanente 15%.', 0, 1)
        ");

        $cBan = intval($db->query("SELECT id FROM convenios WHERE codigo = 'ISAPRE-BAN' LIMIT 1")->fetchColumn() ?: 1);
        $cCon = intval($db->query("SELECT id FROM convenios WHERE codigo = 'ISAPRE-CON' LIMIT 1")->fetchColumn() ?: 2);
        $cBice = intval($db->query("SELECT id FROM convenios WHERE codigo = 'SEG-BICE' LIMIT 1")->fetchColumn() ?: 5);

        $db->exec("
            INSERT IGNORE INTO `pacientes` (`rut`, `nombre`, `email`, `telefono`, `direccion`, `convenio_id`, `seguro_id`, `activo`) VALUES
            ('12.345.678-5', 'Juan Alberto Pérez Soto', 'jperez@correo.cl', '+56 9 9123 4567', 'Av. Providencia 1420, Providencia', {$cBan}, {$cBice}, 1),
            ('14.221.980-8', 'María Francisca Soto Cruz', 'msoto@correo.cl', '+56 9 9234 5678', 'Calle Huérfanos 840, Santiago', {$cCon}, NULL, 1),
            ('11.543.891-3', 'Lucía Méndez Rojas', 'lmendez@correo.cl', '+56 9 9345 6789', 'Av. Irarrázaval 2510, Ñuñoa', NULL, NULL, 1)
        ");

        $db->exec("
            INSERT IGNORE INTO `proveedores` (`rut`, `razon_social`, `giro`, `contacto_nombre`, `email`, `telefono`, `direccion`, `activo`) VALUES
            ('76.123.456-0', 'Laboratorio Chile S.A.', 'Fabricación y Distribución Farmacéutica', 'Roberto Silva', 'pedidos@labchile.cl', '+56 2 2365 5000', 'Av. Maratón 1315, Ñuñoa', 1),
            ('96.543.210-8', 'Droguería Andrómaco & Roche Distribución', 'Comercio Mayorista de Fármacos', 'Marcela Díaz', 'ventas@drogueria-andromaco.cl', '+56 2 2594 8000', 'Av. Quilín 5273, Peñalolén', 1),
            ('77.892.341-6', 'Insumos Médicos del Sur SpA', 'Comercialización de Insumos Clínicos', 'Felipe Araya', 'contacto@insumosdelsur.cl', '+56 2 2710 3400', 'Panamericana Norte 3200, Conchalí', 1)
        ");

        // Recetas activas vigentes de demostración (si no existen)
        $qfId = intval($db->query("SELECT id FROM usuarios WHERE rol = 'QUIMICO_FARMACEUTICO' LIMIT 1")->fetchColumn() ?: 2);
        $db->exec("
            INSERT IGNORE INTO `recetas` (`folio`, `formato`, `rut_paciente`, `nombre_paciente`, `rut_medico`, `nombre_medico`, `rnpi_medico`, `producto_id`, `fecha_emision`, `vigencia_dias`, `fecha_vencimiento`, `dosis_autorizada`, `dosis_restante`, `tipo_receta`, `estado`, `visado_por_qf`) VALUES
            ('REC-ACT-2026', 'DIGITAL', '12.345.678-5', 'Juan Alberto Pérez Soto', '8.765.432-K', 'Dr. Alejandro Morales Soto', '44912', 3, CURDATE(), 30, DATE_ADD(CURDATE(), INTERVAL 30 DAY), 3, 3, 'SIMPLE', 'ACTIVA', NULL),
            ('RET-ACT-2026', 'FISICA', '12.345.678-5', 'Juan Alberto Pérez Soto', '8.765.432-K', 'Dr. Alejandro Morales Soto', '44912', 4, CURDATE(), 30, DATE_ADD(CURDATE(), INTERVAL 30 DAY), 2, 2, 'RETENIDA', 'ACTIVA', {$qfId})
        ");

        // Asegurar Órdenes de Compra de demostración si la tabla está vacía
        $ocCount = intval($db->query("SELECT COUNT(*) FROM ordenes_compra")->fetchColumn());
        if ($ocCount === 0) {
            $admId = intval($db->query("SELECT id FROM usuarios WHERE rol = 'ADMIN' LIMIT 1")->fetchColumn() ?: 1);
            $provId1 = intval($db->query("SELECT id FROM proveedores ORDER BY id ASC LIMIT 1")->fetchColumn() ?: 1);
            $prodId1 = intval($db->query("SELECT id FROM productos ORDER BY id ASC LIMIT 1")->fetchColumn() ?: 1);
            $db->prepare("
                INSERT IGNORE INTO `ordenes_compra` (`folio_oc`, `proveedor_id`, `usuario_id`, `estado`, `fecha_emision`, `fecha_esperada`, `fecha_recepcion`, `subtotal_neto`, `iva`, `total`, `observaciones`)
                VALUES ('OC-2026-0001', ?, ?, 'RECIBIDA', DATE_SUB(CURDATE(), INTERVAL 3 DAY), CURDATE(), NOW(), 150000, 28500, 178500, 'Reposición semanal medicamentos de alta rotación'),
                       ('OC-2026-0002', ?, ?, 'EMITIDA', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 4 DAY), NULL, 95000, 18050, 113050, 'Pedido programado por alerta de stock mínimo')
            ")->execute([$provId1, $admId, $provId1, $admId]);

            $oc1 = intval($db->query("SELECT id FROM ordenes_compra WHERE folio_oc = 'OC-2026-0001' LIMIT 1")->fetchColumn());
            $oc2 = intval($db->query("SELECT id FROM ordenes_compra WHERE folio_oc = 'OC-2026-0002' LIMIT 1")->fetchColumn());
            if ($oc1) {
                $db->prepare("INSERT IGNORE INTO `orden_compra_detalles` (`orden_compra_id`, `producto_id`, `cantidad_solicitada`, `cantidad_recibida`, `precio_unitario`, `numero_lote_recibido`, `fecha_vencimiento_recibida`, `subtotal`) VALUES (?, ?, 100, 100, 1500, 'LT-OC-2026-01', DATE_ADD(CURDATE(), INTERVAL 360 DAY), 150000)")->execute([$oc1, $prodId1]);
            }
            if ($oc2) {
                $db->prepare("INSERT IGNORE INTO `orden_compra_detalles` (`orden_compra_id`, `producto_id`, `cantidad_solicitada`, `cantidad_recibida`, `precio_unitario`, `subtotal`) VALUES (?, ?, 50, 0, 1900, 95000)")->execute([$oc2, $prodId1]);
            }
        }

        // Asegurar al menos una caja diaria abierta para operaciones POS
        $cajaAbierta = intval($db->query("SELECT COUNT(*) FROM caja_turnos WHERE estado = 'ABIERTA'")->fetchColumn());
        if ($cajaAbierta === 0) {
            $vendId = intval($db->query("SELECT id FROM usuarios WHERE rol = 'VENDEDOR' LIMIT 1")->fetchColumn() ?: 1);
            $db->prepare("INSERT INTO caja_turnos (usuario_id, fondo_inicial, total_esperado, estado, fecha_apertura) VALUES (?, 50000, 50000, 'ABIERTA', NOW())")->execute([$vendId]);
        }

        // 6. Intentar crear triggers append-only (opcional según privilegios de usuario MySQL en cPanel)
        $triggers = [
            "CREATE TRIGGER `trg_libro_isp_no_update` BEFORE UPDATE ON `libro_controlados_isp` FOR EACH ROW BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Libro ISP inmutable (D.S. 404/405)'; END",
            "CREATE TRIGGER `trg_libro_isp_no_delete` BEFORE DELETE ON `libro_controlados_isp` FOR EACH ROW BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Libro ISP inmutable (D.S. 404/405)'; END",
            "CREATE TRIGGER `trg_auditoria_no_update` BEFORE UPDATE ON `auditoria_usuarios` FOR EACH ROW BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Auditoria inmutable'; END",
            "CREATE TRIGGER `trg_auditoria_no_delete` BEFORE DELETE ON `auditoria_usuarios` FOR EACH ROW BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Auditoria inmutable'; END"
        ];
        foreach ($triggers as $trgSql) {
            try {
                $db->exec($trgSql);
            } catch (Exception $e) {
                // Ignorar si ya existe o si el hosting restringe privilegio TRIGGER
            }
        }

        // 7. Marcar versión migrada
        $db->prepare("INSERT IGNORE INTO `schema_migrations` (`version`) VALUES (?)")->execute([FARMARED_SCHEMA_VERSION]);
    } catch (Exception $e) {
        // No bloquear arranque si algún DDL secundario falla en hosting restringido
        error_log('FarmaRed Auto-Migration warning: ' . $e->getMessage());
    }
}
