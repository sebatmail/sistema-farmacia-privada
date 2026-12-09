# 🏥 FarmaRed Chile — Sistema Integral de Farmacia Privada

Plataforma web integral para la gestión comercial, clínica, tributaria y normativa de una **Farmacia Privada Comercial**, desarrollada en **PHP 8+ (PDO/InnoDB)**, **MySQL 8 / MariaDB 10+**, **Tailwind CSS**, **Chart.js**, **jsPDF** y **SheetJS (.xlsx)**.

---

## ✅ Cobertura 100% de Requerimientos (RFP-01 a RFP-12 y RNF)

| Código | Requerimiento | Implementación Verificada |
| :---: | :--- | :--- |
| **RFP-01** | **Gestión de Usuarios** | Crear, modificar, cambiar contraseña y activar/desactivar usuarios en MySQL (`api/users/*`, panel `/admin`). Validación RUT Módulo 11 y contraseñas `bcrypt` (`cost=12`). |
| **RFP-02** | **Gestión de Roles** | Tablas `roles` + permisos granulares JSON y mantenedor CRUD en `/admin` (`api/roles/*`). Incluye los roles **Administrador**, **Químico Farmacéutico**, **Técnico en Farmacia**, **Vendedor** y **Bodeguero**, validados en servidor PHP en cada endpoint. |
| **RFP-03** | **Gestión de Productos** | Registro y edición de **medicamentos e insumos** (`api/products/*`), categorías, costo/venta, condición de venta (Directa, Receta Simple, Retenida, Cheque), stock mínimo y bloqueo algorítmico Ley CENABAST N° 21.198. |
| **RFP-04** | **Inventario y Órdenes de Compra** | Control dual de **stock vitrina y bodega**, alertas reales de reposición (`stock_total <= stock_minimo`), gestión de **Proveedores** (`api/suppliers/*`) y ciclo completo de **Órdenes de Compra** (`api/purchase_orders/*`) con recepción directa a Bodega Central. |
| **RFP-05** | **Control de Lotes y FEFO** | Registro de lotes y vencimientos (`api/inventory/save_lot.php`), listado completo FEFO con días reales (`api/inventory/stock.php`), bloqueo de despacho de lotes vencidos y rebaja multi-lote FEFO automática en ventas. |
| **RFP-06** | **Ventas** | Terminal POS (`index.html`), transacción atómica InnoDB ACID (`api/pos/checkout.php`), rebaja automática de stock, descuentos comerciales (%) e historial de ventas (`api/movements/list.php`). |
| **RFP-07** | **Documentos Tributarios** | Emisión de **Boletas Electrónicas (DTE 39)** y **Facturas Electrónicas (DTE 33)** con validación de Razón Social, Giro y Dirección Tributaria, cálculo Neto/IVA 19%, `metadata_dte` JSON, timbre TED SHA-256 e impresión/descarga en PDF. |
| **RFP-08** | **Convenios** | Mantenedor CRUD de **Isapres, Seguros Complementarios, Fonasa y Convenios Comerciales** (`api/agreements/*`), validación de cobertura por RUT (`api/agreements/validate.php`) y aplicación combinada de Isapre + Seguro Complementario respetando topes. |
| **RFP-09** | **Gestión de Recetas** | Módulo completo (`api/prescriptions/*`) para **recetas físicas y digitales**, validación de RUT paciente y médico (Módulo 11), validación RNPI, control automático de vigencia (`CADUCADA`), monitoreo **con saldo / sin saldo** y descuento de dosis en POS. |
| **RFP-10** | **Medicamentos Controlados** | Control de **psicotrópicos (D.S. 404)** y **estupefacientes (D.S. 405)**, visación exclusiva del Químico Farmacéutico, **Libro Digital Inmutable** (`libro_controlados_isp`) con triggers `BEFORE UPDATE/DELETE` + encadenamiento criptográfico SHA-256 (ingresos y egresos). |
| **RFP-11** | **Dashboard** | Indicadores comerciales en tiempo real desde MySQL (`api/dashboard/kpis.php`): ingresos, boletas vs facturas, descuentos, alertas FEFO/stock, **gráfico por categoría (Chart.js)** y **top productos con margen bruto**. |
| **RFP-12** | **Reportes** | Exportación real a **PDF (`jsPDF` + `AutoTable`)** y **Excel `.xlsx` (`SheetJS`)** desde `api/reports/data.php` para Ventas SII, Controlados ISP, Inventario FEFO, Recetas, Órdenes de Compra, Categorías/Productos y Auditoría. |

### Seguridad y Requerimientos No Funcionales
- **Autenticación segura:** Sesiones PHP (`HttpOnly`, `SameSite=Lax`, regeneración de ID) y `password_verify()` contra `bcrypt` (sin contraseñas maestras ni bypass en frontend).
- **RBAC en servidor:** Middleware `api/config/security.php` (`requireAuth`, `requirePermission`, `requireAnyPermission`) en todos los endpoints PHP.
- **Cifrado de datos sensibles:** `AES-256-GCM` autenticado (`encryptSensitive` / `decryptSensitive`) para indicaciones médicas y notas clínicas sensibles de pacientes (Ley N° 19.628).
- **Auditoría inmutable:** Registro del lado del servidor en `auditoria_usuarios` protegido con triggers `BEFORE UPDATE` y `BEFORE DELETE`.
- **Valor agregado incluido:** Tope regulatorio **Ley CENABAST N° 21.198** y módulo de **Horarios/Turnos con Reloj Control y exportación Google / Apple Calendar (`.ics`)**.

---

## 🗄️ Base de Datos (`database.sql`)

Modelo relacional InnoDB de **18 tablas** en 3FN + triggers append-only:
`roles`, `usuarios`, `convenios`, `pacientes`, `categorias`, `productos`, `proveedores`, `ordenes_compra`, `orden_compra_detalles`, `lotes`, `recetas`, `ventas`, `venta_detalles`, `libro_controlados_isp`, `caja_turnos`, `transferencias_internas`, `auditoria_usuarios`, `turnos_horarios`, `recuperaciones_password`.

---

## 🚀 Instalación Rápida (XAMPP Local o cPanel)

1. Copiar el proyecto en `htdocs/farmacia` (XAMPP) o `public_html/` (cPanel).
2. Crear la base de datos en phpMyAdmin (ej. `farmacia_db` o `altoplagas_farmacia`) e importar [`database.sql`](database.sql).
3. Configurar credenciales (opcional, o usar variables de entorno `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`, `APP_ENCRYPTION_KEY`) en [`api/config/database.php`](api/config/database.php).
4. Abrir en el navegador:
   - **Portal Operativo (POS, Recetas, Inventario FEFO, Controlados, Dashboard):** `/`
   - **Suite Administrativa (`/admin`):** `/admin/`

---

## 🔑 Cuentas de Demostración (Clave inicial: `inacap2026`)

| Rol / Actor | Correo Institucional | RUT (Módulo 11) |
| :--- | :--- | :--- |
| **Administrador General** | `admin@farmacia.cl` | `11.111.111-1` |
| **Químico Farmacéutico** | `qf@farmacia.cl` | `18.765.432-7` |
| **Técnico en Farmacia** | `tecnico@farmacia.cl` | `16.543.210-K` |
| **Vendedor / Cajero POS** | `vendedor@farmacia.cl` | `19.876.543-0` |
| **Operador de Bodega** | `bodega@farmacia.cl` | `14.444.444-2` |
