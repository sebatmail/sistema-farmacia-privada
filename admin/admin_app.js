/**
 * FARMARED CHILE - CONTROLADOR SUITE ADMINISTRATIVA EJECUTIVA
 * 100% conectado a APIs PHP/MySQL: Dashboard, Productos, Lotes FEFO, Órdenes de Compra,
 * Convenios Isapres/Seguros, Ventas DTE, Usuarios, Roles/Permisos, Auditoría y Turnos
 */

const {
  escapeHtml,
  formatCLP,
  validarRutChile,
  apiFetch,
  exportarReportePDF,
  exportarReporteExcel
} = window.FarmaCommon;

const ADMIN = {
  user: null,
  productos: [],
  categorias: [],
  lotes: [],
  alertasReposicion: [],
  proveedores: [],
  ordenesCompra: [],
  ocBorrador: [],
  convenios: [],
  movimientos: [],
  usuarios: [],
  roles: [],
  catalogoPermisos: [],
  auditoria: [],
  turnos: [],
  usuarioPwdId: null,
  chartCategorias: null
};

// =============================================================================
// INICIALIZACIÓN Y AUTENTICACIÓN VERIFICADA EN SERVIDOR
// =============================================================================
document.addEventListener('DOMContentLoaded', async () => {
  const hoy = new Date();
  const venceDefault = new Date(hoy.getTime() + 365 * 86400000).toISOString().slice(0, 10);
  const elVenc = document.getElementById('lote-vencimiento');
  if (elVenc) elVenc.value = venceDefault;

  const ocEsp = new Date(hoy.getTime() + 5 * 86400000).toISOString().slice(0, 10);
  const elOcEsp = document.getElementById('oc-fecha-esperada');
  if (elOcEsp) elOcEsp.value = ocEsp;

  try {
    const me = await apiFetch('../api/auth/me.php');
    if (me.authenticated && me.user) {
      const perms = me.user.permisos || [];
      if (me.user.rol === 'ADMIN' || perms.includes('admin_panel')) {
        await activarConsola(me.user);
        return;
      }
      mostrarErrorLogin('Su rol actual no tiene permiso para acceder a la Suite Administrativa.');
    }
  } catch (e) {}
});

function autoFillAdminDemo() {
  document.getElementById('login-email').value = 'admin@farmacia.cl';
  document.getElementById('login-password').value = 'inacap2026';
  autenticarAdmin();
}

function mostrarErrorLogin(msg) {
  const el = document.getElementById('login-error');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function autenticarAdmin() {
  const email = (document.getElementById('login-email').value || '').trim();
  const password = document.getElementById('login-password').value || '';
  const btn = document.getElementById('btn-admin-login');
  document.getElementById('login-error')?.classList.add('hidden');

  if (btn) { btn.disabled = true; btn.textContent = 'Verificando...'; }
  try {
    const json = await apiFetch('../api/auth/login.php', {
      method: 'POST',
      body: { email, password }
    });
    const perms = json.user.permisos || [];
    if (json.user.rol !== 'ADMIN' && !perms.includes('admin_panel')) {
      mostrarErrorLogin(`Acceso denegado: el perfil ${json.user.rol_nombre} no tiene acceso a /admin.`);
      return;
    }
    await activarConsola(json.user);
    mostrarToastAdmin('Sesión gerencial iniciada correctamente.', 'success');
  } catch (err) {
    mostrarErrorLogin(err.message || 'Credenciales inválidas.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Desbloquear Consola Administrativa →'; }
  }
}

async function activarConsola(user) {
  ADMIN.user = user;
  document.getElementById('admin-login-overlay')?.classList.add('hidden');
  document.getElementById('admin-user-name').textContent = user.nombre;
  document.getElementById('admin-user-role').textContent = user.rol_nombre || user.rol;
  await sincronizarTodo();
}

async function cerrarSesionAdmin() {
  try { await apiFetch('../api/auth/logout.php', { method: 'POST' }); } catch (e) {}
  window.location.reload();
}

async function sincronizarTodo() {
  await Promise.allSettled([
    cargarKpisDesdeBD(),
    cargarProductosDesdeBD(),
    cargarLotesDesdeBD(),
    cargarProveedoresDesdeBD(),
    cargarOrdenesCompraDesdeBD(),
    cargarConveniosDesdeBD(),
    cargarMovimientosDesdeBD(),
    cargarRolesDesdeBD(),
    cargarUsuariosDesdeBD(),
    cargarAuditoriaDesdeBD(),
    cargarTurnosDesdeBD()
  ]);
}

// =============================================================================
// NAVEGACIÓN SIDEBAR
// =============================================================================
function toggleMobileSidebar() {
  document.getElementById('sidebar-admin')?.classList.toggle('-translate-x-full');
}

function cambiarSeccionAdmin(sec) {
  const secciones = ['dashboard', 'medicamentos', 'lotes', 'compras', 'convenios', 'movimientos', 'usuarios', 'roles', 'auditoria', 'turnos'];
  secciones.forEach(s => {
    document.getElementById('sec-' + s)?.classList.add('hidden');
    document.getElementById('nav-btn-' + s)?.classList.remove('active');
  });
  document.getElementById('sec-' + sec)?.classList.remove('hidden');
  document.getElementById('nav-btn-' + sec)?.classList.add('active');

  const titles = {
    dashboard: 'Dashboard Gerencial & Reportes',
    medicamentos: 'Catálogo de Productos e Insumos',
    lotes: 'Lotes FEFO & Alertas',
    compras: 'Órdenes de Compra & Proveedores',
    convenios: 'Convenios Isapres y Seguros',
    movimientos: 'Historial de Ventas DTE',
    usuarios: 'Gestión de Usuarios',
    roles: 'Roles y Permisos (RBAC)',
    auditoria: 'Auditoría Inmutable',
    turnos: 'Horarios & Calendarios'
  };
  const b = document.getElementById('active-breadcrumb');
  if (b) b.textContent = titles[sec] || sec;

  if (window.innerWidth < 768) {
    document.getElementById('sidebar-admin')?.classList.add('-translate-x-full');
  }
}

// =============================================================================
// 1. DASHBOARD & REPORTES PDF/EXCEL REALES (RFP-11 / RFP-12)
// =============================================================================
async function cargarKpisDesdeBD() {
  try {
    const json = await apiFetch('../api/dashboard/kpis.php');
    const k = json.kpis || {};
    document.getElementById('kpi-ventas-total').textContent = formatCLP(k.total_ingresos);
    document.getElementById('kpi-dte-breakdown').textContent = `${k.total_boletas || 0} Boletas · ${k.total_facturas || 0} Facturas`;
    document.getElementById('kpi-farmacos-activos').textContent = k.total_productos || 0;
    document.getElementById('kpi-stock-vitrina-sub').textContent = `Vitrina: ${(k.stock_vitrina || 0).toLocaleString('es-CL')} un.`;
    document.getElementById('kpi-stock-bodega').textContent = `${(k.stock_bodega || 0).toLocaleString('es-CL')} un.`;
    document.getElementById('kpi-alertas-sub').textContent = `${k.lotes_criticos_30 || 0} FEFO ≤30d · ${k.productos_stock_bajo || 0} stock bajo`;
    document.getElementById('kpi-oc-pendientes').textContent = `${k.oc_pendientes || 0} OC`;
    document.getElementById('kpi-recetas-sub').textContent = `${k.recetas_con_saldo || 0} recetas con saldo`;

    const tbody = document.getElementById('admin-top-productos-body');
    if (tbody) {
      tbody.innerHTML = (json.por_producto || []).map(p => `
        <tr>
          <td class="py-2 px-3 font-semibold">${escapeHtml(p.nombre)}<span class="block text-[10px] text-slate-400">${escapeHtml(p.categoria || '')}</span></td>
          <td class="py-2 px-3 text-center font-mono font-bold">${p.unidades_vendidas}</td>
          <td class="py-2 px-3 text-right font-mono font-bold">${formatCLP(p.monto_vendido)}</td>
          <td class="py-2 px-3 text-right font-mono font-bold text-emerald-700">${formatCLP(p.margen_estimado)}</td>
        </tr>
      `).join('');
    }

    const canvas = document.getElementById('chart-admin-categorias');
    if (canvas && window.Chart) {
      if (ADMIN.chartCategorias) ADMIN.chartCategorias.destroy();
      const cats = json.por_categoria || [];
      ADMIN.chartCategorias = new window.Chart(canvas, {
        type: 'bar',
        data: {
          labels: cats.map(c => c.categoria),
          datasets: [{
            label: 'Ventas CLP',
            data: cats.map(c => Number(c.monto_vendido || 0)),
            backgroundColor: '#059669',
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true } }
        }
      });
    }
  } catch (err) {
    console.warn('KPIs:', err.message);
  }
}

async function descargarReporteAdmin(tipo, formato) {
  try {
    const report = await apiFetch(`../api/reports/data.php?tipo=${encodeURIComponent(tipo)}`);
    if (formato === 'pdf') {
      exportarReportePDF(report, `FarmaRed_Admin_${tipo}`);
      mostrarToastAdmin(`📄 PDF generado: ${report.titulo}`, 'success');
    } else {
      exportarReporteExcel(report, `FarmaRed_Admin_${tipo}`);
      mostrarToastAdmin(`📊 Excel (.xlsx) generado: ${report.titulo}`, 'success');
    }
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

// =============================================================================
// 2. PRODUCTOS E INSUMOS (RFP-03)
// =============================================================================
async function cargarProductosDesdeBD() {
  try {
    const json = await apiFetch('../api/products/list.php');
    ADMIN.productos = json.data || [];
    ADMIN.categorias = json.categorias || [];
    renderCrudMedicamentos();
    poblarSelectsProductosYCategorias();
  } catch (err) {
    console.warn('Productos:', err.message);
  }
}

function poblarSelectsProductosYCategorias() {
  const selCat = document.getElementById('med-categoria');
  if (selCat) {
    selCat.innerHTML = ADMIN.categorias.map(c => `<option value="${c.id}">${escapeHtml(c.nombre)} (${c.tipo})</option>`).join('');
  }
  const prodOpts = ADMIN.productos.map(p => `<option value="${p.id}">${escapeHtml(p.nombre)} (${escapeHtml(p.codigo_isp)})</option>`).join('');
  const selLote = document.getElementById('lote-producto-select');
  if (selLote) selLote.innerHTML = prodOpts;
  const selOc = document.getElementById('oc-producto');
  if (selOc) selOc.innerHTML = prodOpts;
}

function renderCrudMedicamentos() {
  const tbody = document.getElementById('crud-medicamentos-body');
  if (!tbody) return;
  tbody.innerHTML = ADMIN.productos.map(p => {
    const cond = Number(p.es_controlado) === 1
      ? `<span class="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-bold text-[10px]">${p.tipo_controlado}</span>`
      : (Number(p.requiere_receta) === 1
        ? '<span class="px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-bold text-[10px]">Receta Simple</span>'
        : '<span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">Venta Directa</span>');

    return `
      <tr class="hover:bg-slate-50">
        <td class="py-3 px-4">
          <div class="font-mono font-bold text-slate-800">${escapeHtml(p.codigo_isp)}</div>
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${escapeHtml(p.tipo_producto)}</span>
        </td>
        <td class="py-3 px-4">
          <div class="font-extrabold text-slate-900">${escapeHtml(p.nombre)}</div>
          <div class="text-[10px] text-slate-500">${escapeHtml(p.laboratorio)} · EAN: ${escapeHtml(p.codigo_barra)}</div>
        </td>
        <td class="py-3 px-4 text-slate-600">${escapeHtml(p.categoria_nombre || '')}</td>
        <td class="py-3 px-4">${cond} ${Number(p.es_cenabast) === 1 ? `<div class="text-[10px] text-sky-700 font-bold mt-0.5">CENABAST ≤ ${formatCLP(p.precio_cenabast_max)}</div>` : ''}</td>
        <td class="py-3 px-4 text-right font-mono">
          <div class="text-[10px] text-slate-400">Costo: ${formatCLP(p.precio_costo)}</div>
          <div class="font-bold text-slate-900">${formatCLP(p.precio_venta)}</div>
        </td>
        <td class="py-3 px-4 text-center font-mono font-bold ${p.alerta_reposicion ? 'text-rose-600' : 'text-emerald-700'}">
          ${p.stock_total} / mín ${p.stock_minimo}
        </td>
        <td class="py-3 px-4 text-center">
          <div class="flex justify-center gap-1">
            <button type="button" onclick="editarMedicamento(${p.id})" class="px-2 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded font-bold cursor-pointer">Editar</button>
            <button type="button" onclick="eliminarMedicamento(${p.id})" class="px-2 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded font-bold cursor-pointer">Eliminar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function abrirModalNuevoMedicamento() {
  document.getElementById('med-id').value = '0';
  document.getElementById('modal-med-titulo').textContent = 'Registrar Nuevo Medicamento / Insumo';
  document.getElementById('med-tipo').value = 'MEDICAMENTO';
  document.getElementById('med-isp').value = 'F-' + Math.floor(10000 + Math.random() * 89999);
  document.getElementById('med-barra').value = '78000000' + Math.floor(1000 + Math.random() * 8999);
  document.getElementById('med-nombre').value = '';
  document.getElementById('med-principio').value = '';
  document.getElementById('med-lab').value = '';
  document.getElementById('med-costo').value = '0';
  document.getElementById('med-precio').value = '';
  document.getElementById('med-condicion').value = 'VENTA_DIRECTA';
  document.getElementById('med-stock-min').value = '10';
  document.getElementById('med-es-cenabast').checked = false;
  document.getElementById('box-cenabast-max').classList.add('hidden');
  document.getElementById('modal-medicamento').classList.remove('hidden');
}

function editarMedicamento(id) {
  const p = ADMIN.productos.find(x => Number(x.id) === Number(id));
  if (!p) return;
  document.getElementById('med-id').value = p.id;
  document.getElementById('modal-med-titulo').textContent = 'Editar: ' + p.nombre;
  document.getElementById('med-tipo').value = p.tipo_producto || 'MEDICAMENTO';
  document.getElementById('med-categoria').value = p.categoria_id || 1;
  document.getElementById('med-isp').value = p.codigo_isp;
  document.getElementById('med-barra').value = p.codigo_barra;
  document.getElementById('med-nombre').value = p.nombre;
  document.getElementById('med-principio').value = p.principio_activo || '';
  document.getElementById('med-lab').value = p.laboratorio || '';
  document.getElementById('med-costo').value = p.precio_costo || 0;
  document.getElementById('med-precio').value = p.precio_venta;
  document.getElementById('med-stock-min').value = p.stock_minimo || 10;

  let cond = 'VENTA_DIRECTA';
  if (p.tipo_controlado === 'ESTUPEFACIENTE') cond = 'RECETA_CHEQUE';
  else if (p.tipo_controlado === 'PSICOTROPICO' || Number(p.es_controlado) === 1) cond = 'RECETA_RETENIDA';
  else if (Number(p.requiere_receta) === 1) cond = 'RECETA_SIMPLE';
  document.getElementById('med-condicion').value = cond;

  const isCena = Number(p.es_cenabast) === 1;
  document.getElementById('med-es-cenabast').checked = isCena;
  document.getElementById('box-cenabast-max').classList.toggle('hidden', !isCena);
  document.getElementById('med-cenabast-max').value = p.precio_cenabast_max || p.precio_venta;
  document.getElementById('modal-medicamento').classList.remove('hidden');
}

function cerrarModalMedicamento() {
  document.getElementById('modal-medicamento')?.classList.add('hidden');
}

function toggleCenabastInput(checked) {
  document.getElementById('box-cenabast-max')?.classList.toggle('hidden', !checked);
  if (checked && !document.getElementById('med-cenabast-max').value) {
    document.getElementById('med-cenabast-max').value = document.getElementById('med-precio').value;
  }
}

async function guardarMedicamento() {
  const esCenabast = document.getElementById('med-es-cenabast').checked;
  const payload = {
    id: parseInt(document.getElementById('med-id').value, 10) || 0,
    tipo_producto: document.getElementById('med-tipo').value,
    categoria_id: parseInt(document.getElementById('med-categoria').value, 10) || 1,
    codigo_isp: document.getElementById('med-isp').value.trim(),
    codigo_barra: document.getElementById('med-barra').value.trim(),
    nombre: document.getElementById('med-nombre').value.trim(),
    principio_activo: document.getElementById('med-principio').value.trim(),
    laboratorio: document.getElementById('med-lab').value.trim(),
    precio_costo: parseInt(document.getElementById('med-costo').value, 10) || 0,
    precio_venta: parseInt(document.getElementById('med-precio').value, 10) || 0,
    condicion: document.getElementById('med-condicion').value,
    stock_minimo: parseInt(document.getElementById('med-stock-min').value, 10) || 10,
    es_cenabast: esCenabast ? 1 : 0,
    precio_cenabast_max: esCenabast ? (parseInt(document.getElementById('med-cenabast-max').value, 10) || null) : null
  };

  try {
    const json = await apiFetch('../api/products/save.php', { method: 'POST', body: payload });
    mostrarToastAdmin(json.message, 'success');
    cerrarModalMedicamento();
    await Promise.allSettled([cargarProductosDesdeBD(), cargarLotesDesdeBD(), cargarKpisDesdeBD()]);
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

async function eliminarMedicamento(id) {
  if (!confirm('¿Confirmar eliminación o desactivación de este producto?')) return;
  try {
    const json = await apiFetch('../api/products/delete.php', { method: 'POST', body: { id } });
    mostrarToastAdmin(json.message, json.warning ? 'warning' : 'success');
    await Promise.allSettled([cargarProductosDesdeBD(), cargarLotesDesdeBD(), cargarKpisDesdeBD()]);
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

// =============================================================================
// 3. LOTES FEFO & ALERTAS DE REPOSICIÓN (RFP-04 / RFP-05)
// =============================================================================
async function cargarLotesDesdeBD() {
  try {
    const json = await apiFetch('../api/inventory/stock.php');
    ADMIN.lotes = json.data || [];
    ADMIN.alertasReposicion = json.alertas_reposicion || [];

    const box = document.getElementById('admin-alertas-reposicion-box');
    const list = document.getElementById('admin-alertas-reposicion-list');
    if (box && list) {
      if (ADMIN.alertasReposicion.length > 0) {
        box.classList.remove('hidden');
        list.innerHTML = ADMIN.alertasReposicion.map(a =>
          `<span class="px-2.5 py-1 rounded bg-rose-900/70 border border-rose-600 font-bold">${escapeHtml(a.nombre)}: ${a.stock_total} / mín. ${a.stock_minimo}</span>`
        ).join('');
      } else {
        box.classList.add('hidden');
      }
    }

    const tbody = document.getElementById('lotes-bodega-body');
    if (!tbody) return;
    tbody.innerHTML = ADMIN.lotes.map(l => {
      const dias = Number(l.dias_para_vencer);
      const badge = l.estado_fefo === 'VENCIDO'
        ? `<span class="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">⛔ VENCIDO</span>`
        : (l.estado_fefo === 'CRITICO_FEFO'
          ? `<span class="badge-fefo-critico text-[10px] px-2 py-0.5 rounded-full">🔴 ${dias}d</span>`
          : (l.estado_fefo === 'ALERTA_90'
            ? `<span class="badge-fefo-alerta text-[10px] px-2 py-0.5 rounded-full">🟡 ${dias}d</span>`
            : `<span class="badge-fefo-optimo text-[10px] px-2 py-0.5 rounded-full">🟢 ${dias}d</span>`));

      return `
        <tr class="hover:bg-slate-50">
          <td class="py-3 px-4 font-mono font-bold">${escapeHtml(l.codigo_isp)}</td>
          <td class="py-3 px-4 font-bold text-slate-900">${escapeHtml(l.producto_nombre)}</td>
          <td class="py-3 px-4 font-mono text-indigo-700 font-bold">${escapeHtml(l.numero_lote)}</td>
          <td class="py-3 px-4 font-mono">${escapeHtml(l.fecha_vencimiento)}</td>
          <td class="py-3 px-4 text-center">${badge}</td>
          <td class="py-3 px-4 text-center font-mono font-bold">${l.stock_bodega}</td>
          <td class="py-3 px-4 text-center font-mono font-bold text-emerald-700">${l.stock_vitrina}</td>
          <td class="py-3 px-4 text-center">
            <button type="button" onclick="transferirLoteAdmin(${l.id})" ${l.estado_fefo === 'VENCIDO' || Number(l.stock_bodega) <= 0 ? 'disabled' : ''} class="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 border border-slate-300 rounded-lg font-bold text-[11px] cursor-pointer disabled:opacity-40">+10 Vitrina</button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.warn('Lotes:', err.message);
  }
}

async function guardarNuevoLote() {
  const payload = {
    producto_id: parseInt(document.getElementById('lote-producto-select').value, 10),
    numero_lote: document.getElementById('lote-numero').value.trim(),
    fecha_vencimiento: document.getElementById('lote-vencimiento').value,
    stock_bodega: parseInt(document.getElementById('lote-cant-bodega').value, 10) || 0,
    stock_vitrina: 0
  };
  try {
    const json = await apiFetch('../api/inventory/save_lot.php', { method: 'POST', body: payload });
    mostrarToastAdmin(json.message, 'success');
    document.getElementById('lote-numero').value = '';
    await Promise.allSettled([cargarLotesDesdeBD(), cargarProductosDesdeBD(), cargarKpisDesdeBD()]);
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

async function transferirLoteAdmin(loteId) {
  try {
    const json = await apiFetch('../api/inventory/transfer.php', {
      method: 'POST',
      body: { lote_id: loteId, cantidad: 10 }
    });
    mostrarToastAdmin(json.message, 'success');
    await Promise.allSettled([cargarLotesDesdeBD(), cargarProductosDesdeBD(), cargarKpisDesdeBD()]);
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

// =============================================================================
// 4. ÓRDENES DE COMPRA & PROVEEDORES (RFP-04)
// =============================================================================
async function cargarProveedoresDesdeBD() {
  try {
    const json = await apiFetch('../api/suppliers/list.php');
    ADMIN.proveedores = json.data || [];
    const sel = document.getElementById('oc-proveedor');
    if (sel) {
      sel.innerHTML = ADMIN.proveedores.map(p => `<option value="${p.id}">${escapeHtml(p.razon_social)} (${escapeHtml(p.rut)})</option>`).join('');
    }
  } catch (err) {}
}

function abrirModalProveedor() { document.getElementById('modal-proveedor')?.classList.remove('hidden'); }
function cerrarModalProveedor() { document.getElementById('modal-proveedor')?.classList.add('hidden'); }

async function guardarProveedor() {
  const payload = {
    rut: document.getElementById('prov-rut').value.trim(),
    razon_social: document.getElementById('prov-razon').value.trim(),
    email: document.getElementById('prov-email').value.trim(),
    telefono: document.getElementById('prov-tel').value.trim()
  };
  if (!validarRutChile(payload.rut)) {
    mostrarToastAdmin('RUT de proveedor inválido (Módulo 11).', 'warning');
    return;
  }
  try {
    const json = await apiFetch('../api/suppliers/save.php', { method: 'POST', body: payload });
    mostrarToastAdmin(json.message, 'success');
    cerrarModalProveedor();
    await cargarProveedoresDesdeBD();
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

function agregarLineaOC() {
  const prodId = parseInt(document.getElementById('oc-producto').value, 10);
  const cantidad = parseInt(document.getElementById('oc-cantidad').value, 10) || 0;
  const precio_unitario = parseInt(document.getElementById('oc-precio').value, 10) || 0;
  const prod = ADMIN.productos.find(p => Number(p.id) === prodId);
  if (!prod || cantidad <= 0 || precio_unitario <= 0) return;

  ADMIN.ocBorrador.push({ producto_id: prodId, nombre: prod.nombre, cantidad, precio_unitario });
  renderBorradorOC();
}

function quitarLineaOC(idx) {
  ADMIN.ocBorrador.splice(idx, 1);
  renderBorradorOC();
}

function renderBorradorOC() {
  const el = document.getElementById('oc-borrador-items');
  if (!el) return;
  if (ADMIN.ocBorrador.length === 0) {
    el.innerHTML = '<span class="text-slate-400">Sin ítems agregados aún a la orden de compra.</span>';
    return;
  }
  let neto = 0;
  el.innerHTML = ADMIN.ocBorrador.map((it, idx) => {
    const sub = it.cantidad * it.precio_unitario;
    neto += sub;
    return `
      <div class="flex justify-between items-center bg-white px-3 py-1.5 rounded-lg border border-slate-200">
        <span><strong>${it.cantidad}x</strong> ${escapeHtml(it.nombre)} (${formatCLP(it.precio_unitario)} c/u)</span>
        <div class="flex items-center gap-3">
          <span class="font-mono font-bold">${formatCLP(sub)}</span>
          <button type="button" onclick="quitarLineaOC(${idx})" class="text-rose-600 font-bold cursor-pointer">✕</button>
        </div>
      </div>
    `;
  }).join('') + `<div class="text-right font-mono font-bold text-slate-800 pt-1">Neto: ${formatCLP(neto)} · IVA 19%: ${formatCLP(neto * 0.19)} · Total: ${formatCLP(neto * 1.19)}</div>`;
}

async function emitirOrdenCompra() {
  if (ADMIN.ocBorrador.length === 0) {
    mostrarToastAdmin('Agregue al menos un ítem a la orden de compra.', 'warning');
    return;
  }
  const payload = {
    proveedor_id: parseInt(document.getElementById('oc-proveedor').value, 10),
    fecha_esperada: document.getElementById('oc-fecha-esperada').value,
    observaciones: document.getElementById('oc-observaciones').value.trim(),
    items: ADMIN.ocBorrador
  };
  try {
    const json = await apiFetch('../api/purchase_orders/save.php', { method: 'POST', body: payload });
    mostrarToastAdmin(json.message, 'success');
    ADMIN.ocBorrador = [];
    document.getElementById('oc-observaciones').value = '';
    renderBorradorOC();
    await Promise.allSettled([cargarOrdenesCompraDesdeBD(), cargarKpisDesdeBD()]);
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

async function cargarOrdenesCompraDesdeBD() {
  try {
    const json = await apiFetch('../api/purchase_orders/list.php');
    ADMIN.ordenesCompra = json.data || [];
    const tbody = document.getElementById('oc-table-body');
    if (!tbody) return;
    tbody.innerHTML = ADMIN.ordenesCompra.map(oc => {
      const badge = oc.estado === 'RECIBIDA'
        ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Recibida</span>'
        : (oc.estado === 'EMITIDA'
          ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Emitida</span>'
          : '<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-bold">Cancelada</span>');
      const detStr = (oc.detalles || []).map(d => `${d.cantidad_solicitada}x ${d.producto_nombre}`).join(', ');
      return `
        <tr class="hover:bg-slate-50">
          <td class="py-3 px-4 font-mono font-bold text-indigo-700">${escapeHtml(oc.folio_oc)}</td>
          <td class="py-3 px-4"><strong>${escapeHtml(oc.proveedor_nombre)}</strong><div class="text-[10px] font-mono text-slate-400">${escapeHtml(oc.proveedor_rut)}</div></td>
          <td class="py-3 px-4 font-mono">${escapeHtml(oc.fecha_emision)}</td>
          <td class="py-3 px-4 text-slate-600 max-w-xs truncate" title="${escapeHtml(detStr)}">${escapeHtml(detStr)}</td>
          <td class="py-3 px-4 text-right font-mono font-bold">${formatCLP(oc.total)}</td>
          <td class="py-3 px-4 text-center">${badge}</td>
          <td class="py-3 px-4 text-center">
            ${oc.estado === 'EMITIDA' ? `
              <button type="button" onclick="recepcionarOC(${oc.id})" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-[10px] cursor-pointer">✓ Recepcionar</button>
              <button type="button" onclick="cancelarOC(${oc.id})" class="px-2 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded font-bold text-[10px] cursor-pointer">✕</button>
            ` : '<span class="text-slate-400 text-[10px]">Cerrada</span>'}
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {}
}

async function recepcionarOC(ocId) {
  if (!confirm('¿Confirmar recepción de mercadería e ingreso automático de lotes FEFO a Bodega Central?')) return;
  try {
    const json = await apiFetch('../api/purchase_orders/receive.php', {
      method: 'POST',
      body: { orden_compra_id: ocId }
    });
    mostrarToastAdmin(json.message, 'success');
    await Promise.allSettled([cargarOrdenesCompraDesdeBD(), cargarLotesDesdeBD(), cargarProductosDesdeBD(), cargarKpisDesdeBD()]);
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

async function cancelarOC(ocId) {
  if (!confirm('¿Cancelar esta Orden de Compra?')) return;
  try {
    const json = await apiFetch('../api/purchase_orders/save.php', { method: 'POST', body: { action: 'cancel', id: ocId } });
    mostrarToastAdmin(json.message, 'info');
    await Promise.allSettled([cargarOrdenesCompraDesdeBD(), cargarKpisDesdeBD()]);
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

// =============================================================================
// 5. CONVENIOS ISAPRES Y SEGUROS (RFP-08)
// =============================================================================
async function cargarConveniosDesdeBD() {
  try {
    const json = await apiFetch('../api/agreements/list.php');
    ADMIN.convenios = json.data || [];
    const tbody = document.getElementById('convenios-table-body');
    if (!tbody) return;
    tbody.innerHTML = ADMIN.convenios.map(c => `
      <tr class="hover:bg-slate-50">
        <td class="py-3 px-4 font-mono font-bold text-slate-700">${escapeHtml(c.codigo)}</td>
        <td class="py-3 px-4"><strong>${escapeHtml(c.nombre)}</strong><div class="text-[10px] text-slate-500">${escapeHtml(c.cobertura_detalle || '')}</div></td>
        <td class="py-3 px-4"><span class="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-bold text-[10px]">${escapeHtml(c.tipo)}</span></td>
        <td class="py-3 px-4 text-center font-mono font-black text-emerald-700">${Number(c.porcentaje_descuento)}%</td>
        <td class="py-3 px-4 text-right font-mono">${c.tope_monto ? formatCLP(c.tope_monto) : 'Sin tope'}</td>
        <td class="py-3 px-4 text-center">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${Number(c.activo) === 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${Number(c.activo) === 1 ? 'ACTIVO' : 'INACTIVO'}</span>
        </td>
        <td class="py-3 px-4 text-center">
          <button type="button" onclick="editarConvenio(${c.id})" class="px-2 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded font-bold cursor-pointer">Editar</button>
          <button type="button" onclick="toggleConvenio(${c.id})" class="px-2 py-1 bg-slate-100 text-slate-700 border border-slate-300 rounded font-bold cursor-pointer">${Number(c.activo) === 1 ? 'Desactivar' : 'Activar'}</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {}
}

function abrirModalConvenio() {
  document.getElementById('conv-id').value = '0';
  document.getElementById('modal-conv-titulo').textContent = 'Nuevo Convenio Isapre / Seguro';
  document.getElementById('conv-codigo').value = '';
  document.getElementById('conv-nombre').value = '';
  document.getElementById('conv-tipo').value = 'ISAPRE';
  document.getElementById('conv-pct').value = '25';
  document.getElementById('conv-tope').value = '';
  document.getElementById('conv-detalle').value = '';
  document.getElementById('modal-convenio').classList.remove('hidden');
}

function editarConvenio(id) {
  const c = ADMIN.convenios.find(x => Number(x.id) === Number(id));
  if (!c) return;
  document.getElementById('conv-id').value = c.id;
  document.getElementById('modal-conv-titulo').textContent = 'Editar Convenio: ' + c.nombre;
  document.getElementById('conv-codigo').value = c.codigo;
  document.getElementById('conv-nombre').value = c.nombre;
  document.getElementById('conv-tipo').value = c.tipo;
  document.getElementById('conv-pct').value = c.porcentaje_descuento;
  document.getElementById('conv-tope').value = c.tope_monto || '';
  document.getElementById('conv-detalle').value = c.cobertura_detalle || '';
  document.getElementById('modal-convenio').classList.remove('hidden');
}

function cerrarModalConvenio() { document.getElementById('modal-convenio')?.classList.add('hidden'); }

async function guardarConvenio() {
  const payload = {
    id: parseInt(document.getElementById('conv-id').value, 10) || 0,
    codigo: document.getElementById('conv-codigo').value.trim(),
    nombre: document.getElementById('conv-nombre').value.trim(),
    tipo: document.getElementById('conv-tipo').value,
    porcentaje_descuento: parseFloat(document.getElementById('conv-pct').value) || 0,
    tope_monto: document.getElementById('conv-tope').value ? parseInt(document.getElementById('conv-tope').value, 10) : null,
    cobertura_detalle: document.getElementById('conv-detalle').value.trim()
  };
  try {
    const json = await apiFetch('../api/agreements/save.php', { method: 'POST', body: payload });
    mostrarToastAdmin(json.message, 'success');
    cerrarModalConvenio();
    await cargarConveniosDesdeBD();
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

async function toggleConvenio(id) {
  try {
    const json = await apiFetch('../api/agreements/save.php', { method: 'POST', body: { action: 'toggle_status', id } });
    mostrarToastAdmin(json.message, 'info');
    await cargarConveniosDesdeBD();
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

// =============================================================================
// 6. HISTORIAL VENTAS DTE (RFP-06 / RFP-07)
// =============================================================================
async function cargarMovimientosDesdeBD() {
  const tipo = document.getElementById('filtro-dte-tipo')?.value || 'TODOS';
  try {
    const json = await apiFetch(`../api/movements/list.php?tipo_dte=${encodeURIComponent(tipo)}`);
    ADMIN.movimientos = json.data || [];
    const tbody = document.getElementById('movimientos-body');
    if (!tbody) return;
    tbody.innerHTML = ADMIN.movimientos.map(m => `
      <tr class="hover:bg-slate-50">
        <td class="py-3 px-4">
          <div class="font-mono font-bold text-emerald-700">#${m.folio_dte}</div>
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${Number(m.codigo_sii) === 33 ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700'}">${Number(m.codigo_sii) === 33 ? 'FACTURA 33' : 'BOLETA 39'}</span>
        </td>
        <td class="py-3 px-4 font-mono text-slate-600">${escapeHtml(m.fecha_hora)}</td>
        <td class="py-3 px-4">${escapeHtml(m.cajero_nombre || '')}</td>
        <td class="py-3 px-4"><strong>${escapeHtml(m.nombre_cliente)}</strong><div class="text-[10px] font-mono text-slate-400">${escapeHtml(m.rut_cliente)}</div></td>
        <td class="py-3 px-4 text-xs">${escapeHtml(m.convenio_salud)}${m.seguro_nombre ? ' + ' + escapeHtml(m.seguro_nombre) : ''}</td>
        <td class="py-3 px-4 text-right font-mono text-slate-500">${formatCLP(m.monto_neto)} / ${formatCLP(m.monto_iva)}</td>
        <td class="py-3 px-4 text-right font-mono font-black text-slate-900">${formatCLP(m.copago_total)}</td>
        <td class="py-3 px-4 text-center font-mono text-[10px] text-slate-500">${escapeHtml(String(m.timbre_ted_hash || '').slice(0, 14))}...</td>
      </tr>
    `).join('');
  } catch (err) {}
}

// =============================================================================
// 7. USUARIOS (RFP-01) Y ROLES/PERMISOS (RFP-02)
// =============================================================================
async function cargarRolesDesdeBD() {
  try {
    const json = await apiFetch('../api/roles/list.php');
    ADMIN.roles = json.data || [];
    ADMIN.catalogoPermisos = json.catalogo_permisos || [];

    const selRol = document.getElementById('usr-rol-id');
    if (selRol) {
      selRol.innerHTML = ADMIN.roles
        .filter(r => Number(r.activo) === 1)
        .map(r => `<option value="${r.id}">${escapeHtml(r.nombre)} (${escapeHtml(r.codigo)})</option>`)
        .join('');
    }
    renderRoles();
  } catch (err) {}
}

function renderRoles() {
  const grid = document.getElementById('roles-cards-grid');
  if (!grid) return;
  grid.innerHTML = ADMIN.roles.map(r => `
    <div class="kpi-dark-card flex flex-col justify-between gap-3">
      <div>
        <div class="flex justify-between items-start gap-2">
          <div>
            <span class="text-[10px] font-mono text-indigo-400 font-bold">${escapeHtml(r.codigo)}</span>
            <h3 class="text-base font-black text-white">${escapeHtml(r.nombre)}</h3>
          </div>
          <span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${Number(r.activo) === 1 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}">${r.total_usuarios} usuario(s)</span>
        </div>
        <p class="text-xs text-slate-400 mt-1">${escapeHtml(r.descripcion || '')}</p>
        <div class="flex flex-wrap gap-1 mt-3">
          ${(r.permisos || []).map(p => `<span class="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1b1e28] text-slate-300 border border-[#2b303c]">${escapeHtml(p)}</span>`).join('')}
        </div>
      </div>
      <div class="pt-3 border-t border-[#1e2128] flex justify-end">
        <button type="button" onclick="editarRol(${r.id})" class="px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/30 rounded-lg text-xs font-bold cursor-pointer">Editar Permisos</button>
      </div>
    </div>
  `).join('');
}

function renderPermisosCheckboxes(selected = []) {
  const box = document.getElementById('rol-permisos-checkboxes');
  if (!box) return;
  box.innerHTML = ADMIN.catalogoPermisos.map(p => `
    <label class="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
      <input type="checkbox" class="rol-perm-cb" value="${escapeHtml(p.key)}" ${selected.includes(p.key) ? 'checked' : ''}>
      <span>${escapeHtml(p.label)}</span>
    </label>
  `).join('');
}

function abrirModalRol() {
  document.getElementById('rol-id-hidden').value = '0';
  document.getElementById('modal-rol-titulo').textContent = 'Crear Nuevo Rol';
  document.getElementById('rol-codigo').value = '';
  document.getElementById('rol-codigo').disabled = false;
  document.getElementById('rol-nombre').value = '';
  document.getElementById('rol-descripcion').value = '';
  renderPermisosCheckboxes(['pos', 'turnos']);
  document.getElementById('modal-rol').classList.remove('hidden');
}

function editarRol(id) {
  const r = ADMIN.roles.find(x => Number(x.id) === Number(id));
  if (!r) return;
  document.getElementById('rol-id-hidden').value = r.id;
  document.getElementById('modal-rol-titulo').textContent = 'Editar Rol: ' + r.nombre;
  document.getElementById('rol-codigo').value = r.codigo;
  document.getElementById('rol-codigo').disabled = true;
  document.getElementById('rol-nombre').value = r.nombre;
  document.getElementById('rol-descripcion').value = r.descripcion || '';
  renderPermisosCheckboxes(r.permisos || []);
  document.getElementById('modal-rol').classList.remove('hidden');
}

function cerrarModalRol() { document.getElementById('modal-rol')?.classList.add('hidden'); }

async function guardarRol() {
  const permisos = Array.from(document.querySelectorAll('.rol-perm-cb:checked')).map(cb => cb.value);
  const payload = {
    id: parseInt(document.getElementById('rol-id-hidden').value, 10) || 0,
    codigo: document.getElementById('rol-codigo').value.trim(),
    nombre: document.getElementById('rol-nombre').value.trim(),
    descripcion: document.getElementById('rol-descripcion').value.trim(),
    permisos
  };
  try {
    const json = await apiFetch('../api/roles/save.php', { method: 'POST', body: payload });
    mostrarToastAdmin(json.message, 'success');
    cerrarModalRol();
    await cargarRolesDesdeBD();
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

async function cargarUsuariosDesdeBD() {
  try {
    const json = await apiFetch('../api/users/list.php');
    ADMIN.usuarios = json.data || [];
    const tbody = document.getElementById('usuarios-body');
    if (!tbody) return;
    tbody.innerHTML = ADMIN.usuarios.map(u => {
      const activo = Number(u.activo) === 1;
      return `
        <tr class="hover:bg-[#181a22]">
          <td class="py-3 px-4 font-bold text-white">${escapeHtml(u.nombre)}</td>
          <td class="py-3 px-4 font-mono">${escapeHtml(u.rut)}</td>
          <td class="py-3 px-4 font-mono text-slate-400">${escapeHtml(u.email)}</td>
          <td class="py-3 px-4"><span class="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold text-[10px]">${escapeHtml(u.rol_nombre || u.rol)}</span></td>
          <td class="py-3 px-4 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-black ${activo ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}">${activo ? 'ACTIVO' : 'INACTIVO'}</span></td>
          <td class="py-3 px-4 text-center">
            <div class="flex justify-center gap-1">
              <button type="button" onclick="abrirModalEditarUsuario(${u.id})" class="px-2 py-1 bg-indigo-500/20 text-indigo-300 rounded font-bold cursor-pointer">Editar</button>
              <button type="button" onclick="abrirModalCambiarPassword(${u.id})" class="px-2 py-1 bg-amber-500/20 text-amber-300 rounded font-bold cursor-pointer">Clave</button>
              <button type="button" onclick="toggleEstadoUsuario(${u.id})" class="px-2 py-1 ${activo ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'} rounded font-bold cursor-pointer">${activo ? 'Desactivar' : 'Activar'}</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {}
}

function abrirModalNuevoUsuario() {
  document.getElementById('usr-id-hidden').value = '0';
  document.getElementById('modal-usr-titulo').textContent = 'Registrar Nuevo Usuario';
  document.getElementById('usr-rut').value = '';
  document.getElementById('usr-nombre').value = '';
  document.getElementById('usr-email').value = '';
  document.getElementById('usr-pass').value = '';
  document.getElementById('modal-usuario').classList.remove('hidden');
}

function abrirModalEditarUsuario(id) {
  const u = ADMIN.usuarios.find(x => Number(x.id) === Number(id));
  if (!u) return;
  document.getElementById('usr-id-hidden').value = u.id;
  document.getElementById('modal-usr-titulo').textContent = 'Editar Usuario: ' + u.nombre;
  document.getElementById('usr-rut').value = u.rut;
  document.getElementById('usr-nombre').value = u.nombre;
  document.getElementById('usr-email').value = u.email;
  document.getElementById('usr-rol-id').value = u.rol_id;
  document.getElementById('usr-pass').value = '';
  document.getElementById('modal-usuario').classList.remove('hidden');
}

function cerrarModalUsuario() { document.getElementById('modal-usuario')?.classList.add('hidden'); }

async function guardarUsuarioAdmin() {
  const payload = {
    id: parseInt(document.getElementById('usr-id-hidden').value, 10) || 0,
    rut: document.getElementById('usr-rut').value.trim(),
    nombre: document.getElementById('usr-nombre').value.trim(),
    email: document.getElementById('usr-email').value.trim(),
    rol_id: parseInt(document.getElementById('usr-rol-id').value, 10),
    password: document.getElementById('usr-pass').value
  };
  if (!validarRutChile(payload.rut)) {
    mostrarToastAdmin('RUT de usuario inválido (Módulo 11).', 'warning');
    return;
  }
  try {
    const json = await apiFetch('../api/users/save.php', { method: 'POST', body: payload });
    mostrarToastAdmin(json.message, 'success');
    cerrarModalUsuario();
    await Promise.allSettled([cargarUsuariosDesdeBD(), cargarRolesDesdeBD()]);
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

async function toggleEstadoUsuario(id) {
  try {
    const json = await apiFetch('../api/users/save.php', {
      method: 'POST',
      body: { action: 'toggle_status', id }
    });
    mostrarToastAdmin(json.message, 'info');
    await cargarUsuariosDesdeBD();
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

function abrirModalCambiarPassword(id) {
  const u = ADMIN.usuarios.find(x => Number(x.id) === Number(id));
  if (!u) return;
  ADMIN.usuarioPwdId = u.id;
  document.getElementById('modal-pwd-user-name').textContent = `${u.nombre} (${u.email})`;
  document.getElementById('admin-new-user-pass1').value = '';
  document.getElementById('admin-new-user-pass2').value = '';
  document.getElementById('modal-cambiar-password').classList.remove('hidden');
}

function cerrarModalCambiarPassword() {
  document.getElementById('modal-cambiar-password')?.classList.add('hidden');
  ADMIN.usuarioPwdId = null;
}

async function guardarCambioPasswordAdmin() {
  const p1 = document.getElementById('admin-new-user-pass1').value;
  const p2 = document.getElementById('admin-new-user-pass2').value;
  if (p1.length < 6 || p1 !== p2) {
    mostrarToastAdmin('Las contraseñas deben coincidir y tener mínimo 6 caracteres.', 'warning');
    return;
  }
  try {
    const json = await apiFetch('../api/users/change_password.php', {
      method: 'POST',
      body: { user_id: ADMIN.usuarioPwdId, new_password: p1 }
    });
    mostrarToastAdmin(json.message, 'success');
    cerrarModalCambiarPassword();
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

// =============================================================================
// 8. AUDITORÍA INMUTABLE & TURNOS
// =============================================================================
async function cargarAuditoriaDesdeBD() {
  const modulo = document.getElementById('filtro-audit-modulo')?.value || 'TODOS';
  try {
    const json = await apiFetch(`../api/audit/list.php?modulo=${encodeURIComponent(modulo)}`);
    ADMIN.auditoria = json.data || [];
    const tbody = document.getElementById('auditoria-body');
    if (!tbody) return;
    tbody.innerHTML = ADMIN.auditoria.map(a => `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-4 font-mono text-slate-400">#${a.id}</td>
        <td class="py-2.5 px-4 font-mono whitespace-nowrap">${escapeHtml(a.fecha_hora)}</td>
        <td class="py-2.5 px-4"><strong>${escapeHtml(a.nombre_usuario)}</strong><div class="text-[10px] font-mono text-slate-400">${escapeHtml(a.rol)}</div></td>
        <td class="py-2.5 px-4 font-mono font-bold text-indigo-700 text-[11px]">${escapeHtml(a.accion)}</td>
        <td class="py-2.5 px-4 font-mono text-[11px]">${escapeHtml(a.modulo)}</td>
        <td class="py-2.5 px-4 text-slate-700">${escapeHtml(a.detalles)}</td>
        <td class="py-2.5 px-4 font-mono text-[10px] text-slate-400">${escapeHtml(a.ip_origen)}</td>
      </tr>
    `).join('');
  } catch (err) {}
}

function exportarAuditoriaPDF() {
  exportarReportePDF({
    titulo: 'Registro Inmutable de Auditoria de Operaciones',
    generado_por: ADMIN.user?.nombre || 'Admin',
    columnas: ['id', 'fecha_hora', 'nombre_usuario', 'rol', 'accion', 'modulo', 'detalles', 'ip_origen'],
    data: ADMIN.auditoria
  }, 'FarmaRed_Auditoria');
}

function exportarAuditoriaExcel() {
  exportarReporteExcel({
    titulo: 'Registro Inmutable de Auditoria de Operaciones',
    generado_por: ADMIN.user?.nombre || 'Admin',
    data: ADMIN.auditoria
  }, 'FarmaRed_Auditoria');
}

async function cargarTurnosDesdeBD() {
  try {
    const json = await apiFetch('../api/schedules/list.php');
    ADMIN.turnos = json.data || [];
    const cont = document.getElementById('turnos-cards-container');
    if (!cont) return;
    cont.innerHTML = ADMIN.turnos.map(t => {
      const startIso = String(t.fecha_inicio || '').replace(' ', 'T').replace(/[-:]/g, '');
      const endIso = String(t.fecha_fin || '').replace(' ', 'T').replace(/[-:]/g, '');
      const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(t.titulo)}&dates=${startIso}/${endIso}`;
      return `
        <div class="bg-white text-slate-900 p-4 rounded-2xl space-y-2">
          <div class="flex justify-between items-center text-[10px]">
            <span class="font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">${escapeHtml(t.trabajador_nombre)}</span>
            <span class="font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">${escapeHtml(t.estado_asistencia)}</span>
          </div>
          <h4 class="font-extrabold text-sm">${escapeHtml(t.titulo)}</h4>
          <p class="text-xs font-mono text-slate-600">${escapeHtml(t.fecha_inicio)}</p>
          <div class="flex gap-2 pt-2 border-t text-xs">
            <a href="${gcal}" target="_blank" class="flex-1 py-1.5 text-center border rounded-lg font-bold">Google Cal</a>
            <a href="../api/schedules/ical.php?turno_id=${t.id}" target="_blank" class="flex-1 py-1.5 text-center bg-slate-900 text-white rounded-lg font-bold">Apple .ics</a>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {}
}

async function marcarAsistenciaAdmin(action) {
  try {
    const json = await apiFetch('../api/schedules/save.php', { method: 'POST', body: { action } });
    mostrarToastAdmin(json.message, 'success');
    await cargarTurnosDesdeBD();
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

// =============================================================================
// RECUPERACIÓN Y TOASTS
// =============================================================================
function mostrarVistaLogin() {
  document.getElementById('view-login')?.classList.remove('hidden');
  document.getElementById('view-recuperar')?.classList.add('hidden');
}

function mostrarVistaRecuperar() {
  document.getElementById('view-login')?.classList.add('hidden');
  document.getElementById('view-recuperar')?.classList.remove('hidden');
}

async function solicitarEnlaceRecuperacion() {
  const email = document.getElementById('rec-email').value.trim();
  try {
    const json = await apiFetch('../api/auth/recover.php', { method: 'POST', body: { action: 'request_link', email } });
    document.getElementById('rec-reset-step')?.classList.remove('hidden');
    mostrarToastAdmin(json.message, 'success');
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

async function restablecerPasswordConEnlace() {
  const email = document.getElementById('rec-email').value.trim();
  const token = document.getElementById('restablecer-token').value.trim();
  const nueva_password = document.getElementById('restablecer-pass1').value;
  try {
    const json = await apiFetch('../api/auth/recover.php', { method: 'POST', body: { action: 'reset_with_token', email, token, nueva_password } });
    mostrarToastAdmin(json.message, 'success');
    mostrarVistaLogin();
  } catch (err) {
    mostrarToastAdmin(err.message, 'warning');
  }
}

function mostrarToastAdmin(msg, tipo = 'info') {
  const c = document.getElementById('admin-toast-container');
  if (!c) return;
  const t = document.createElement('div');
  t.className = `pointer-events-auto p-3.5 rounded-2xl shadow-xl border text-xs font-bold ${
    tipo === 'success' ? 'bg-emerald-950 text-emerald-100 border-emerald-700' :
    tipo === 'warning' ? 'bg-amber-950 text-amber-100 border-amber-700' : 'bg-slate-900 text-white border-slate-700'
  }`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}
