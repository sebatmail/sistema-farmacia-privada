-- ====================================================================
-- SISTEMA INTEGRAL DE FARMACIA PRIVADA COMERCIAL (FarmaRed Chile)
-- Base de Datos Relacional Normalizada (3FN) + Persistencia Híbrida JSON DTE
-- 18 Tablas InnoDB (ACID) + Triggers Inmutables Append-Only (ISP / Auditoría)
-- Compatible con cPanel / phpMyAdmin / MySQL 8.x / MariaDB 10.x+
-- ====================================================================

SET FOREIGN_KEY_CHECKS = 0;
DROP TRIGGER IF EXISTS `trg_libro_isp_no_update`;
DROP TRIGGER IF EXISTS `trg_libro_isp_no_delete`;
DROP TRIGGER IF EXISTS `trg_auditoria_no_update`;
DROP TRIGGER IF EXISTS `trg_auditoria_no_delete`;

DROP TABLE IF EXISTS `recuperaciones_password`;
DROP TABLE IF EXISTS `turnos_horarios`;
DROP TABLE IF EXISTS `auditoria_usuarios`;
DROP TABLE IF EXISTS `transferencias_internas`;
DROP TABLE IF EXISTS `caja_turnos`;
DROP TABLE IF EXISTS `libro_controlados_isp`;
DROP TABLE IF EXISTS `venta_detalles`;
DROP TABLE IF EXISTS `ventas`;
DROP TABLE IF EXISTS `recetas`;
DROP TABLE IF EXISTS `orden_compra_detalles`;
DROP TABLE IF EXISTS `ordenes_compra`;
DROP TABLE IF EXISTS `proveedores`;
DROP TABLE IF EXISTS `lotes`;
DROP TABLE IF EXISTS `productos`;
DROP TABLE IF EXISTS `categorias`;
DROP TABLE IF EXISTS `pacientes`;
DROP TABLE IF EXISTS `convenios`;
DROP TABLE IF EXISTS `usuarios`;
DROP TABLE IF EXISTS `roles`;
SET FOREIGN_KEY_CHECKS = 1;

-- ====================================================================
-- 1. TABLA: roles (RFP-02 Gestión de Roles y Permisos Granulares RBAC)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `roles` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `codigo` VARCHAR(40) NOT NULL UNIQUE,
  `nombre` VARCHAR(80) NOT NULL,
  `descripcion` VARCHAR(255) DEFAULT NULL,
  `permisos_json` TEXT NOT NULL,
  `es_sistema` TINYINT(1) NOT NULL DEFAULT 0,
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 2. TABLA: usuarios (RFP-01 Gestión de Usuarios y Autenticación)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `rut` VARCHAR(12) NOT NULL UNIQUE,
  `nombre` VARCHAR(100) NOT NULL,
  `telefono` VARCHAR(20) DEFAULT NULL,
  `email` VARCHAR(100) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `rol_id` INT UNSIGNED NOT NULL,
  `rol` VARCHAR(40) NOT NULL DEFAULT 'VENDEDOR',
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `ultimo_acceso` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`rol_id`) REFERENCES `roles` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 3. TABLA: convenios (RFP-08 Isapres, Seguros Complementarios y Descuentos)
-- ====================================================================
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 4. TABLA: pacientes (Actor Cliente/Paciente + Datos Sensibles Cifrados)
-- ====================================================================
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
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`convenio_id`) REFERENCES `convenios` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`seguro_id`) REFERENCES `convenios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 5. TABLA: categorias (Clasificación Terapéutica e Insumos)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `categorias` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `nombre` VARCHAR(60) NOT NULL UNIQUE,
  `tipo` ENUM('MEDICAMENTO', 'INSUMO', 'OTRO') NOT NULL DEFAULT 'MEDICAMENTO',
  `descripcion` VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 6. TABLA: productos (RFP-03 Medicamentos e Insumos + Tope CENABAST)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `productos` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `codigo_isp` VARCHAR(20) NOT NULL UNIQUE,
  `codigo_barra` VARCHAR(30) NOT NULL UNIQUE,
  `nombre` VARCHAR(120) NOT NULL,
  `tipo_producto` ENUM('MEDICAMENTO', 'INSUMO', 'OTRO') NOT NULL DEFAULT 'MEDICAMENTO',
  `principio_activo` VARCHAR(100) NOT NULL,
  `laboratorio` VARCHAR(60) NOT NULL,
  `categoria_id` INT UNSIGNED NOT NULL,
  `precio_costo` INT UNSIGNED NOT NULL DEFAULT 0,
  `precio_venta` INT UNSIGNED NOT NULL,
  `precio_cenabast_max` INT UNSIGNED DEFAULT NULL,
  `es_cenabast` TINYINT(1) NOT NULL DEFAULT 0,
  `es_controlado` TINYINT(1) NOT NULL DEFAULT 0,
  `tipo_controlado` ENUM('NINGUNO', 'PSICOTROPICO', 'ESTUPEFACIENTE') DEFAULT 'NINGUNO',
  `requiere_receta` TINYINT(1) NOT NULL DEFAULT 0,
  `stock_minimo` INT UNSIGNED NOT NULL DEFAULT 10,
  `activo` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`categoria_id`) REFERENCES `categorias` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 7. TABLA: proveedores (RFP-04 Abastecimiento y Compras)
-- ====================================================================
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 8. TABLA: ordenes_compra (RFP-04 Órdenes de Compra de Medicamentos/Insumos)
-- ====================================================================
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
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`proveedor_id`) REFERENCES `proveedores` (`id`) ON DELETE RESTRICT,
  FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 9. TABLA: orden_compra_detalles (Detalle de Órdenes de Compra)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `orden_compra_detalles` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `orden_compra_id` INT UNSIGNED NOT NULL,
  `producto_id` INT UNSIGNED NOT NULL,
  `cantidad_solicitada` INT UNSIGNED NOT NULL,
  `cantidad_recibida` INT UNSIGNED NOT NULL DEFAULT 0,
  `precio_unitario` INT UNSIGNED NOT NULL,
  `numero_lote_recibido` VARCHAR(30) DEFAULT NULL,
  `fecha_vencimiento_recibida` DATE DEFAULT NULL,
  `subtotal` INT UNSIGNED NOT NULL,
  FOREIGN KEY (`orden_compra_id`) REFERENCES `ordenes_compra` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 10. TABLA: lotes (RFP-05 Control de Lotes, FEFO, Vitrina y Bodega)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `lotes` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `producto_id` INT UNSIGNED NOT NULL,
  `numero_lote` VARCHAR(30) NOT NULL,
  `fecha_vencimiento` DATE NOT NULL,
  `stock_vitrina` INT UNSIGNED NOT NULL DEFAULT 0,
  `stock_bodega` INT UNSIGNED NOT NULL DEFAULT 0,
  `precio_compra` INT UNSIGNED NOT NULL DEFAULT 0,
  `orden_compra_id` INT UNSIGNED DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_producto_lote` (`producto_id`, `numero_lote`),
  INDEX `idx_fefo` (`producto_id`, `fecha_vencimiento` ASC, `stock_vitrina`),
  FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`orden_compra_id`) REFERENCES `ordenes_compra` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 11. TABLA: recetas (RFP-09 Recetas Físicas y Digitales + Control de Saldo)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `recetas` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `folio` VARCHAR(30) NOT NULL UNIQUE,
  `formato` ENUM('FISICA', 'DIGITAL') NOT NULL DEFAULT 'FISICA',
  `archivo_adjunto` VARCHAR(255) DEFAULT NULL,
  `paciente_id` INT UNSIGNED DEFAULT NULL,
  `rut_paciente` VARCHAR(12) NOT NULL,
  `nombre_paciente` VARCHAR(120) NOT NULL,
  `rut_medico` VARCHAR(12) NOT NULL,
  `nombre_medico` VARCHAR(120) NOT NULL,
  `rnpi_medico` VARCHAR(20) NOT NULL,
  `producto_id` INT UNSIGNED DEFAULT NULL,
  `fecha_emision` DATE NOT NULL,
  `vigencia_dias` INT UNSIGNED NOT NULL DEFAULT 30,
  `fecha_vencimiento` DATE NOT NULL,
  `dosis_autorizada` INT UNSIGNED NOT NULL DEFAULT 1,
  `dosis_restante` INT UNSIGNED NOT NULL DEFAULT 1,
  `tipo_receta` ENUM('SIMPLE', 'RETENIDA', 'CHEQUE') NOT NULL DEFAULT 'SIMPLE',
  `estado` ENUM('ACTIVA', 'DISPENSADA_PARCIAL', 'CERRADA_SIN_SALDO', 'CADUCADA') NOT NULL DEFAULT 'ACTIVA',
  `indicaciones_enc` TEXT DEFAULT NULL,
  `registrado_por` INT UNSIGNED DEFAULT NULL,
  `visado_por_qf` INT UNSIGNED DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_receta_paciente` (`rut_paciente`, `estado`),
  FOREIGN KEY (`paciente_id`) REFERENCES `pacientes` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`visado_por_qf`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 12. TABLA: ventas (RFP-06 Ventas + RFP-07 Boletas y Facturas DTE SII)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `ventas` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `folio_dte` INT UNSIGNED NOT NULL UNIQUE,
  `tipo_dte` ENUM('BOLETA_ELECTRONICA', 'FACTURA_ELECTRONICA') NOT NULL DEFAULT 'BOLETA_ELECTRONICA',
  `codigo_sii` TINYINT UNSIGNED NOT NULL DEFAULT 39,
  `subtotal_bruto` INT UNSIGNED NOT NULL,
  `descuento_comercial_pct` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `descuento_comercial` INT UNSIGNED NOT NULL DEFAULT 0,
  `descuento_isapre` INT UNSIGNED NOT NULL DEFAULT 0,
  `descuento_seguro` INT UNSIGNED NOT NULL DEFAULT 0,
  `ahorro_cenabast` INT UNSIGNED NOT NULL DEFAULT 0,
  `monto_neto` INT UNSIGNED NOT NULL DEFAULT 0,
  `monto_iva` INT UNSIGNED NOT NULL DEFAULT 0,
  `copago_total` INT UNSIGNED NOT NULL,
  `metodo_pago` ENUM('EFECTIVO', 'TARJETA_DEBITO', 'TARJETA_CREDITO', 'TRANSFERENCIA', 'IMED') NOT NULL,
  `paciente_id` INT UNSIGNED DEFAULT NULL,
  `rut_cliente` VARCHAR(12) NOT NULL,
  `nombre_cliente` VARCHAR(120) NOT NULL,
  `receptor_razon_social` VARCHAR(150) DEFAULT NULL,
  `receptor_giro` VARCHAR(150) DEFAULT NULL,
  `receptor_direccion` VARCHAR(180) DEFAULT NULL,
  `convenio_id` INT UNSIGNED DEFAULT NULL,
  `convenio_salud` VARCHAR(80) DEFAULT 'PARTICULAR',
  `seguro_id` INT UNSIGNED DEFAULT NULL,
  `seguro_nombre` VARCHAR(80) DEFAULT NULL,
  `receta_id` INT UNSIGNED DEFAULT NULL,
  `es_tercero` TINYINT(1) NOT NULL DEFAULT 0,
  `rut_receptor_tercero` VARCHAR(12) DEFAULT NULL,
  `nombre_receptor_tercero` VARCHAR(100) DEFAULT NULL,
  `relacion_receptor_tercero` VARCHAR(50) DEFAULT NULL,
  `telefono_receptor` VARCHAR(20) DEFAULT NULL,
  `usuario_id` INT UNSIGNED NOT NULL,
  `timbre_ted_hash` VARCHAR(64) NOT NULL,
  `metadata_dte` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_ventas_fecha` (`created_at`),
  FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`),
  FOREIGN KEY (`paciente_id`) REFERENCES `pacientes` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`convenio_id`) REFERENCES `convenios` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`seguro_id`) REFERENCES `convenios` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`receta_id`) REFERENCES `recetas` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 13. TABLA: venta_detalles (Líneas de Detalle de Venta con Lote FEFO)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `venta_detalles` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `venta_id` INT UNSIGNED NOT NULL,
  `producto_id` INT UNSIGNED NOT NULL,
  `lote_id` INT UNSIGNED NOT NULL,
  `cantidad` INT UNSIGNED NOT NULL,
  `precio_unitario` INT UNSIGNED NOT NULL,
  `descuento_unitario` INT UNSIGNED NOT NULL DEFAULT 0,
  `copago_unitario` INT UNSIGNED NOT NULL,
  `subtotal` INT UNSIGNED NOT NULL,
  FOREIGN KEY (`venta_id`) REFERENCES `ventas` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`),
  FOREIGN KEY (`lote_id`) REFERENCES `lotes` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 14. TABLA: libro_controlados_isp (RFP-10 Libro Digital Inmutable D.S. 404/405)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `libro_controlados_isp` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `fecha` DATETIME NOT NULL,
  `producto_id` INT UNSIGNED NOT NULL,
  `lote_id` INT UNSIGNED NOT NULL,
  `receta_id` INT UNSIGNED DEFAULT NULL,
  `venta_id` INT UNSIGNED DEFAULT NULL,
  `orden_compra_id` INT UNSIGNED DEFAULT NULL,
  `tipo_movimiento` ENUM('INGRESO', 'EGRESO') NOT NULL,
  `cantidad` INT UNSIGNED NOT NULL,
  `saldo_resultante` INT UNSIGNED NOT NULL,
  `rut_paciente` VARCHAR(12) NOT NULL,
  `nombre_paciente` VARCHAR(120) NOT NULL,
  `rut_medico` VARCHAR(12) NOT NULL,
  `nombre_medico` VARCHAR(120) NOT NULL,
  `rnpi_medico` VARCHAR(20) NOT NULL,
  `folio_receta` VARCHAR(30) NOT NULL,
  `firmado_por_qf` VARCHAR(100) NOT NULL,
  `qf_usuario_id` INT UNSIGNED DEFAULT NULL,
  `hash_sha256` VARCHAR(64) NOT NULL,
  `hash_anterior` VARCHAR(64) NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`),
  FOREIGN KEY (`lote_id`) REFERENCES `lotes` (`id`),
  FOREIGN KEY (`receta_id`) REFERENCES `recetas` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`venta_id`) REFERENCES `ventas` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`orden_compra_id`) REFERENCES `ordenes_compra` (`id`) ON DELETE SET NULL,
  FOREIGN KEY (`qf_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 15. TABLA: caja_turnos (Arqueo y Cierre de Caja)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `caja_turnos` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `usuario_id` INT UNSIGNED NOT NULL,
  `fondo_inicial` INT UNSIGNED NOT NULL,
  `total_esperado` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_declarado_ciego` INT UNSIGNED DEFAULT NULL,
  `diferencia` INT DEFAULT NULL,
  `estado` ENUM('ABIERTA', 'CERRADA') NOT NULL DEFAULT 'ABIERTA',
  `fecha_apertura` DATETIME NOT NULL,
  `fecha_cierre` DATETIME DEFAULT NULL,
  FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 16. TABLA: transferencias_internas (Reposición Bodega -> Vitrina)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `transferencias_internas` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `producto_id` INT UNSIGNED NOT NULL,
  `lote_id` INT UNSIGNED NOT NULL,
  `cantidad` INT UNSIGNED NOT NULL,
  `usuario_id` INT UNSIGNED NOT NULL,
  `observacion` VARCHAR(255) DEFAULT 'Reposición por stock crítico',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`),
  FOREIGN KEY (`lote_id`) REFERENCES `lotes` (`id`),
  FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 17. TABLA: auditoria_usuarios (RNF Auditoría Inmutable de Operaciones)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `auditoria_usuarios` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `usuario_id` INT UNSIGNED DEFAULT NULL,
  `nombre_usuario` VARCHAR(100) NOT NULL,
  `rol` VARCHAR(50) NOT NULL,
  `accion` VARCHAR(100) NOT NULL,
  `modulo` VARCHAR(50) NOT NULL,
  `detalles` TEXT NOT NULL,
  `ip_origen` VARCHAR(45) DEFAULT '127.0.0.1',
  `user_agent` VARCHAR(255) DEFAULT 'Sistema Web',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_audit_modulo` (`modulo`, `created_at`),
  FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 18. TABLAS EXTRA VALOR AGREGADO: turnos_horarios & recuperaciones_password
-- ====================================================================
CREATE TABLE IF NOT EXISTS `turnos_horarios` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `usuario_id` INT UNSIGNED NOT NULL,
  `titulo` VARCHAR(100) NOT NULL,
  `tipo_turno` ENUM('MANANA', 'TARDE', 'NOCHE_GUARDIA', 'QUIMICO_REGENTE') NOT NULL DEFAULT 'MANANA',
  `fecha_inicio` DATETIME NOT NULL,
  `fecha_fin` DATETIME NOT NULL,
  `ubicacion` VARCHAR(150) DEFAULT 'FarmaRed Sucursal Santiago Centro - Alameda #1245',
  `descripcion` VARCHAR(255) DEFAULT 'Turno presencial farmacia',
  `estado_asistencia` ENUM('PROGRAMADO', 'PRESENTE', 'SALIDA_REGISTRADA', 'AUSENTE') DEFAULT 'PROGRAMADO',
  `hora_marcacion_entrada` DATETIME NULL,
  `hora_marcacion_salida` DATETIME NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `recuperaciones_password` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `usuario_id` INT UNSIGNED NOT NULL,
  `email` VARCHAR(100) NOT NULL,
  `token_codigo` VARCHAR(64) NOT NULL,
  `usado` TINYINT(1) DEFAULT 0,
  `expira_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- TRIGGERS DE INMUTABILIDAD APPEND-ONLY (D.S. 404/405 ISP + AUDITORÍA)
-- ====================================================================
DELIMITER $$
CREATE TRIGGER `trg_libro_isp_no_update`
BEFORE UPDATE ON `libro_controlados_isp`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'OPERACION DENEGADA (D.S. 404/405): El Libro Oficial ISP es inmutable (append-only).';
END$$

CREATE TRIGGER `trg_libro_isp_no_delete`
BEFORE DELETE ON `libro_controlados_isp`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'OPERACION DENEGADA (D.S. 404/405): No se pueden eliminar asientos del Libro Oficial ISP.';
END$$

CREATE TRIGGER `trg_auditoria_no_update`
BEFORE UPDATE ON `auditoria_usuarios`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'OPERACION DENEGADA: El registro de auditoria es inmutable.';
END$$

CREATE TRIGGER `trg_auditoria_no_delete`
BEFORE DELETE ON `auditoria_usuarios`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'OPERACION DENEGADA: No se pueden eliminar registros de auditoria.';
END$$
DELIMITER ;

-- ====================================================================
-- SEEDERS OFICIALES (RUTs 100% VÁLIDOS MÓDULO 11 + CLAVE: inacap2026)
-- ====================================================================

-- 1. ROLES (Incluye los 4 actores internos requeridos + Bodeguero con RBAC granular)
INSERT INTO `roles` (`id`, `codigo`, `nombre`, `descripcion`, `permisos_json`, `es_sistema`, `activo`) VALUES
(1, 'ADMIN', 'Administrador General', 'Administración integral del sistema, usuarios, roles, compras, categorías, caja, reportes y auditoría.', '["pos","facturacion","caja","inventario","lotes","ordenes_compra","productos","categorias","recetas","pacientes","controlados","visar_controlados","convenios","dashboard","reportes","usuarios","roles","auditoria","turnos","admin_panel"]', 1, 1),
(2, 'QUIMICO_FARMACEUTICO', 'Químico Farmacéutico', 'Dirección técnica sanitaria (D.S. 466/404/405), visación Q.F., libro ISP, inventario, categorías, compras, caja y auditoría (sin gestión de usuarios/roles).', '["pos","facturacion","caja","inventario","lotes","ordenes_compra","productos","categorias","recetas","pacientes","controlados","visar_controlados","convenios","dashboard","reportes","auditoria","turnos","admin_panel"]', 1, 1),
(3, 'TECNICO_FARMACIA', 'Técnico en Farmacia', 'Dispensación clínica en mostrador, registro y control de recetas simples, pacientes, inventario dual y traslados FEFO (sin controlados ISP ni admin).', '["pos","facturacion","inventario","lotes","recetas","pacientes","turnos"]', 1, 1),
(4, 'VENDEDOR', 'Vendedor / Cajero POS', 'Atención comercial POS, boletas y facturas SII, convenios, apertura/cierre ciego de caja diaria y consulta de pacientes (sin registro clínico de recetas ni ISP).', '["pos","facturacion","caja","pacientes","turnos"]', 1, 1),
(5, 'BODEGUERO', 'Operador de Bodega', 'Recepción de órdenes de compra, gestión de lotes FEFO y reposición de bodega a vitrina (sin acceso a POS, caja, recetas, ISP ni datos financieros).', '["inventario","lotes","ordenes_compra","turnos","admin_panel"]', 1, 1);

-- 2. USUARIOS (Contraseña bcrypt para todas las cuentas demo: inacap2026)
INSERT INTO `usuarios` (`id`, `rut`, `nombre`, `telefono`, `email`, `password`, `rol_id`, `rol`, `activo`) VALUES
(1, '11.111.111-1', 'Administrador General', '+56 9 8100 1001', 'admin@farmacia.cl', '$2y$10$xn27GK9O/tdct590DlmA9OtSMKcGVvELCYIKUkcS/qxByoETcPMp6', 1, 'ADMIN', 1),
(2, '18.765.432-7', 'Sebastián Torres (Q.F.)', '+56 9 8100 1002', 'qf@farmacia.cl', '$2y$10$xn27GK9O/tdct590DlmA9OtSMKcGVvELCYIKUkcS/qxByoETcPMp6', 2, 'QUIMICO_FARMACEUTICO', 1),
(3, '19.876.543-0', 'Vicente Flores', '+56 9 8100 1003', 'vendedor@farmacia.cl', '$2y$10$xn27GK9O/tdct590DlmA9OtSMKcGVvELCYIKUkcS/qxByoETcPMp6', 4, 'VENDEDOR', 1),
(4, '16.543.210-K', 'Camila Rojas Soto', '+56 9 8100 1004', 'tecnico@farmacia.cl', '$2y$10$xn27GK9O/tdct590DlmA9OtSMKcGVvELCYIKUkcS/qxByoETcPMp6', 3, 'TECNICO_FARMACIA', 1),
(5, '14.444.444-2', 'Operador de Bodega', '+56 9 8100 1005', 'bodega@farmacia.cl', '$2y$10$xn27GK9O/tdct590DlmA9OtSMKcGVvELCYIKUkcS/qxByoETcPMp6', 5, 'BODEGUERO', 1);

-- 3. CONVENIOS (Isapres, Seguros Complementarios, Fonasa y Descuentos Comerciales)
INSERT INTO `convenios` (`id`, `codigo`, `nombre`, `tipo`, `porcentaje_descuento`, `tope_monto`, `cobertura_detalle`, `requiere_validacion_rut`, `activo`) VALUES
(1, 'ISAPRE-BAN', 'Isapre Banmédica', 'ISAPRE', 40.00, 35000, 'Bonificación 40% en medicamentos ambulatorios con receta y genéricos bioequivalentes.', 1, 1),
(2, 'ISAPRE-CON', 'Isapre Consalud', 'ISAPRE', 35.00, 30000, 'Bonificación 35% en canasta farmacéutica preferente en red privada.', 1, 1),
(3, 'ISAPRE-COL', 'Isapre Colmena', 'ISAPRE', 30.00, 28000, 'Cobertura 30% en fármacos crónicos y antibióticos.', 1, 1),
(4, 'FONASA-BC', 'Fonasa Tramo B/C/D', 'FONASA', 20.00, 15000, 'Descuento preferente 20% en convenios medicamentos.', 1, 1),
(5, 'SEG-BICE', 'Seguro Complementario Bice Vida', 'SEGURO_COMPLEMENTARIO', 25.00, 25000, 'Cobertura adicional 25% sobre copago tras bonificación Isapre/Fonasa.', 1, 1),
(6, 'SEG-MET', 'Seguro Complementario MetLife', 'SEGURO_COMPLEMENTARIO', 30.00, 30000, 'Reembolso directo en línea 30% sobre saldo farmacéutico.', 1, 1),
(7, 'COM-AM', 'Convenio Adulto Mayor (60+)', 'CONVENIO_COMERCIAL', 15.00, 20000, 'Descuento comercial permanente 15% en toda la farmacia.', 0, 1);

-- 4. PACIENTES / CLIENTES (RUTs válidos Módulo 11)
INSERT INTO `pacientes` (`id`, `rut`, `nombre`, `email`, `telefono`, `direccion`, `convenio_id`, `seguro_id`, `activo`) VALUES
(1, '12.345.678-5', 'Juan Alberto Pérez Soto', 'jperez@correo.cl', '+56 9 9123 4567', 'Av. Providencia 1420, Providencia', 1, 5, 1),
(2, '14.221.980-8', 'María Francisca Soto Cruz', 'msoto@correo.cl', '+56 9 9234 5678', 'Calle Huérfanos 840, Santiago', 2, 6, 1),
(3, '11.543.891-3', 'Lucía Méndez Rojas', 'lmendez@correo.cl', '+56 9 9345 6789', 'Av. Irarrázaval 2510, Ñuñoa', 4, NULL, 1);

-- 5. CATEGORÍAS (Medicamentos e Insumos - 100% Catalogación Farmacia Privada)
INSERT INTO `categorias` (`id`, `nombre`, `tipo`, `descripcion`) VALUES
(1, 'Analgésicos y Antipiréticos', 'MEDICAMENTO', 'Alivio de dolor y control de temperatura'),
(2, 'Antibióticos', 'MEDICAMENTO', 'Tratamiento de infecciones bacterianas con receta simple'),
(3, 'Cardiovascular e Hipertensión', 'MEDICAMENTO', 'Tratamientos crónicos cardiovasculares'),
(4, 'Psicotrópicos (D.S. 404)', 'MEDICAMENTO', 'Sustancias psicotrópicas bajo receta retenida ISP'),
(5, 'Estupefacientes (D.S. 405)', 'MEDICAMENTO', 'Narcóticos Lista I bajo receta cheque ISP'),
(6, 'Respiratorios y Antiasmáticos', 'MEDICAMENTO', 'Inhaladores y broncodilatadores'),
(7, 'Gastrointestinales', 'MEDICAMENTO', 'Protectores gástricos y antiácidos'),
(8, 'Insumos Médicos y Curación', 'INSUMO', 'Jeringas, gasas, termómetros, guantes y material clínico'),
(9, 'Endocrinología y Diabetes', 'MEDICAMENTO', 'Control glicémico, hipoglicemiantes orales e insulina'),
(10, 'Antihistamínicos y Alergias', 'MEDICAMENTO', 'Tratamiento de alergias respiratorias y dermatológicas OTC');

-- 6. PRODUCTOS (Medicamentos + Insumos con costo, precio venta y stock mínimo)
INSERT INTO `productos` (`id`, `codigo_isp`, `codigo_barra`, `nombre`, `tipo_producto`, `principio_activo`, `laboratorio`, `categoria_id`, `precio_costo`, `precio_venta`, `precio_cenabast_max`, `es_cenabast`, `es_controlado`, `tipo_controlado`, `requiere_receta`, `stock_minimo`, `activo`) VALUES
(1, 'F-14022', '780000001001', 'Paracetamol 500mg (16 Comp.)', 'MEDICAMENTO', 'Paracetamol', 'Laboratorio Chile', 1, 950, 1800, 1800, 1, 0, 'NINGUNO', 0, 20, 1),
(2, 'F-18234', '780000001002', 'Amoxicilina 850mg (20 Comp.)', 'MEDICAMENTO', 'Amoxicilina Trihidrato', 'Andrómaco', 2, 7200, 14500, NULL, 0, 0, 'NINGUNO', 1, 15, 1),
(3, 'F-19045', '780000001003', 'Losartán Potásico 50mg (30 Comp.)', 'MEDICAMENTO', 'Losartán Potásico', 'Mintlab', 3, 4100, 8990, 8990, 1, 0, 'NINGUNO', 1, 20, 1),
(4, 'F-11200', '780000001004', 'Clonazepam 2mg (30 Comp.)', 'MEDICAMENTO', 'Clonazepam', 'Roche', 4, 9800, 18900, NULL, 0, 1, 'PSICOTROPICO', 1, 10, 1),
(5, 'F-09812', '780000001005', 'Morfina Sulfato 10mg/mL (1 Amp.)', 'MEDICAMENTO', 'Morfina Sulfato', 'Sanderson', 5, 14500, 25000, NULL, 0, 1, 'ESTUPEFACIENTE', 1, 8, 1),
(6, 'F-15230', '780000001006', 'Salbutamol 100mcg Aerosol (200 Dosis)', 'MEDICAMENTO', 'Salbutamol Sulfato', 'Laboratorio Chile', 6, 1400, 2100, 2100, 1, 0, 'NINGUNO', 1, 12, 1),
(7, 'F-17890', '780000001007', 'Atorvastatina 20mg (30 Comp.)', 'MEDICAMENTO', 'Atorvastatina Cálcica', 'Genfar', 3, 2800, 4500, 4500, 1, 0, 'NINGUNO', 1, 15, 1),
(8, 'F-16400', '780000001008', 'Omeprazol 20mg (28 Cáps.)', 'MEDICAMENTO', 'Omeprazol', 'Laboratorio Chile', 7, 2500, 5490, NULL, 0, 0, 'NINGUNO', 0, 15, 1),
(9, 'INS-00101', '780000002001', 'Termómetro Digital Infrarrojo Clínico', 'INSUMO', 'Dispositivo Médico', 'Omron Healthcare', 8, 9500, 16990, NULL, 0, 0, 'NINGUNO', 0, 8, 1),
(10, 'INS-00102', '780000002002', 'Pack Gasas Estériles 10x10cm (50 un.)', 'INSUMO', 'Algodón Quirúrgico', '3M Medical', 8, 3200, 6490, NULL, 0, 0, 'NINGUNO', 0, 25, 1),
(11, 'F-19410', '780000001009', 'Metformina 850mg (30 Comp.)', 'MEDICAMENTO', 'Metformina Clorhidrato', 'Merck', 9, 2100, 4490, 4490, 1, 0, 'NINGUNO', 1, 15, 1),
(12, 'F-13055', '780000001010', 'Loratadina 10mg (30 Comp.)', 'MEDICAMENTO', 'Loratadina', 'Mintlab', 10, 1600, 3490, NULL, 0, 0, 'NINGUNO', 0, 18, 1),
(13, 'INS-00103', '780000002003', 'Alcohol Gel Clínico 70° 500mL', 'INSUMO', 'Etanol 70%', 'Reutter', 8, 1800, 3990, NULL, 0, 0, 'NINGUNO', 0, 20, 1),
(14, 'INS-00104', '780000002004', 'Guantes de Nitrilo M Libre Látex (Caja 100 un.)', 'INSUMO', 'Nitrilo Clínico', 'Medline', 8, 4500, 8990, NULL, 0, 0, 'NINGUNO', 0, 10, 1);

-- 7. PROVEEDORES
INSERT INTO `proveedores` (`id`, `rut`, `razon_social`, `giro`, `contacto_nombre`, `email`, `telefono`, `direccion`, `activo`) VALUES
(1, '76.123.456-0', 'Laboratorio Chile S.A.', 'Fabricación y Distribución de Productos Farmacéuticos', 'Roberto Silva', 'pedidos@labchile.cl', '+56 2 2365 5000', 'Av. Maratón 1315, Ñuñoa', 1),
(2, '96.543.210-8', 'Droguería Andrómaco & Roche Distribución', 'Importación y Comercio Mayorista de Fármacos', 'Marcela Díaz', 'ventas@drogueria-andromaco.cl', '+56 2 2594 8000', 'Av. Quilín 5273, Peñalolén', 1),
(3, '77.892.341-6', 'Insumos Médicos del Sur SpA', 'Comercialización de Insumos Clínicos y Curación', 'Felipe Araya', 'contacto@insumosdelsur.cl', '+56 2 2710 3400', 'Panamericana Norte 3200, Conchalí', 1);

-- 8. ÓRDENES DE COMPRA (Una recibida y una emitida pendiente de recepción)
INSERT INTO `ordenes_compra` (`id`, `folio_oc`, `proveedor_id`, `usuario_id`, `estado`, `fecha_emision`, `fecha_esperada`, `fecha_recepcion`, `subtotal_neto`, `iva`, `total`, `observaciones`) VALUES
(1, 'OC-2026-0001', 1, 1, 'RECIBIDA', DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_SUB(CURDATE(), INTERVAL 5 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY), 165000, 31350, 196350, 'Reposición mensual línea CENABAST'),
(2, 'OC-2026-0002', 3, 1, 'EMITIDA', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 4 DAY), NULL, 156000, 29640, 185640, 'Reposición urgente de insumos clínicos con stock bajo');

INSERT INTO `orden_compra_detalles` (`orden_compra_id`, `producto_id`, `cantidad_solicitada`, `cantidad_recibida`, `precio_unitario`, `numero_lote_recibido`, `fecha_vencimiento_recibida`, `subtotal`) VALUES
(1, 1, 100, 100, 950, 'LT-PAR-2027-B', DATE_ADD(CURDATE(), INTERVAL 320 DAY), 95000),
(1, 6, 50, 50, 1400, 'LT-SAL-2027-CEN', DATE_ADD(CURDATE(), INTERVAL 210 DAY), 70000),
(2, 9, 10, 0, 9500, NULL, NULL, 95000),
(2, 10, 20, 0, 3050, NULL, NULL, 61000);

-- 9. LOTES CON FECHAS RELATIVAS DINÁMICAS (FEFO + Alertas Reales de Vencimiento y Stock Bajo)
INSERT INTO `lotes` (`id`, `producto_id`, `numero_lote`, `fecha_vencimiento`, `stock_vitrina`, `stock_bodega`, `precio_compra`, `orden_compra_id`) VALUES
(1, 1, 'LT-PAR-CRIT', DATE_ADD(CURDATE(), INTERVAL 18 DAY), 20, 30, 950, NULL),
(2, 1, 'LT-PAR-2027-B', DATE_ADD(CURDATE(), INTERVAL 320 DAY), 40, 120, 950, 1),
(3, 2, 'LT-AMX-CRIT', DATE_ADD(CURDATE(), INTERVAL 12 DAY), 6, 15, 7200, NULL),
(4, 2, 'LT-AMX-2027-OK', DATE_ADD(CURDATE(), INTERVAL 240 DAY), 25, 60, 7200, NULL),
(5, 3, 'LT-LOS-ALERTA', DATE_ADD(CURDATE(), INTERVAL 48 DAY), 15, 45, 4100, NULL),
(6, 3, 'LT-LOS-2028-VIG', DATE_ADD(CURDATE(), INTERVAL 480 DAY), 40, 100, 4100, NULL),
(7, 4, 'LT-CLO-ISP-01', DATE_ADD(CURDATE(), INTERVAL 210 DAY), 12, 24, 9800, NULL),
(8, 5, 'LT-MOR-ESP-01', DATE_ADD(CURDATE(), INTERVAL 75 DAY), 3, 4, 14500, NULL),
(9, 6, 'LT-SAL-2027-CEN', DATE_ADD(CURDATE(), INTERVAL 210 DAY), 18, 50, 1400, 1),
(10, 7, 'LT-ATO-2027-GEN', DATE_ADD(CURDATE(), INTERVAL 290 DAY), 20, 70, 2800, NULL),
(11, 8, 'LT-OME-2027-MED', DATE_ADD(CURDATE(), INTERVAL 360 DAY), 30, 85, 2500, NULL),
(12, 9, 'LT-INS-TERM01', DATE_ADD(CURDATE(), INTERVAL 600 DAY), 3, 2, 9500, NULL),
(13, 10, 'LT-INS-GASA01', DATE_ADD(CURDATE(), INTERVAL 50 DAY), 8, 6, 3200, NULL),
(14, 11, 'LT-MET-2027-CEN', DATE_ADD(CURDATE(), INTERVAL 280 DAY), 22, 60, 2100, NULL),
(15, 12, 'LT-LOR-2027-OTC', DATE_ADD(CURDATE(), INTERVAL 310 DAY), 25, 50, 1600, NULL),
(16, 13, 'LT-INS-ALC01', DATE_ADD(CURDATE(), INTERVAL 420 DAY), 18, 40, 1800, NULL),
(17, 14, 'LT-INS-GUA01', DATE_ADD(CURDATE(), INTERVAL 540 DAY), 12, 24, 4500, NULL);

-- 10. RECETAS MÉDICAS (Físicas y Digitales: Activas con saldo, Parciales, Sin saldo y Caducada)
INSERT INTO `recetas` (`id`, `folio`, `formato`, `paciente_id`, `rut_paciente`, `nombre_paciente`, `rut_medico`, `nombre_medico`, `rnpi_medico`, `producto_id`, `fecha_emision`, `vigencia_dias`, `fecha_vencimiento`, `dosis_autorizada`, `dosis_restante`, `tipo_receta`, `estado`, `registrado_por`, `visado_por_qf`) VALUES
(1, 'REC-2026-001', 'DIGITAL', 1, '12.345.678-5', 'Juan Alberto Pérez Soto', '8.765.432-K', 'Dr. Alejandro Morales Soto', '44912', 3, DATE_SUB(CURDATE(), INTERVAL 3 DAY), 30, DATE_ADD(CURDATE(), INTERVAL 27 DAY), 3, 2, 'SIMPLE', 'DISPENSADA_PARCIAL', 4, NULL),
(2, 'RET-2026-088', 'FISICA', 1, '12.345.678-5', 'Juan Alberto Pérez Soto', '8.765.432-K', 'Dr. Alejandro Morales Soto', '44912', 4, DATE_SUB(CURDATE(), INTERVAL 2 DAY), 30, DATE_ADD(CURDATE(), INTERVAL 28 DAY), 2, 1, 'RETENIDA', 'DISPENSADA_PARCIAL', 2, 2),
(3, 'CHE-2026-009', 'FISICA', 2, '14.221.980-8', 'María Francisca Soto Cruz', '11.234.567-1', 'Dra. Patricia Valenzuela Gómez', '29840', 5, DATE_SUB(CURDATE(), INTERVAL 5 DAY), 30, DATE_ADD(CURDATE(), INTERVAL 25 DAY), 1, 0, 'CHEQUE', 'CERRADA_SIN_SALDO', 2, 2),
(4, 'REC-2026-014', 'DIGITAL', 3, '11.543.891-3', 'Lucía Méndez Rojas', '11.234.567-1', 'Dra. Patricia Valenzuela Gómez', '29840', 2, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 30, DATE_ADD(CURDATE(), INTERVAL 29 DAY), 2, 2, 'SIMPLE', 'ACTIVA', 4, NULL),
(5, 'REC-2026-OLD', 'FISICA', 2, '14.221.980-8', 'María Francisca Soto Cruz', '8.765.432-K', 'Dr. Alejandro Morales Soto', '44912', 6, DATE_SUB(CURDATE(), INTERVAL 45 DAY), 30, DATE_SUB(CURDATE(), INTERVAL 15 DAY), 1, 1, 'SIMPLE', 'CADUCADA', 4, NULL);

-- 11. VENTAS INICIALES (Boletas y Factura Electrónica reales para Dashboard y Reportes)
INSERT INTO `ventas` (`id`, `folio_dte`, `tipo_dte`, `codigo_sii`, `subtotal_bruto`, `descuento_comercial_pct`, `descuento_comercial`, `descuento_isapre`, `descuento_seguro`, `ahorro_cenabast`, `monto_neto`, `monto_iva`, `copago_total`, `metodo_pago`, `paciente_id`, `rut_cliente`, `nombre_cliente`, `receptor_razon_social`, `receptor_giro`, `receptor_direccion`, `convenio_id`, `convenio_salud`, `seguro_id`, `seguro_nombre`, `receta_id`, `usuario_id`, `timbre_ted_hash`, `metadata_dte`, `created_at`) VALUES
(1, 390001, 'BOLETA_ELECTRONICA', 39, 12590, 0.00, 0, 5036, 1889, 0, 4761, 904, 5665, 'TARJETA_DEBITO', 1, '12.345.678-5', 'Juan Alberto Pérez Soto', NULL, NULL, NULL, 1, 'Isapre Banmédica', 5, 'Seguro Complementario Bice Vida', 1, 3, SHA2('390001|12.345.678-5|5665', 256), '{"dte_version":"1.0","tipo_dte":39,"folio":390001,"emisor_rut":"76.849.201-8"}', DATE_SUB(NOW(), INTERVAL 3 HOUR)),
(2, 390002, 'BOLETA_ELECTRONICA', 39, 18900, 0.00, 0, 7560, 0, 0, 9529, 1811, 11340, 'TARJETA_CREDITO', 1, '12.345.678-5', 'Juan Alberto Pérez Soto', NULL, NULL, NULL, 1, 'Isapre Banmédica', NULL, NULL, 2, 2, SHA2('390002|12.345.678-5|11340', 256), '{"dte_version":"1.0","tipo_dte":39,"folio":390002,"emisor_rut":"76.849.201-8"}', DATE_SUB(NOW(), INTERVAL 2 HOUR)),
(3, 330001, 'FACTURA_ELECTRONICA', 33, 46970, 5.00, 2349, 0, 0, 0, 37497, 7124, 44621, 'TRANSFERENCIA', NULL, '76.123.456-0', 'Clínica Dental Alameda SpA', 'Clínica Dental Alameda SpA', 'Servicios Odontológicos y Ambulatorios', 'Alameda 1540 Of. 402, Santiago', NULL, 'PARTICULAR', NULL, NULL, NULL, 3, SHA2('330001|76.123.456-0|44621', 256), '{"dte_version":"1.0","tipo_dte":33,"folio":330001,"emisor_rut":"76.849.201-8"}', DATE_SUB(NOW(), INTERVAL 1 HOUR));

INSERT INTO `venta_detalles` (`venta_id`, `producto_id`, `lote_id`, `cantidad`, `precio_unitario`, `descuento_unitario`, `copago_unitario`, `subtotal`) VALUES
(1, 1, 1, 2, 1800, 990, 810, 3600),
(1, 3, 5, 1, 8990, 4945, 4045, 8990),
(2, 4, 7, 1, 18900, 7560, 11340, 18900),
(3, 9, 12, 2, 16990, 850, 16140, 33980),
(3, 10, 13, 2, 6490, 325, 6165, 12980);

-- 12. ARQUEO DE CAJA
INSERT INTO `caja_turnos` (`id`, `usuario_id`, `fondo_inicial`, `total_esperado`, `estado`, `fecha_apertura`) VALUES
(1, 3, 50000, 111626, 'ABIERTA', CURDATE());

-- 13. LIBRO OFICIAL ISP (Con Ingreso y Egresos encadenados SHA-256)
INSERT INTO `libro_controlados_isp` (`id`, `fecha`, `producto_id`, `lote_id`, `receta_id`, `venta_id`, `orden_compra_id`, `tipo_movimiento`, `cantidad`, `saldo_resultante`, `rut_paciente`, `nombre_paciente`, `rut_medico`, `nombre_medico`, `rnpi_medico`, `folio_receta`, `firmado_por_qf`, `qf_usuario_id`, `hash_sha256`, `hash_anterior`) VALUES
(1, DATE_SUB(NOW(), INTERVAL 2 DAY), 4, 7, NULL, NULL, NULL, 'INGRESO', 37, 37, '96.543.210-8', 'Droguería Andrómaco (Recepción)', 'NO_APLICA', 'Recepción Oficial Bodega ISP', 'LAB-002', 'FAC-PROV-4412', 'Sebastián Torres (Q.F.)', 2, SHA2('1|INGRESO|4|7|37|GENESIS', 256), '0000000000000000000000000000000000000000000000000000000000000000'),
(2, DATE_SUB(NOW(), INTERVAL 2 HOUR), 4, 7, 2, 2, NULL, 'EGRESO', 1, 36, '12.345.678-5', 'Juan Alberto Pérez Soto', '8.765.432-K', 'Dr. Alejandro Morales Soto', '44912', 'RET-2026-088', 'Sebastián Torres (Q.F.)', 2, SHA2('2|EGRESO|4|7|36|RET-2026-088', 256), SHA2('1|INGRESO|4|7|37|GENESIS', 256)),
(3, DATE_SUB(NOW(), INTERVAL 1 DAY), 5, 8, 3, NULL, NULL, 'EGRESO', 1, 7, '14.221.980-8', 'María Francisca Soto Cruz', '11.234.567-1', 'Dra. Patricia Valenzuela Gómez', '29840', 'CHE-2026-009', 'Sebastián Torres (Q.F.)', 2, SHA2('3|EGRESO|5|8|7|CHE-2026-009', 256), SHA2('2|EGRESO|4|7|36|RET-2026-088', 256));

-- 14. AUDITORÍA INICIAL
INSERT INTO `auditoria_usuarios` (`usuario_id`, `nombre_usuario`, `rol`, `accion`, `modulo`, `detalles`, `ip_origen`, `created_at`) VALUES
(1, 'Administrador General', 'ADMIN', 'INICIO_SESION', 'AUTENTICACION', 'Inicio de sesión administrativo verificado vía bcrypt', '127.0.0.1', DATE_SUB(NOW(), INTERVAL 4 HOUR)),
(3, 'Vicente Flores', 'VENDEDOR', 'VENTA_DTE', 'POS_VENTAS', 'Emisión Boleta Electrónica Folio #390001 ($5.665, Isapre Banmédica + Bice Vida)', '127.0.0.1', DATE_SUB(NOW(), INTERVAL 3 HOUR)),
(2, 'Sebastián Torres (Q.F.)', 'QUIMICO_FARMACEUTICO', 'VISACION_CONTROLADO_ISP', 'CONTROLADOS', 'Visación de Receta Retenida RET-2026-088 (Clonazepam 2mg) y asiento en Libro ISP', '127.0.0.1', DATE_SUB(NOW(), INTERVAL 2 HOUR)),
(3, 'Vicente Flores', 'VENDEDOR', 'FACTURA_ELECTRONICA', 'POS_VENTAS', 'Emisión Factura Electrónica DTE 33 Folio #330001 a Clínica Dental Alameda SpA ($44.621)', '127.0.0.1', DATE_SUB(NOW(), INTERVAL 1 HOUR));

-- 15. TURNOS Y HORARIOS (Valor Agregado)
INSERT INTO `turnos_horarios` (`id`, `usuario_id`, `titulo`, `tipo_turno`, `fecha_inicio`, `fecha_fin`, `ubicacion`, `descripcion`, `estado_asistencia`, `hora_marcacion_entrada`) VALUES
(1, 3, 'Turno Mañana - Atención POS y Facturación', 'MANANA', CONCAT(CURDATE(), ' 08:30:00'), CONCAT(CURDATE(), ' 16:30:00'), 'FarmaRed Santiago Centro - Caja 02', 'Atención comercial, boletas y facturas DTE', 'PRESENTE', CONCAT(CURDATE(), ' 08:28:00')),
(2, 2, 'Regencia Químico Farmacéutica (DT)', 'QUIMICO_REGENTE', CONCAT(CURDATE(), ' 09:00:00'), CONCAT(CURDATE(), ' 18:00:00'), 'FarmaRed Santiago Centro - Controlados ISP', 'Visación de recetas retenidas y libro digital ISP', 'PRESENTE', CONCAT(CURDATE(), ' 08:55:00')),
(3, 4, 'Dispensación y Control Operativo (TENS Farmacia)', 'MANANA', CONCAT(CURDATE(), ' 08:30:00'), CONCAT(CURDATE(), ' 17:00:00'), 'FarmaRed Santiago Centro - Mesón Dispensación', 'Registro de recetas y apoyo a control FEFO', 'PRESENTE', CONCAT(CURDATE(), ' 08:25:00')),
(4, 5, 'Recepción Órdenes de Compra y Bodega FEFO', 'MANANA', CONCAT(CURDATE(), ' 08:00:00'), CONCAT(CURDATE(), ' 16:00:00'), 'FarmaRed Santiago Centro - Bodega Central', 'Recepción de proveedores y reposición a vitrina', 'PRESENTE', CONCAT(CURDATE(), ' 07:58:00')),
(5, 3, 'Turno Mañana - Atención POS', 'MANANA', CONCAT(DATE_ADD(CURDATE(), INTERVAL 1 DAY), ' 08:30:00'), CONCAT(DATE_ADD(CURDATE(), INTERVAL 1 DAY), ' 16:30:00'), 'FarmaRed Santiago Centro - Caja 02', 'Ventas POS y convenios Isapres', 'PROGRAMADO', NULL),
(6, 2, 'Regencia Químico Farmacéutica', 'QUIMICO_REGENTE', CONCAT(DATE_ADD(CURDATE(), INTERVAL 1 DAY), ' 09:00:00'), CONCAT(DATE_ADD(CURDATE(), INTERVAL 1 DAY), ' 18:00:00'), 'FarmaRed Santiago Centro - Controlados ISP', 'Supervisión normativa y auditoría', 'PROGRAMADO', NULL);
