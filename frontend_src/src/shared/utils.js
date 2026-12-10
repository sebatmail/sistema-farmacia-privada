const getCommon = () => window.FarmaCommon || {};

export const formatCLP = (val) => {
  const n = Math.round(Number(val) || 0);
  return '$' + n.toLocaleString('es-CL');
};

export const cleanRut = (rut) => String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();

export const validarRutChile = (rut) => {
  if (getCommon().validarRutChile) return getCommon().validarRutChile(rut);
  const c = cleanRut(rut);
  if (c.length < 7 || c.length > 9) return false;
  const body = c.slice(0, -1);
  const dv = c.slice(-1);
  if (!/^\d+$/.test(body)) return false;
  let sum = 0;
  let mult = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body[i], 10) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const rem = 11 - (sum % 11);
  const expected = rem === 11 ? '0' : rem === 10 ? 'K' : String(rem);
  return dv === expected;
};

export const formatearRutChile = (rut) => {
  const c = cleanRut(rut);
  if (c.length < 2) return rut || '';
  const body = c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${body}-${c.slice(-1)}`;
};

export const apiFetch = async (url, options = {}) => {
  if (getCommon().apiFetch) return getCommon().apiFetch(url, options);
  const opts = {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  };
  if (opts.body && typeof opts.body !== 'string') opts.body = JSON.stringify(opts.body);
  const res = await fetch(url, opts);
  const json = await res.json();
  if (!res.ok || !json.success) {
    const err = new Error(json.message || json.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
};

export const uploadFormData = async (url, formData) => {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    body: formData
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || json.message || `Error HTTP ${res.status}`);
  }
  return json;
};

export const exportPDF = (report, filename) => getCommon().exportarReportePDF?.(report, filename);
export const exportExcel = (report, filename) => getCommon().exportarReporteExcel?.(report, filename);
export const exportDtePDF = (dte) => getCommon().exportarDtePDF?.(dte);
export const exportOrderPDF = (oc) => getCommon().exportarOrdenCompraPDF?.(oc);
