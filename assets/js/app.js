/**
 * FARMARED CHILE - CONTROLADOR OPERATIVO POS, RECETAS, FEFO, CONTROLADOS ISP, DASHBOARD Y REPORTES
 * 100% conectado a APIs PHP/MySQL con sesiones seguras y RBAC validado en servidor
 */

const {
  escapeHtml,
  formatCLP,
  validarRutChile,
  formatearRutChile,
  apiFetch,
  exportarReportePDF,
  exportarReporteExcel,
  exportarDtePDF
} = window.FarmaCommon;

const STATE = {
  user: null,
  productos: [],
  lotes: [],
  alertasReposicion: [],
  convenios: [],
  recetas: [],
  controlados: [],
  turnos: [],
  cart: [],
  tipoDte: 'BOLETA_ELECTRONICA',
  metodoPago: 'TARJETA_DEBITO',
  filtroTipo: 'TODOS',
  filtroBusqueda: '',
  ultimoDte: null,
  chartCategorias: null
};

const TAB_PERMISSIONS = {
  pos: ['pos', 'facturacion'],
  recetas: ['recetas', 'pos'],
  inventario: ['inventario', 'lotes'],
  controlados: ['controlados', 'visar_controlados'],
  dashboard: ['dashboard', 'reportes'],
  turnos_pos: ['turnos']
};

function tienePermiso(permList) {
  if (!STATE.user) return false;
  if (STATE.user.rol === 'ADMIN') return true;
  const userPerms = STATE.user.permisos || [];
  return permList.some(p => userPerms.includes(p));
}

// =============================================================================
// INICIALIZACIÓN Y SESIÓN VERIFICADA EN SERVIDOR
// =============================================================================
document.addEventListener('DOMContentLoaded', async () => {
  actualizarReloj();
  setInterval(actualizarReloj, 1000);

  const hoy = new Date().toISOString().slice(0, 10);
  const elRecEmision = document.getElementById('rec-emision');
  if (elRecEmision) elRecEmision.value = hoy;

  document.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
      e.preventDefault();
      document.getElementById('search-input')?.focus();
    } else if (e.key === 'F12') {
      e.preventDefault();
      if (!document.getElementById('view-pos').classList.contains('hidden')) procesarVenta();
    } else if (e.key === 'Escape') {
      cerrarModalBoleta();
      cerrarModalTransferencia();
      cerrarModalReceta();
    }
  });

  await verificarSesionServidor();
});

function actualizarReloj() {
  const el = document.getElementById('live-clock');
  if (el) el.textContent = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' hrs';
}

async function verificarSesionServidor() {
  try {
    const json = await apiFetch('api/auth/me.php');
    if (json.authenticated && json.user) {
      iniciarInterfazConUsuario(json.user);
      setBackendStatus(true, 'MySQL + Sesión Segura Activa');
      return;
    }
  } catch (err) {
    if (err.status === 401) {
      setBackendStatus(true, 'Servidor PHP/MySQL Conectado');
    } else {
      setBackendStatus(false, 'Servidor PHP/MySQL no disponible');
    }
  }
  document.getElementById('saas-login-overlay')?.classList.remove('hidden');
}

function setBackendStatus(ok, texto) {
  const txt = document.getElementById('backend-status-text');
  const box = document.getElementById('backend-status');
  if (txt) txt.textContent = texto;
  if (box) {
    box.className = ok
      ? 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full font-medium bg-emerald-50 text-emerald-800 border border-emerald-200'
      : 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full font-medium bg-rose-50 text-rose-800 border border-rose-200';
  }
}

function autoFillDemoLogin(email) {
  document.getElementById('login-username').value = email;
  document.getElementById('login-password').value = 'inacap2026';
  ejecutarLoginSaaS();
}

async function ejecutarLoginSaaS() {
  const email = (document.getElementById('login-username').value || '').trim();
  const password = document.getElementById('login-password').value || '';
  const flashBox = document.getElementById('login-flash-message');
  const flashText = document.getElementById('login-flash-text');
  const btn = document.getElementById('btn-login-submit');

  if (!email || !password) {
    mostrarToast('Ingrese correo y contraseña.', 'warning');
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = 'Verificando credenciales...'; }
  try {
    const json = await apiFetch('api/auth/login.php', {
      method: 'POST',
      body: { email, password }
    });
    iniciarInterfazConUsuario(json.user);
    mostrarToast(`Bienvenido(a) ${json.user.nombre} (${json.user.rol_nombre})`, 'success');
  } catch (err) {
    if (flashBox && flashText) {
      flashBox.className = 'mb-5 p-2.5 px-4 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold text-center flex items-center justify-center gap-2';
      flashText.textContent = err.message || 'Credenciales incorrectas.';
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Iniciar Sesión Verificada (PHP / bcrypt)'; }
  }
}

async function cerrarSesionSaaS() {
  try {
    await apiFetch('api/auth/logout.php', { method: 'POST' });
  } catch (e) {}
  STATE.user = null;
  STATE.cart = [];
  document.getElementById('saas-login-overlay')?.classList.remove('hidden');
  document.getElementById('login-flash-text').textContent = 'Sesión cerrada de forma segura.';
}

async function iniciarInterfazConUsuario(user) {
  STATE.user = user;
  document.getElementById('saas-login-overlay')?.classList.add('hidden');
  document.getElementById('current-user-name').textContent = user.nombre;
  const badge = document.getElementById('current-user-role-badge');
  badge.textContent = user.rol_nombre || user.rol;
  badge.className = 'px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200 inline-block';

  const adminLink = document.getElementById('btn-admin-suite-link');
  if (adminLink) {
    adminLink.classList.toggle('hidden', !tienePermiso(['admin_panel']));
  }

  // Actualizar candados visuales de pestañas según permisos reales del rol
  let firstAllowed = 'turnos_pos';
  Object.keys(TAB_PERMISSIONS).forEach(tab => {
    const ok = tienePermiso(TAB_PERMISSIONS[tab]);
    const lock = document.getElementById('rbac-lock-' + tab);
    const btn = document.getElementById('tab-btn-' + tab);
    if (lock) lock.classList.toggle('hidden', ok);
    if (btn) btn.classList.toggle('opacity-45', !ok);
    if (ok && firstAllowed === 'turnos_pos' && tab !== 'turnos_pos') {
      firstAllowed = tab;
    }
  });

  await cargarDatosIniciales();

  const urlTab = new URLSearchParams(window.location.search).get('tab');
  if (urlTab && TAB_PERMISSIONS[urlTab] && tienePermiso(TAB_PERMISSIONS[urlTab])) {
    switchTab(urlTab, true);
  } else {
    switchTab(firstAllowed, true);
  }
}

async function cargarDatosIniciales() {
  const tareas = [cargarCatalogoDesdeBD(), cargarConveniosDesdeBD(), cargarTurnosDesdeBDPOS()];
  if (tienePermiso(TAB_PERMISSIONS.recetas)) tareas.push(cargarRecetasDesdeBD());
  if (tienePermiso(TAB_PERMISSIONS.inventario)) tareas.push(cargarInventarioDesdeBD());
  if (tienePermiso(TAB_PERMISSIONS.controlados)) tareas.push(cargarControladosDesdeBD());
  if (tienePermiso(TAB_PERMISSIONS.dashboard)) tareas.push(cargarDashboardDesdeBD());
  await Promise.allSettled(tareas);
}

// =============================================================================
// NAVEGACIÓN RBAC
// =============================================================================
function switchTab(tabId, force = false) {
  if (!force && !tienePermiso(TAB_PERMISSIONS[tabId] || [])) {
    const just = document.getElementById('rbac-modal-justificacion');
    if (just) {
      just.textContent = `Su rol (${STATE.user?.rol_nombre || 'Sin rol'}) no posee permisos asignados para acceder al módulo '${tabId}'. Los permisos se validan tanto en interfaz como en cada endpoint PHP.`;
    }
    document.getElementById('modal-rbac-denegado')?.classList.remove('hidden');
    return;
  }

  Object.keys(TAB_PERMISSIONS).forEach(t => {
    document.getElementById('view-' + t)?.classList.add('hidden');
    const btn = document.getElementById('tab-btn-' + t);
    if (btn) btn.classList.remove('active');
  });

  document.getElementById('view-' + tabId)?.classList.remove('hidden');
  document.getElementById('tab-btn-' + tabId)?.classList.add('active');

  if (tabId === 'inventario') cargarInventarioDesdeBD();
  if (tabId === 'recetas') cargarRecetasDesdeBD();
  if (tabId === 'controlados') cargarControladosDesdeBD();
  if (tabId === 'dashboard') cargarDashboardDesdeBD();
  if (tabId === 'turnos_pos') cargarTurnosDesdeBDPOS();
}

function cerrarModalRBACDenegado() {
  document.getElementById('modal-rbac-denegado')?.classList.add('hidden');
}

// =============================================================================
// CARGA DE DATOS REALES DESDE APIs PHP
// =============================================================================
async function cargarCatalogoDesdeBD() {
  try {
    const json = await apiFetch('api/products/list.php');
    STATE.productos = json.data || [];
    renderCatalogo();
    poblarSelectProductosReceta();
    renderCarrito();
  } catch (err) {
    mostrarToast('Error cargando catálogo: ' + err.message, 'warning');
  }
}

async function cargarConveniosDesdeBD() {
  try {
    const json = await apiFetch('api/agreements/list.php?active=1');
    STATE.convenios = json.data || [];

    const selConv = document.getElementById('pos-convenio');
    const selSeg = document.getElementById('pos-seguro');
    if (selConv) {
      selConv.innerHTML = '<option value="">Particular (Sin Convenio)</option>';
      STATE.convenios
        .filter(c => c.tipo !== 'SEGURO_COMPLEMENTARIO')
        .forEach(c => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = `${c.nombre} (${Number(c.porcentaje_descuento)}%${c.tope_monto ? ' · Tope ' + formatCLP(c.tope_monto) : ''})`;
          selConv.appendChild(opt);
        });
    }
    if (selSeg) {
      selSeg.innerHTML = '<option value="">Sin Seguro Complementario</option>';
      STATE.convenios
        .filter(c => c.tipo === 'SEGURO_COMPLEMENTARIO')
        .forEach(c => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = `${c.nombre} (${Number(c.porcentaje_descuento)}%${c.tope_monto ? ' · Tope ' + formatCLP(c.tope_monto) : ''})`;
          selSeg.appendChild(opt);
        });
    }
  } catch (err) {
    console.warn('Convenios:', err.message);
  }
}

// =============================================================================
// POS: TIPO DTE, RUT, VALIDACIÓN DE COBERTURA Y CARRITO
// =============================================================================
function seleccionarTipoDTE(tipo) {
  STATE.tipoDte = tipo;
  const esFactura = tipo === 'FACTURA_ELECTRONICA';
  document.getElementById('pos-factura-fields')?.classList.toggle('hidden', !esFactura);

  const btnBol = document.getElementById('btn-dte-boleta');
  const btnFac = document.getElementById('btn-dte-factura');
  if (btnBol && btnFac) {
    btnBol.className = esFactura
      ? 'px-3 py-1 rounded-lg font-bold bg-slate-100 text-slate-700 border border-slate-300 cursor-pointer'
      : 'px-3 py-1 rounded-lg font-bold bg-slate-900 text-white cursor-pointer';
    btnFac.className = esFactura
      ? 'px-3 py-1 rounded-lg font-bold bg-indigo-700 text-white cursor-pointer'
      : 'px-3 py-1 rounded-lg font-bold bg-slate-100 text-slate-700 border border-slate-300 cursor-pointer';
  }
  const lbl = document.getElementById('lbl-tipo-doc-actual');
  if (lbl) lbl.textContent = esFactura ? 'Factura Electrónica (DTE 33)' : 'Boleta Electrónica (DTE 39)';
}

function actualizarIndicadorRutPOS() {
  const input = document.getElementById('pos-rut');
  const status = document.getElementById('pos-rut-status');
  if (!input || !status) return;
  const val = input.value.trim();
  if (!val) {
    status.textContent = 'Ingrese RUT';
    status.className = 'text-[10px] font-semibold text-slate-400 block mt-0.5';
    return;
  }
  if (validarRutChile(val)) {
    status.textContent = `✓ RUT válido (${formatearRutChile(val)})`;
    status.className = 'text-[10px] font-semibold text-emerald-700 block mt-0.5';
  } else {
    status.textContent = '✕ Dígito verificador inválido (Módulo 11)';
    status.className = 'text-[10px] font-semibold text-rose-600 block mt-0.5';
  }
}

async function validarCoberturaPOS() {
  const rut = (document.getElementById('pos-rut').value || '').trim();
  if (!validarRutChile(rut)) {
    mostrarToast('El RUT ingresado no supera la validación Módulo 11.', 'warning');
    return;
  }
  const convId = document.getElementById('pos-convenio').value || null;
  const segId = document.getElementById('pos-seguro').value || null;

  try {
    const json = await apiFetch('api/agreements/validate.php', {
      method: 'POST',
      body: { rut, convenio_id: convId, seguro_id: segId }
    });
    document.getElementById('pos-rut').value = json.rut_formateado;
    actualizarIndicadorRutPOS();

    if (json.paciente) {
      document.getElementById('pos-nombre').value = json.paciente.nombre;
      if (json.paciente.convenio_id && !convId) {
        document.getElementById('pos-convenio').value = String(json.paciente.convenio_id);
      }
      if (json.paciente.seguro_id && !segId) {
        document.getElementById('pos-seguro').value = String(json.paciente.seguro_id);
      }
    }

    // Poblar recetas activas del paciente en el selector del POS
    const selRec = document.getElementById('pos-receta-select');
    if (selRec && Array.isArray(json.recetas_activas)) {
      selRec.innerHTML = '<option value="">Sin receta seleccionada</option>';
      json.recetas_activas.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = `${r.folio} (${r.tipo_receta}) • Saldo: ${r.dosis_restante} • ${r.producto_nombre || 'General'}`;
        selRec.appendChild(opt);
      });
    }

    document.getElementById('pos-convenio-badge').textContent =
      json.mensaje + (json.recetas_activas?.length ? ` • ${json.recetas_activas.length} receta(s) activa(s) con saldo` : '');
    mostrarToast(json.mensaje, 'success');
    renderCarrito();
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

function filtrarTipoCatalogo(tipo, btnEl) {
  STATE.filtroTipo = tipo;
  document.querySelectorAll('.cat-pill').forEach(b => {
    b.classList.remove('active', 'bg-slate-900', 'text-white');
    if (!b.classList.contains('bg-rose-50') && !b.classList.contains('bg-sky-50')) {
      b.classList.add('bg-slate-100', 'text-slate-700');
    }
  });
  if (btnEl) {
    btnEl.classList.remove('bg-slate-100', 'text-slate-700');
    btnEl.classList.add('active', 'bg-slate-900', 'text-white');
  }
  renderCatalogo();
}

function filtrarCatalogo(q) {
  STATE.filtroBusqueda = (q || '').toLowerCase().trim();
  renderCatalogo();
}

function renderCatalogo() {
  const container = document.getElementById('catalog-grid');
  if (!container) return;
  container.innerHTML = '';

  const filtrados = STATE.productos.filter(p => {
    const matchTipo =
      STATE.filtroTipo === 'TODOS' ||
      (STATE.filtroTipo === 'MEDICAMENTO' && p.tipo_producto === 'MEDICAMENTO') ||
      (STATE.filtroTipo === 'INSUMO' && p.tipo_producto === 'INSUMO') ||
      (STATE.filtroTipo === 'CONTROLADO' && Number(p.es_controlado) === 1) ||
      (STATE.filtroTipo === 'CENABAST' && Number(p.es_cenabast) === 1);

    const q = STATE.filtroBusqueda;
    const matchSearch = !q ||
      (p.nombre || '').toLowerCase().includes(q) ||
      (p.principio_activo || '').toLowerCase().includes(q) ||
      (p.laboratorio || '').toLowerCase().includes(q) ||
      (p.codigo_barra || '').includes(q) ||
      (p.codigo_isp || '').toLowerCase().includes(q);

    return matchTipo && matchSearch;
  });

  if (filtrados.length === 0) {
    container.innerHTML = '<div class="col-span-2 py-8 text-center text-slate-400 bg-white rounded-2xl border border-dashed border-slate-300 text-xs">No se encontraron productos para el filtro seleccionado.</div>';
    return;
  }

  filtrados.forEach(p => {
    const stockTotal = Number(p.total_vitrina || 0) + Number(p.total_bodega || 0);
    let badgeCond = '<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">Venta Directa</span>';
    if (Number(p.es_controlado) === 1) {
      badgeCond = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">⚠️ ${p.tipo_controlado === 'ESTUPEFACIENTE' ? 'Receta Cheque (ISP)' : 'Receta Retenida (ISP)'}</span>`;
    } else if (Number(p.requiere_receta) === 1) {
      badgeCond = '<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">Receta Simple</span>';
    }

    const badgeTipo = p.tipo_producto === 'INSUMO'
      ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">Insumo</span>'
      : '';
    const badgeCena = Number(p.es_cenabast) === 1
      ? `<span class="badge-cenabast text-[10px] px-2 py-0.5 rounded">🏛️ CENABAST (${formatCLP(p.precio_cenabast_max || p.precio_venta)})</span>`
      : '';
    const badgeRepos = p.alerta_reposicion
      ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">Stock Bajo</span>'
      : '';

    const card = document.createElement('div');
    card.className = 'bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-400 transition-all flex flex-col justify-between';
    card.innerHTML = `
      <div>
        <div class="flex items-start justify-between gap-2 mb-1">
          <div>
            <h4 class="font-extrabold text-sm text-slate-900 leading-tight">${escapeHtml(p.nombre)}</h4>
            <p class="text-[11px] text-slate-500">${escapeHtml(p.laboratorio)} • ${escapeHtml(p.categoria_nombre || '')}</p>
          </div>
          <span class="text-[11px] font-mono text-slate-400 font-semibold">${escapeHtml(p.codigo_isp)}</span>
        </div>
        <p class="text-[11px] text-slate-600 mb-2">Principio: <em>${escapeHtml(p.principio_activo)}</em></p>
        <div class="flex flex-wrap gap-1 mb-3">${badgeCond}${badgeTipo}${badgeCena}${badgeRepos}</div>
      </div>
      <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between">
        <div>
          <span class="text-base font-black font-mono text-slate-900">${formatCLP(p.precio_venta)}</span>
          <span class="text-[10px] text-slate-500 block">Vitrina: <strong class="text-emerald-700">${Number(p.total_vitrina)}</strong> · Bodega: <strong>${Number(p.total_bodega)}</strong></span>
        </div>
        <button type="button" onclick="agregarAlCarro(${p.id})" ${stockTotal <= 0 ? 'disabled' : ''} class="px-3.5 py-2 ${stockTotal <= 0 ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'} rounded-xl text-xs font-extrabold">
          ${stockTotal <= 0 ? 'Sin Stock' : '+ Agregar'}
        </button>
      </div>
    `;
    container.appendChild(card);
  });
}

function agregarAlCarro(prodId) {
  const prod = STATE.productos.find(p => Number(p.id) === Number(prodId));
  if (!prod) return;
  const maxDisp = Number(prod.total_vitrina || 0) + Number(prod.total_bodega || 0);
  const existing = STATE.cart.find(c => c.producto_id === Number(prodId));
  if (existing) {
    if (existing.cantidad >= maxDisp) {
      mostrarToast(`Stock vigente máximo alcanzado (${maxDisp} un.)`, 'warning');
      return;
    }
    existing.cantidad++;
  } else {
    if (maxDisp <= 0) {
      mostrarToast('Producto sin stock vigente disponible.', 'warning');
      return;
    }
    STATE.cart.push({ producto_id: Number(prodId), cantidad: 1 });
  }
  renderCarrito();
}

function cambiarCantidad(prodId, delta) {
  const item = STATE.cart.find(c => c.producto_id === Number(prodId));
  if (!item) return;
  const prod = STATE.productos.find(p => Number(p.id) === Number(prodId));
  const maxDisp = prod ? (Number(prod.total_vitrina || 0) + Number(prod.total_bodega || 0)) : 999;

  item.cantidad += delta;
  if (item.cantidad <= 0) {
    STATE.cart = STATE.cart.filter(c => c.producto_id !== Number(prodId));
  } else if (item.cantidad > maxDisp) {
    item.cantidad = maxDisp;
    mostrarToast(`Stock máximo vigente: ${maxDisp} un.`, 'warning');
  }
  renderCarrito();
}

function limpiarCarrito() {
  STATE.cart = [];
  renderCarrito();
}

function renderCarrito() {
  const container = document.getElementById('cart-items-container');
  if (!container) return;
  container.innerHTML = '';

  let subtotalBruto = 0;
  let ahorroCenabast = 0;
  let subtotalPostCenabast = 0;

  if (STATE.cart.length === 0) {
    container.innerHTML = '<div class="py-10 text-center text-slate-400 text-xs">Ticket vacío. Seleccione productos del catálogo.</div>';
  } else {
    STATE.cart.forEach(item => {
      const p = STATE.productos.find(x => Number(x.id) === item.producto_id);
      if (!p) return;
      const pLista = Number(p.precio_venta);
      let pEfectivo = pLista;
      if (Number(p.es_cenabast) === 1 && p.precio_cenabast_max && pLista > Number(p.precio_cenabast_max)) {
        ahorroCenabast += (pLista - Number(p.precio_cenabast_max)) * item.cantidad;
        pEfectivo = Number(p.precio_cenabast_max);
      }
      subtotalBruto += pLista * item.cantidad;
      subtotalPostCenabast += pEfectivo * item.cantidad;

      const div = document.createElement('div');
      div.className = 'p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs gap-2';
      div.innerHTML = `
        <div class="flex-1 min-w-0">
          <div class="font-bold text-slate-800 truncate">${escapeHtml(p.nombre)}</div>
          <div class="text-[10px] text-slate-500 font-mono">${formatCLP(pEfectivo)} c/u ${Number(p.es_controlado) === 1 ? '· <strong class="text-rose-700">ISP</strong>' : ''}</div>
        </div>
        <div class="flex items-center gap-1">
          <button type="button" onclick="cambiarCantidad(${p.id}, -1)" class="w-6 h-6 rounded bg-white border border-slate-300 font-bold cursor-pointer">-</button>
          <span class="w-6 text-center font-mono font-bold">${item.cantidad}</span>
          <button type="button" onclick="cambiarCantidad(${p.id}, 1)" class="w-6 h-6 rounded bg-white border border-slate-300 font-bold cursor-pointer">+</button>
        </div>
        <div class="text-right font-mono font-bold text-slate-900">${formatCLP(pEfectivo * item.cantidad)}</div>
      `;
      container.appendChild(div);
    });
  }

  const descComPct = Math.max(0, Math.min(50, parseFloat(document.getElementById('pos-desc-comercial')?.value || '0') || 0));
  const descComercial = Math.round(subtotalPostCenabast * (descComPct / 100));
  const baseTrasCom = Math.max(0, subtotalPostCenabast - descComercial);

  const convId = document.getElementById('pos-convenio')?.value || '';
  const convObj = STATE.convenios.find(c => String(c.id) === String(convId));
  let descIsapre = 0;
  if (convObj) {
    descIsapre = Math.round(baseTrasCom * (Number(convObj.porcentaje_descuento) / 100));
    if (convObj.tope_monto) descIsapre = Math.min(descIsapre, Number(convObj.tope_monto));
    descIsapre = Math.min(baseTrasCom, descIsapre);
  }
  const baseTrasIsapre = Math.max(0, baseTrasCom - descIsapre);

  const segId = document.getElementById('pos-seguro')?.value || '';
  const segObj = STATE.convenios.find(c => String(c.id) === String(segId));
  let descSeguro = 0;
  if (segObj) {
    descSeguro = Math.round(baseTrasIsapre * (Number(segObj.porcentaje_descuento) / 100));
    if (segObj.tope_monto) descSeguro = Math.min(descSeguro, Number(segObj.tope_monto));
    descSeguro = Math.min(baseTrasIsapre, descSeguro);
  }

  const totalPagar = Math.max(0, baseTrasIsapre - descSeguro);

  document.getElementById('lbl-subtotal-bruto').textContent = formatCLP(subtotalBruto);
  document.getElementById('lbl-ahorro-cenabast').textContent = '-' + formatCLP(ahorroCenabast);
  document.getElementById('lbl-descuento-comercial').textContent = '-' + formatCLP(descComercial);
  document.getElementById('lbl-descuento-convenio').textContent = '-' + formatCLP(descIsapre);
  document.getElementById('lbl-descuento-seguro').textContent = '-' + formatCLP(descSeguro);
  document.getElementById('lbl-total-neto').textContent = formatCLP(totalPagar);
  calcularVuelto();
}

function setMetodoPago(metodo) {
  STATE.metodoPago = metodo;
  ['TARJETA_DEBITO', 'TARJETA_CREDITO', 'EFECTIVO', 'TRANSFERENCIA'].forEach(m => {
    const btn = document.getElementById('pay-btn-' + m);
    if (!btn) return;
    btn.className = (m === metodo)
      ? 'pay-method-btn p-2 rounded-xl border font-bold text-[11px] bg-slate-900 text-white border-slate-900 cursor-pointer'
      : 'pay-method-btn p-2 rounded-xl border font-bold text-[11px] bg-white text-slate-700 border-slate-300 cursor-pointer';
  });
  document.getElementById('cash-calculator')?.classList.toggle('hidden', metodo !== 'EFECTIVO');
}

function calcularVuelto() {
  const totalTxt = (document.getElementById('lbl-total-neto')?.textContent || '0').replace(/[^0-9]/g, '');
  const total = parseInt(totalTxt, 10) || 0;
  const recibido = parseInt(document.getElementById('cash-received')?.value || '0', 10) || 0;
  const el = document.getElementById('cash-change');
  if (el) el.textContent = formatCLP(Math.max(0, recibido - total));
}

async function procesarVenta() {
  if (STATE.cart.length === 0) {
    mostrarToast('Agregue al menos un producto al ticket.', 'warning');
    return;
  }

  const rut = (document.getElementById('pos-rut').value || '').trim();
  const nombre = (document.getElementById('pos-nombre').value || '').trim();
  if (!validarRutChile(rut)) {
    mostrarToast('RUT del cliente inválido según Módulo 11.', 'warning');
    return;
  }

  const payload = {
    items: STATE.cart,
    tipo_dte: STATE.tipoDte,
    rut_cliente: rut,
    nombre_cliente: nombre || 'Cliente Mostrador',
    receptor_razon_social: STATE.tipoDte === 'FACTURA_ELECTRONICA' ? nombre : null,
    receptor_giro: STATE.tipoDte === 'FACTURA_ELECTRONICA' ? document.getElementById('pos-factura-giro').value.trim() : null,
    receptor_direccion: STATE.tipoDte === 'FACTURA_ELECTRONICA' ? document.getElementById('pos-factura-direccion').value.trim() : null,
    convenio_id: document.getElementById('pos-convenio').value || null,
    seguro_id: document.getElementById('pos-seguro').value || null,
    descuento_comercial_pct: parseFloat(document.getElementById('pos-desc-comercial').value || '0') || 0,
    receta_id: document.getElementById('pos-receta-select').value || null,
    metodo_pago: STATE.metodoPago
  };

  const btn = document.getElementById('btn-finalizar-venta');
  if (btn) { btn.disabled = true; btn.textContent = 'Procesando transacción ACID...'; }
  try {
    const json = await apiFetch('api/pos/checkout.php', { method: 'POST', body: payload });
    STATE.ultimoDte = json.dte;
    mostrarModalBoleta(json.dte);
    mostrarToast(json.message, 'success');
    await Promise.allSettled([cargarCatalogoDesdeBD(), cargarRecetasDesdeBD(), cargarControladosDesdeBD(), cargarInventarioDesdeBD()]);
  } catch (err) {
    mostrarToast(err.message, 'warning');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Emitir DTE & Finalizar Venta (F12)'; }
  }
}

function mostrarModalBoleta(dte) {
  const esFactura = Number(dte.codigo_sii) === 33;
  document.getElementById('modal-dte-titulo').textContent = esFactura ? 'FACTURA ELECTRÓNICA' : 'BOLETA ELECTRÓNICA';
  document.getElementById('modal-dte-folio').textContent = dte.folio;
  document.getElementById('modal-dte-fecha').textContent = dte.fecha;
  document.getElementById('modal-dte-cajero').textContent = dte.cajero;
  document.getElementById('modal-dte-cliente').textContent = dte.cliente;
  document.getElementById('modal-dte-rut').textContent = dte.rut;
  document.getElementById('modal-dte-pago').textContent = dte.metodo_pago;
  document.getElementById('modal-dte-neto').textContent = formatCLP(dte.monto_neto);
  document.getElementById('modal-dte-iva').textContent = formatCLP(dte.monto_iva);
  document.getElementById('modal-dte-total').textContent = formatCLP(dte.copago_total);
  document.getElementById('modal-dte-ted').textContent = 'TED SII SHA-256: ' + dte.timbre_ted;

  const facMeta = document.getElementById('modal-dte-factura-meta');
  if (facMeta) {
    if (esFactura) {
      facMeta.classList.remove('hidden');
      facMeta.innerHTML = `<div>Giro: <strong>${escapeHtml(dte.receptor_giro)}</strong></div><div>Dirección: <strong>${escapeHtml(dte.receptor_direccion)}</strong></div>`;
    } else {
      facMeta.classList.add('hidden');
    }
  }

  const itemsDiv = document.getElementById('modal-dte-items');
  itemsDiv.innerHTML = (dte.items || []).map(it => `
    <div class="flex justify-between text-slate-700">
      <span>${it.cantidad}x ${escapeHtml(it.nombre)} <em class="text-slate-400">(${escapeHtml(it.lote)})</em></span>
      <span class="font-mono">${formatCLP(it.subtotal)}</span>
    </div>
  `).join('');

  document.getElementById('modal-boleta')?.classList.remove('hidden');
}

function cerrarModalBoleta() {
  document.getElementById('modal-boleta')?.classList.add('hidden');
  STATE.cart = [];
  renderCarrito();
}

function descargarUltimoDtePDF() {
  if (STATE.ultimoDte) exportarDtePDF(STATE.ultimoDte);
}

// =============================================================================
// GESTIÓN DE RECETAS MÉDICAS (RFP-09)
// =============================================================================
function poblarSelectProductosReceta() {
  const sel = document.getElementById('rec-producto');
  if (!sel) return;
  sel.innerHTML = '<option value="">Prescripción General</option>';
  STATE.productos.filter(p => p.tipo_producto === 'MEDICAMENTO').forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.nombre}${Number(p.es_controlado) === 1 ? ' [CONTROLADO ISP]' : ''}`;
    sel.appendChild(opt);
  });
}

async function cargarRecetasDesdeBD() {
  const saldo = document.getElementById('filtro-receta-saldo')?.value || 'TODAS';
  const tipo = document.getElementById('filtro-receta-tipo')?.value || 'TODOS';
  const rut = (document.getElementById('filtro-receta-rut')?.value || '').trim();

  try {
    const qs = new URLSearchParams({ saldo, tipo, rut }).toString();
    const json = await apiFetch(`api/prescriptions/list.php?${qs}`);
    STATE.recetas = json.data || [];
    const r = json.resumen || {};

    document.getElementById('rec-kpi-total').textContent = r.total || 0;
    document.getElementById('rec-kpi-con-saldo').textContent = r.con_saldo || 0;
    document.getElementById('rec-kpi-sin-saldo').textContent = r.sin_saldo || 0;
    document.getElementById('rec-kpi-caducadas').textContent = r.caducadas || 0;
    document.getElementById('rec-kpi-controladas').textContent = r.controladas || 0;
    document.getElementById('badge-recetas-saldo').textContent = r.con_saldo || 0;

    // Refrescar también selector de recetas activas en POS
    const selPos = document.getElementById('pos-receta-select');
    if (selPos) {
      const currentVal = selPos.value;
      selPos.innerHTML = '<option value="">Sin receta seleccionada</option>';
      STATE.recetas
        .filter(x => Number(x.dosis_restante) > 0 && ['ACTIVA', 'DISPENSADA_PARCIAL'].includes(x.estado))
        .forEach(x => {
          const opt = document.createElement('option');
          opt.value = x.id;
          opt.textContent = `${x.folio} (${x.tipo_receta}) • ${x.rut_paciente} • Saldo: ${x.dosis_restante}`;
          selPos.appendChild(opt);
        });
      selPos.value = currentVal;
    }

    renderTablaRecetas();
  } catch (err) {
    console.warn('Recetas:', err.message);
  }
}

function renderTablaRecetas() {
  const tbody = document.getElementById('recetas-table-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (STATE.recetas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="py-8 text-center text-slate-400">No hay recetas para el filtro seleccionado.</td></tr>';
    return;
  }

  const esQf = tienePermiso(['visar_controlados']);

  STATE.recetas.forEach(r => {
    const estadoBadge =
      r.estado === 'ACTIVA' ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Activa</span>' :
      r.estado === 'DISPENSADA_PARCIAL' ? '<span class="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold">Parcial</span>' :
      r.estado === 'CERRADA_SIN_SALDO' ? '<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold">Sin Saldo</span>' :
      '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">Caducada</span>';

    const necesitaVisado = ['RETENIDA', 'CHEQUE'].includes(r.tipo_receta) && !r.visado_por_qf;
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
      <td class="py-3 px-4">
        <div class="font-mono font-bold text-slate-900">${escapeHtml(r.folio)}</div>
        <span class="text-[10px] px-1.5 py-0.5 rounded ${r.formato === 'DIGITAL' ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'} font-bold">${escapeHtml(r.formato)}</span>
      </td>
      <td class="py-3 px-4">
        <div class="font-bold text-slate-900">${escapeHtml(r.nombre_paciente)}</div>
        <div class="font-mono text-[11px] text-slate-500">${escapeHtml(r.rut_paciente)}</div>
      </td>
      <td class="py-3 px-4">
        <div class="font-semibold text-slate-800">${escapeHtml(r.nombre_medico)}</div>
        <div class="font-mono text-[10px] text-slate-500">RNPI: ${escapeHtml(r.rnpi_medico)}</div>
      </td>
      <td class="py-3 px-4 font-semibold text-slate-800">${escapeHtml(r.producto_nombre || 'Prescripción General')}</td>
      <td class="py-3 px-4">
        <span class="font-bold ${r.tipo_receta !== 'SIMPLE' ? 'text-rose-700' : 'text-slate-700'}">${escapeHtml(r.tipo_receta)}</span>
        <div class="text-[10px] text-slate-500">Vence: ${escapeHtml(r.fecha_vencimiento)}</div>
      </td>
      <td class="py-3 px-4 text-center font-mono font-black ${Number(r.dosis_restante) > 0 ? 'text-emerald-700' : 'text-slate-400'}">${r.dosis_restante} / ${r.dosis_autorizada}</td>
      <td class="py-3 px-4 text-center space-y-1">
        <div>${estadoBadge}</div>
        ${r.visado_por_qf_nombre ? `<div class="text-[10px] text-emerald-700 font-bold">✓ Visada: ${escapeHtml(r.visado_por_qf_nombre)}</div>` : (necesitaVisado ? '<div class="text-[10px] text-amber-700 font-bold">Pendiente Q.F.</div>' : '')}
      </td>
      <td class="py-3 px-4 text-center">
        <div class="flex justify-center gap-1">
          ${necesitaVisado && esQf ? `<button type="button" onclick="visarRecetaQF(${r.id})" class="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold text-[10px] cursor-pointer">Visar Q.F.</button>` : ''}
          ${Number(r.dosis_restante) > 0 && r.estado !== 'CADUCADA' ? `<button type="button" onclick="usarRecetaEnPOS(${r.id}, '${escapeHtml(r.rut_paciente)}', '${escapeHtml(r.nombre_paciente)}')" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-[10px] cursor-pointer">Usar en POS</button>` : ''}
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function abrirModalNuevaReceta() {
  document.getElementById('modal-receta')?.classList.remove('hidden');
}

function cerrarModalReceta() {
  document.getElementById('modal-receta')?.classList.add('hidden');
}

function toggleArchivoRecetaDigital() {
  const fmt = document.getElementById('rec-formato').value;
  document.getElementById('rec-digital-box')?.classList.toggle('hidden', fmt !== 'DIGITAL');
}

async function guardarReceta() {
  const payload = {
    formato: document.getElementById('rec-formato').value,
    tipo_receta: document.getElementById('rec-tipo').value,
    folio: document.getElementById('rec-folio').value.trim(),
    archivo_adjunto: document.getElementById('rec-archivo').value.trim(),
    rut_paciente: document.getElementById('rec-rut-pac').value.trim(),
    nombre_paciente: document.getElementById('rec-nombre-pac').value.trim(),
    rut_medico: document.getElementById('rec-rut-med').value.trim(),
    nombre_medico: document.getElementById('rec-nombre-med').value.trim(),
    rnpi_medico: document.getElementById('rec-rnpi-med').value.trim(),
    producto_id: document.getElementById('rec-producto').value || null,
    fecha_emision: document.getElementById('rec-emision').value,
    vigencia_dias: parseInt(document.getElementById('rec-vigencia').value, 10) || 30,
    dosis_autorizada: parseInt(document.getElementById('rec-dosis').value, 10) || 1,
    indicaciones: document.getElementById('rec-indicaciones').value.trim()
  };

  if (!validarRutChile(payload.rut_paciente)) {
    mostrarToast('RUT del paciente inválido (Módulo 11).', 'warning');
    return;
  }
  if (!validarRutChile(payload.rut_medico)) {
    mostrarToast('RUT del médico prescriptor inválido (Módulo 11).', 'warning');
    return;
  }

  try {
    const json = await apiFetch('api/prescriptions/save.php', { method: 'POST', body: payload });
    mostrarToast(json.message, 'success');
    cerrarModalReceta();
    document.getElementById('rec-folio').value = '';
    document.getElementById('rec-indicaciones').value = '';
    await cargarRecetasDesdeBD();
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

async function visarRecetaQF(recetaId) {
  try {
    const json = await apiFetch('api/prescriptions/save.php', {
      method: 'POST',
      body: { action: 'visar', id: recetaId }
    });
    mostrarToast(json.message, 'success');
    await cargarRecetasDesdeBD();
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

function usarRecetaEnPOS(recetaId, rutPac, nombrePac) {
  document.getElementById('pos-rut').value = rutPac;
  document.getElementById('pos-nombre').value = nombrePac;
  actualizarIndicadorRutPOS();
  document.getElementById('pos-receta-select').value = String(recetaId);
  switchTab('pos');
  mostrarToast('Receta cargada en el terminal POS.', 'success');
}

// =============================================================================
// INVENTARIO DUAL, TODOS LOS LOTES FEFO Y ALERTAS DE REPOSICIÓN (RFP-04 / RFP-05)
// =============================================================================
async function cargarInventarioDesdeBD() {
  try {
    const json = await apiFetch('api/inventory/stock.php');
    STATE.lotes = json.data || [];
    STATE.alertasReposicion = json.alertas_reposicion || [];
    const r = json.resumen || {};

    document.getElementById('inv-kpi-productos').textContent = `${r.total_productos || 0} productos`;
    document.getElementById('inv-kpi-vitrina').textContent = `${(r.stock_vitrina || 0).toLocaleString('es-CL')} un.`;
    document.getElementById('inv-kpi-bodega').textContent = `${(r.stock_bodega || 0).toLocaleString('es-CL')} un.`;
    const totalAlertas = (r.lotes_criticos_30 || 0) + (r.lotes_vencidos || 0) + (r.productos_stock_bajo || 0);
    document.getElementById('inv-kpi-alertas').textContent = `${totalAlertas} alertas`;
    document.getElementById('badge-alertas-inv').textContent = totalAlertas;

    const repBox = document.getElementById('inv-alertas-reposicion-box');
    const repList = document.getElementById('inv-alertas-reposicion-list');
    if (repBox && repList) {
      if (STATE.alertasReposicion.length > 0) {
        repBox.classList.remove('hidden');
        repList.innerHTML = STATE.alertasReposicion.map(a =>
          `<span class="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-800 font-bold">${escapeHtml(a.nombre)}: ${a.stock_total} / mín. ${a.stock_minimo}</span>`
        ).join('');
      } else {
        repBox.classList.add('hidden');
      }
    }

    renderTablaInventario();
  } catch (err) {
    console.warn('Inventario:', err.message);
  }
}

function renderTablaInventario() {
  const tbody = document.getElementById('inventory-table-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  STATE.lotes.forEach(l => {
    const dias = Number(l.dias_para_vencer);
    let badge = '<span class="badge-fefo-optimo text-[10px] px-2 py-0.5 rounded-full">🟢 Óptimo (' + dias + 'd)</span>';
    if (l.estado_fefo === 'VENCIDO') {
      badge = '<span class="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">⛔ VENCIDO (' + dias + 'd)</span>';
    } else if (l.estado_fefo === 'CRITICO_FEFO') {
      badge = '<span class="badge-fefo-critico text-[10px] px-2 py-0.5 rounded-full">🔴 Crítico (' + dias + 'd)</span>';
    } else if (l.estado_fefo === 'ALERTA_90') {
      badge = '<span class="badge-fefo-alerta text-[10px] px-2 py-0.5 rounded-full">🟡 Alerta (' + dias + 'd)</span>';
    }

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
      <td class="py-3 px-4 font-mono font-bold text-slate-700">${escapeHtml(l.codigo_isp)}</td>
      <td class="py-3 px-4">
        <div class="font-extrabold text-slate-900">${escapeHtml(l.producto_nombre)}</div>
        <div class="text-[11px] text-slate-500">${escapeHtml(l.laboratorio)} • ${escapeHtml(l.tipo_producto)}</div>
      </td>
      <td class="py-3 px-4 font-mono font-bold text-indigo-700">${escapeHtml(l.numero_lote)}</td>
      <td class="py-3 px-4 font-mono">${escapeHtml(l.fecha_vencimiento)}</td>
      <td class="py-3 px-4">${badge}</td>
      <td class="py-3 px-4 text-center font-mono font-bold ${Number(l.stock_vitrina) <= 5 ? 'text-rose-600' : 'text-emerald-700'}">${l.stock_vitrina}</td>
      <td class="py-3 px-4 text-center font-mono font-semibold text-slate-700">${l.stock_bodega}</td>
      <td class="py-3 px-4 text-center">
        <button type="button" onclick="transferirRapidoLote(${l.id})" ${l.estado_fefo === 'VENCIDO' || Number(l.stock_bodega) <= 0 ? 'disabled' : ''} class="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded-lg font-bold border border-slate-300 text-[11px] cursor-pointer disabled:opacity-40">
          +10 Vitrina
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function transferirRapidoLote(loteId) {
  try {
    const json = await apiFetch('api/inventory/transfer.php', {
      method: 'POST',
      body: { lote_id: loteId, cantidad: 10 }
    });
    mostrarToast(json.message, 'success');
    await Promise.allSettled([cargarInventarioDesdeBD(), cargarCatalogoDesdeBD()]);
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

function abrirModalTransferencia() {
  const sel = document.getElementById('transfer-lote-select');
  if (!sel) return;
  sel.innerHTML = '';
  STATE.lotes
    .filter(l => l.estado_fefo !== 'VENCIDO' && Number(l.stock_bodega) > 0)
    .forEach(l => {
      const opt = document.createElement('option');
      opt.value = l.id;
      opt.textContent = `${l.producto_nombre} | Lote ${l.numero_lote} (Vence ${l.fecha_vencimiento}) | Bodega: ${l.stock_bodega}`;
      sel.appendChild(opt);
    });
  document.getElementById('modal-transfer')?.classList.remove('hidden');
}

function cerrarModalTransferencia() {
  document.getElementById('modal-transfer')?.classList.add('hidden');
}

async function ejecutarTransferencia() {
  const loteId = parseInt(document.getElementById('transfer-lote-select').value, 10);
  const cantidad = parseInt(document.getElementById('transfer-cantidad').value, 10) || 0;
  if (!loteId || cantidad <= 0) return;

  try {
    const json = await apiFetch('api/inventory/transfer.php', {
      method: 'POST',
      body: { lote_id: loteId, cantidad }
    });
    mostrarToast(json.message, 'success');
    cerrarModalTransferencia();
    await Promise.allSettled([cargarInventarioDesdeBD(), cargarCatalogoDesdeBD()]);
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

// =============================================================================
// LIBRO DIGITAL DE CONTROLADOS ISP (RFP-10)
// =============================================================================
async function cargarControladosDesdeBD() {
  const tipo = document.getElementById('filtro-isp-tipo')?.value || 'TODOS';
  try {
    const json = await apiFetch(`api/controlled/list.php?tipo=${encodeURIComponent(tipo)}`);
    STATE.controlados = json.data || [];

    const statusEl = document.getElementById('isp-chain-status');
    if (statusEl) {
      statusEl.textContent = json.integridad_cadena ? '✓ Cadena SHA-256 Íntegra' : '⚠️ Alerta Integridad Cadena';
    }

    const tbody = document.getElementById('controlled-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    STATE.controlados.forEach(c => {
      const esIngreso = c.tipo_movimiento === 'INGRESO';
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50';
      tr.innerHTML = `
        <td class="py-3 px-4">
          <div class="font-mono font-bold text-slate-900">${escapeHtml(c.folio_receta)}</div>
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${esIngreso ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">${escapeHtml(c.tipo_movimiento)}</span>
        </td>
        <td class="py-3 px-4 font-mono text-slate-600">${escapeHtml(c.fecha)}</td>
        <td class="py-3 px-4">
          <div class="font-bold text-slate-900">${escapeHtml(c.producto_nombre)}</div>
          <div class="text-[10px] text-slate-500">${escapeHtml(c.tipo_controlado)} • Lote ${escapeHtml(c.numero_lote)}</div>
        </td>
        <td class="py-3 px-4">
          <div>${escapeHtml(c.nombre_medico)}</div>
          <div class="text-[10px] font-mono text-slate-500">RNPI: ${escapeHtml(c.rnpi_medico)}</div>
        </td>
        <td class="py-3 px-4">
          <div>${escapeHtml(c.nombre_paciente)}</div>
          <div class="text-[10px] font-mono text-slate-500">${escapeHtml(c.rut_paciente)}</div>
        </td>
        <td class="py-3 px-4 text-center font-mono font-bold ${esIngreso ? 'text-emerald-700' : 'text-rose-600'}">${esIngreso ? '+' : '-'}${c.cantidad}</td>
        <td class="py-3 px-4 text-center font-mono font-black text-slate-900">${c.saldo_resultante}</td>
        <td class="py-3 px-4">
          <div class="font-semibold text-slate-800 text-[11px]">${escapeHtml(c.firmado_por_qf)}</div>
          <div class="font-mono text-[10px] text-emerald-700">${escapeHtml(String(c.hash_sha256 || '').slice(0, 16))}...</div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.warn('Controlados:', err.message);
  }
}

// =============================================================================
// DASHBOARD REAL (RFP-11) Y REPORTES PDF / EXCEL REALES (RFP-12)
// =============================================================================
async function cargarDashboardDesdeBD() {
  try {
    const json = await apiFetch('api/dashboard/kpis.php');
    const k = json.kpis || {};

    document.getElementById('dash-kpi-ingresos').textContent = formatCLP(k.total_ingresos);
    document.getElementById('dash-kpi-hoy').textContent = `Hoy: ${formatCLP(k.ventas_hoy)} (${k.transacciones_hoy || 0} ventas)`;
    document.getElementById('dash-kpi-dte').textContent = `${k.total_ventas || 0} docs`;
    document.getElementById('dash-kpi-dte-sub').textContent = `${k.total_boletas || 0} Boletas • ${k.total_facturas || 0} Facturas`;
    document.getElementById('dash-kpi-descuentos').textContent = formatCLP(k.total_descuentos);
    document.getElementById('dash-kpi-cenabast').textContent = `CENABAST: ${formatCLP(k.ahorro_cenabast)}`;
    document.getElementById('dash-kpi-alertas').textContent = `${(k.lotes_criticos_30 || 0) + (k.productos_stock_bajo || 0)}`;
    document.getElementById('dash-kpi-alertas-sub').textContent = `${k.lotes_criticos_30 || 0} FEFO ≤30d • ${k.productos_stock_bajo || 0} stock bajo`;

    // Top productos
    const tbody = document.getElementById('dash-top-productos-body');
    if (tbody) {
      tbody.innerHTML = (json.por_producto || []).map(p => `
        <tr>
          <td class="py-2 px-3 font-semibold text-slate-800">${escapeHtml(p.nombre)}<span class="block text-[10px] text-slate-400">${escapeHtml(p.categoria || '')}</span></td>
          <td class="py-2 px-3 text-center font-mono font-bold">${p.unidades_vendidas}</td>
          <td class="py-2 px-3 text-right font-mono font-bold text-slate-900">${formatCLP(p.monto_vendido)}</td>
          <td class="py-2 px-3 text-right font-mono font-bold text-emerald-700">${formatCLP(p.margen_estimado)}</td>
        </tr>
      `).join('');
    }

    // Gráfico Chart.js por Categoría
    const canvas = document.getElementById('chart-pos-categorias');
    if (canvas && window.Chart) {
      if (STATE.chartCategorias) STATE.chartCategorias.destroy();
      const cats = json.por_categoria || [];
      STATE.chartCategorias = new window.Chart(canvas, {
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
    console.warn('Dashboard:', err.message);
  }
}

async function descargarReporteReal(tipo, formato) {
  const desde = document.getElementById('rep-desde')?.value || '';
  const hasta = document.getElementById('rep-hasta')?.value || '';
  try {
    const qs = new URLSearchParams({ tipo, desde, hasta }).toString();
    const report = await apiFetch(`api/reports/data.php?${qs}`);
    if (formato === 'pdf') {
      exportarReportePDF(report, `FarmaRed_${tipo}`);
      mostrarToast(`📄 PDF real generado: ${report.titulo} (${report.total_registros} registros).`, 'success');
    } else {
      exportarReporteExcel(report, `FarmaRed_${tipo}`);
      mostrarToast(`📊 Excel (.xlsx) real generado: ${report.titulo} (${report.total_registros} registros).`, 'success');
    }
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

// =============================================================================
// HORARIOS & TURNOS (VALOR AGREGADO)
// =============================================================================
async function cargarTurnosDesdeBDPOS() {
  try {
    const json = await apiFetch('api/schedules/list.php');
    STATE.turnos = json.data || [];
    const cont = document.getElementById('contenedor-turnos-pos');
    if (!cont) return;
    cont.innerHTML = STATE.turnos.map(t => {
      const startIso = String(t.fecha_inicio || '').replace(' ', 'T').replace(/[-:]/g, '');
      const endIso = String(t.fecha_fin || '').replace(' ', 'T').replace(/[-:]/g, '');
      const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(t.titulo)}&dates=${startIso}/${endIso}&details=${encodeURIComponent(t.descripcion || '')}&location=${encodeURIComponent(t.ubicacion || '')}`;
      return `
        <div class="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col justify-between gap-3">
          <div>
            <div class="flex justify-between items-center mb-1.5">
              <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">${escapeHtml(t.trabajador_nombre)} (${escapeHtml(t.trabajador_rol)})</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded ${t.estado_asistencia === 'PRESENTE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${escapeHtml(t.estado_asistencia)}</span>
            </div>
            <h4 class="font-extrabold text-sm text-slate-900">${escapeHtml(t.titulo)}</h4>
            <p class="text-xs text-indigo-700 font-mono mt-1">${escapeHtml(t.fecha_inicio)} → ${escapeHtml(String(t.fecha_fin || '').slice(11, 16))}</p>
            <p class="text-[11px] text-slate-500 mt-1">${escapeHtml(t.ubicacion || '')}</p>
          </div>
          <div class="flex gap-2 text-xs pt-2 border-t border-slate-100">
            <a href="${gcal}" target="_blank" class="flex-1 py-1.5 text-center border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50">Google Cal</a>
            <a href="api/schedules/ical.php?turno_id=${t.id}" target="_blank" class="flex-1 py-1.5 text-center bg-slate-900 text-white rounded-lg font-bold hover:bg-slate-800">Apple .ics</a>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.warn('Turnos:', err.message);
  }
}

async function marcarAsistenciaPOS(action) {
  try {
    const json = await apiFetch('api/schedules/save.php', { method: 'POST', body: { action } });
    mostrarToast(json.message, 'success');
    await cargarTurnosDesdeBDPOS();
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

// =============================================================================
// RECUPERACIÓN DE CONTRASEÑA Y TOASTS
// =============================================================================
function abrirModalRecuperarCuentaPOS() {
  document.getElementById('rec-pos-paso-1').classList.remove('hidden');
  document.getElementById('rec-pos-paso-2').classList.add('hidden');
  document.getElementById('modal-recuperar-pos').classList.remove('hidden');
}

function cerrarModalRecuperarCuentaPOS() {
  document.getElementById('modal-recuperar-pos').classList.add('hidden');
}

async function solicitarCodigoRecuperacionPOS() {
  const email = document.getElementById('rec-pos-email').value.trim();
  try {
    const json = await apiFetch('api/auth/recover.php', {
      method: 'POST',
      body: { action: 'request', email }
    });
    document.getElementById('rec-pos-paso-1').classList.add('hidden');
    document.getElementById('rec-pos-paso-2').classList.remove('hidden');
    mostrarToast(json.message, 'success');
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

async function restablecerPasswordConCodigoPOS() {
  const email = document.getElementById('rec-pos-email').value.trim();
  const token = document.getElementById('rec-pos-pin').value.trim();
  const nueva_password = document.getElementById('rec-pos-nueva-pass').value;
  try {
    const json = await apiFetch('api/auth/recover.php', {
      method: 'POST',
      body: { action: 'reset_with_token', email, token, nueva_password }
    });
    mostrarToast(json.message, 'success');
    cerrarModalRecuperarCuentaPOS();
  } catch (err) {
    mostrarToast(err.message, 'warning');
  }
}

function mostrarToast(mensaje, tipo = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  const style = tipo === 'success' ? 'bg-emerald-900 border-emerald-700' : (tipo === 'warning' ? 'bg-amber-900 border-amber-700' : 'bg-slate-900 border-slate-700');
  toast.className = `pointer-events-auto px-4 py-3 rounded-2xl shadow-lg border text-white text-xs font-semibold max-w-sm ${style}`;
  toast.textContent = mensaje;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}
