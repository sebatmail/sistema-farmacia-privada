import React, { useState } from 'react';
import {
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalCloseButton, Badge
} from '@chakra-ui/react';
import { Layers, Plus, Edit3, Trash2, FileText, FileSpreadsheet, Pill } from 'lucide-react';
import { apiFetch, formatCLP, exportPDF, exportExcel } from '../shared/utils';
import { CategoryStockSalesChart } from '../shared/CategoryCharts';

export function AdminDashboardView({ kpiData = {}, categorias = [], onToast }) {
  const porCategoria = kpiData.por_categoria || categorias || [];
  const porProducto = kpiData.por_producto || [];

  const descargar = async (tipo, formato) => {
    try {
      const rep = await apiFetch(`../api/reports/data.php?tipo=${encodeURIComponent(tipo)}`);
      if (formato === 'pdf') exportPDF(rep, `FarmaRed_Admin_${tipo}`);
      else exportExcel(rep, `FarmaRed_Admin_${tipo}`);
      onToast(`${formato.toUpperCase()} generado: ${rep.titulo}`, 'success');
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  return (
    <div className="space-y-6 animate-slide-up">
      <div className="obsidian-card p-6 rounded-2xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-white">Indicadores Comerciales, Stock por Categoría & Reportes</h2>
          <p className="text-xs text-slate-400 mt-1">Exportación nativa .pdf y .xlsx conectada directamente a MySQL 3FN.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { id: 'ventas_sii', fmt: 'pdf', label: 'Ventas SII PDF', cls: 'bg-rose-600 hover:bg-rose-500' },
            { id: 'ventas_sii', fmt: 'xlsx', label: 'Ventas SII Excel', cls: 'bg-emerald-600 hover:bg-emerald-500' },
            { id: 'controlados_isp', fmt: 'pdf', label: 'Libro ISP PDF', cls: 'bg-indigo-600 hover:bg-indigo-500' },
            { id: 'controlados_isp', fmt: 'xlsx', label: 'Libro ISP Excel', cls: 'bg-teal-600 hover:bg-teal-500' },
            { id: 'stock_por_categoria', fmt: 'xlsx', label: 'Stock Categorías', cls: 'bg-sky-600 hover:bg-sky-500' },
            { id: 'categoria_producto', fmt: 'xlsx', label: 'Cat./Prod. Excel', cls: 'bg-amber-600 hover:bg-amber-500' }
          ].map((b, i) => (
            <button
              key={i}
              type="button"
              onClick={() => descargar(b.id, b.fmt)}
              className={`px-3 py-2 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1.5 ${b.cls}`}
            >
              {b.fmt === 'pdf' ? <FileText className="w-3.5 h-3.5" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="obsidian-card p-5 rounded-2xl space-y-3">
          <h3 className="text-sm font-bold text-white">Stock Disponible vs Unidades Vendidas por Categoría</h3>
          <CategoryStockSalesChart categorias={porCategoria} dark={true} />
        </div>

        <div className="obsidian-card p-5 rounded-2xl space-y-3">
          <h3 className="text-sm font-bold text-white">Top Productos (Unidades, Ingreso y Margen)</h3>
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 uppercase text-[10px]">
                  <th className="py-2 px-3">Producto</th>
                  <th className="py-2 px-3 text-center">Unid.</th>
                  <th className="py-2 px-3 text-right">Venta</th>
                  <th className="py-2 px-3 text-right">Margen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                {porProducto.map(p => (
                  <tr key={p.id} className="hover:bg-white/5">
                    <td className="py-2 px-3 font-semibold text-white">
                      {p.nombre}
                      <span className="block text-[10px] text-slate-400">{p.categoria}</span>
                    </td>
                    <td className="py-2 px-3 text-center font-mono font-bold tabular-nums">{p.unidades_vendidas}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold tabular-nums">{formatCLP(p.monto_vendido)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-400 tabular-nums">{formatCLP(p.margen_estimado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Stock por Categoría Table (Slide 8 requirement) */}
      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-white/10 flex justify-between items-center">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" /> Número de Stock por Categoría e Indicadores
          </h3>
          <span className="text-[11px] font-mono text-slate-400">{porCategoria.length} categorías activas</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10.5px]">
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4 text-center">Productos</th>
                <th className="py-3 px-4 text-center">Vitrina</th>
                <th className="py-3 px-4 text-center">Bodega</th>
                <th className="py-3 px-4 text-center">Stock Total</th>
                <th className="py-3 px-4 text-center">Unid. Vendidas</th>
                <th className="py-3 px-4 text-right">Ingresos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {porCategoria.map(c => (
                <tr key={c.id} className="hover:bg-white/5">
                  <td className="py-3 px-4 font-bold text-white">{c.categoria || c.nombre}</td>
                  <td className="py-3 px-4"><span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-bold text-[10px]">{c.tipo}</span></td>
                  <td className="py-3 px-4 text-center font-mono">{c.total_productos}</td>
                  <td className="py-3 px-4 text-center font-mono text-emerald-400 font-bold">{c.stock_vitrina}</td>
                  <td className="py-3 px-4 text-center font-mono text-slate-300">{c.stock_bodega}</td>
                  <td className="py-3 px-4 text-center font-mono font-black text-white">{c.stock_total}</td>
                  <td className="py-3 px-4 text-center font-mono text-sky-300">{c.unidades_vendidas}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-400">{formatCLP(c.monto_vendido)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminCategoriesView({ categorias = [], canEdit = true, onReload, onToast }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, nombre: '', tipo: 'MEDICAMENTO', descripcion: '' });

  const openNew = () => {
    setForm({ id: 0, nombre: '', tipo: 'MEDICAMENTO', descripcion: '' });
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setForm({ id: c.id, nombre: c.nombre, tipo: c.tipo || 'MEDICAMENTO', descripcion: c.descripcion || '' });
    setModalOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    try {
      const json = await apiFetch('../api/categories/save.php', { method: 'POST', body: form });
      onToast(json.message, 'success');
      setModalOpen(false);
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const del = async (c) => {
    if (!window.confirm(`¿Eliminar categoría "${c.nombre}"?`)) return;
    try {
      const json = await apiFetch('../api/categories/save.php', { method: 'POST', body: { action: 'delete', id: c.id } });
      onToast(json.message, 'info');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-400" /> Mantenedor de Categorías de Productos e Insumos
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">Clasificación terapéutica e insumos clínicos con stock consolidado y valorización de inventario.</p>
        </div>
        {canEdit && (
          <button type="button" onClick={openNew} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Nueva Categoría
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {categorias.map(c => (
          <div key={c.id} className="obsidian-card p-5 rounded-2xl flex flex-col justify-between gap-4">
            <div>
              <div className="flex justify-between items-start gap-2 mb-2">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  c.tipo === 'INSUMO' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-emerald-500/20 text-emerald-300'
                }`}>{c.tipo}</span>
                <span className="text-xs font-mono font-bold text-slate-400">{c.total_productos} SKU(s)</span>
              </div>
              <h3 className="text-base font-bold text-white">{c.nombre}</h3>
              <p className="text-xs text-slate-400 mt-1">{c.descripcion || 'Categoría terapéutica / clínica activa'}</p>

              <div className="grid grid-cols-3 gap-2 mt-4 p-2.5 rounded-xl bg-black/30 border border-white/5 text-center">
                <div><span className="text-[10px] text-slate-400 block">Vitrina</span><strong className="font-mono text-emerald-400 text-sm">{c.stock_vitrina}</strong></div>
                <div><span className="text-[10px] text-slate-400 block">Bodega</span><strong className="font-mono text-slate-200 text-sm">{c.stock_bodega}</strong></div>
                <div><span className="text-[10px] text-slate-400 block">Valor Stock</span><strong className="font-mono text-sky-300 text-xs">{formatCLP(c.valor_stock_venta)}</strong></div>
              </div>
            </div>

            {canEdit && (
            <div className="pt-3 border-t border-white/10 flex justify-end gap-2 text-xs">
              <button type="button" onClick={() => openEdit(c)} className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg font-bold cursor-pointer flex items-center gap-1">
                <Edit3 className="w-3.5 h-3.5" /> Editar
              </button>
              <button type="button" onClick={() => del(c)} className="px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 rounded-lg font-bold cursor-pointer flex items-center gap-1">
                <Trash2 className="w-3.5 h-3.5" /> Eliminar
              </button>
            </div>
            )}
          </div>
        ))}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} isCentered size="md" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(8px)" />
        <ModalContent borderRadius="24px" bg="#12151E" color="white" borderWidth="1px" borderColor="whiteAlpha.200">
          <ModalHeader fontSize="md" fontWeight="bold" pb={2} borderBottomWidth="1px" borderColor="whiteAlpha.100">
            {form.id ? 'Editar Categoría' : 'Nueva Categoría'}
          </ModalHeader>
          <ModalCloseButton color="slate.400" />
          <ModalBody py={5} className="text-xs">
            <form onSubmit={save} className="space-y-3">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Nombre Categoría *</label>
                <input type="text" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. Dermatología & Cuidado Piel" className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Tipo *</label>
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white outline-none">
                  <option value="MEDICAMENTO">MEDICAMENTO</option>
                  <option value="INSUMO">INSUMO</option>
                  <option value="OTRO">OTRO</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Descripción</label>
                <textarea rows={2} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white outline-none" />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 bg-white/10 hover:bg-white/15 text-slate-300 rounded-xl font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">Guardar Categoría</button>
              </div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}

export function AdminProductsView({ productos = [], categorias = [], canEdit = true, onReload, onToast }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    id: 0, tipo_producto: 'MEDICAMENTO', categoria_id: '', codigo_isp: '', codigo_barra: '',
    nombre: '', principio_activo: '', laboratorio: '', precio_costo: 0, precio_venta: '',
    condicion: 'VENTA_DIRECTA', stock_minimo: 10, es_cenabast: false, precio_cenabast_max: ''
  });

  const openNew = () => {
    setForm({
      id: 0,
      tipo_producto: 'MEDICAMENTO',
      categoria_id: String(categorias[0]?.id || 1),
      codigo_isp: 'F-' + Math.floor(10000 + Math.random() * 89999),
      codigo_barra: '78000000' + Math.floor(1000 + Math.random() * 8999),
      nombre: '',
      principio_activo: '',
      laboratorio: '',
      precio_costo: 0,
      precio_venta: '',
      condicion: 'VENTA_DIRECTA',
      stock_minimo: 10,
      es_cenabast: false,
      precio_cenabast_max: ''
    });
    setModalOpen(true);
  };

  const openEdit = (p) => {
    let cond = 'VENTA_DIRECTA';
    if (p.tipo_controlado === 'ESTUPEFACIENTE') cond = 'RECETA_CHEQUE';
    else if (p.tipo_controlado === 'PSICOTROPICO' || Number(p.es_controlado) === 1) cond = 'RECETA_RETENIDA';
    else if (Number(p.requiere_receta) === 1) cond = 'RECETA_SIMPLE';

    setForm({
      id: p.id,
      tipo_producto: p.tipo_producto || 'MEDICAMENTO',
      categoria_id: String(p.categoria_id || 1),
      codigo_isp: p.codigo_isp,
      codigo_barra: p.codigo_barra,
      nombre: p.nombre,
      principio_activo: p.principio_activo || '',
      laboratorio: p.laboratorio || '',
      precio_costo: p.precio_costo || 0,
      precio_venta: p.precio_venta,
      condicion: cond,
      stock_minimo: p.stock_minimo || 10,
      es_cenabast: Number(p.es_cenabast) === 1,
      precio_cenabast_max: p.precio_cenabast_max || p.precio_venta
    });
    setModalOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    try {
      const json = await apiFetch('../api/products/save.php', {
        method: 'POST',
        body: {
          ...form,
          categoria_id: parseInt(form.categoria_id, 10) || 1,
          precio_costo: parseInt(form.precio_costo, 10) || 0,
          precio_venta: parseInt(form.precio_venta, 10) || 0,
          stock_minimo: parseInt(form.stock_minimo, 10) || 10,
          es_cenabast: form.es_cenabast ? 1 : 0,
          precio_cenabast_max: form.es_cenabast ? (parseInt(form.precio_cenabast_max, 10) || null) : null
        }
      });
      onToast(json.message, 'success');
      setModalOpen(false);
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const del = async (id) => {
    if (!window.confirm('¿Confirmar eliminación o desactivación de este producto?')) return;
    try {
      const json = await apiFetch('../api/products/delete.php', { method: 'POST', body: { id } });
      onToast(json.message, json.warning ? 'warning' : 'success');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2"><Pill className="w-5 h-5 text-emerald-400" /> Catálogo de Medicamentos e Insumos (RFP-03)</h2>
          <p className="text-xs text-slate-400 mt-0.5">Techo legal Ley CENABAST N° 21.198, controlados ISP y umbral de reposición.</p>
        </div>
        {canEdit && (
          <button type="button" onClick={openNew} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Nuevo Producto / Insumo
          </button>
        )}
      </div>

      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10.5px]">
                <th className="py-3 px-4">Código / Tipo</th>
                <th className="py-3 px-4">Nombre & Laboratorio</th>
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4">Condición</th>
                <th className="py-3 px-4 text-right">Costo / Venta</th>
                <th className="py-3 px-4 text-center">Stock / Mín.</th>
                <th className="py-3 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {productos.map(p => (
                <tr key={p.id} className="hover:bg-white/5">
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-white">{p.codigo_isp}</div>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300">{p.tipo_producto}</span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-white">{p.nombre}</div>
                    <div className="text-[10px] text-slate-400">{p.laboratorio} · EAN: {p.codigo_barra}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-300">{p.categoria_nombre}</td>
                  <td className="py-3 px-4">
                    {Number(p.es_controlado) === 1 ? (
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold text-[10px]">{p.tipo_controlado}</span>
                    ) : Number(p.requiere_receta) === 1 ? (
                      <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold text-[10px]">Receta Simple</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">Venta Directa</span>
                    )}
                    {Number(p.es_cenabast) === 1 && <div className="text-[10px] text-sky-300 font-bold mt-0.5">CENABAST ≤ {formatCLP(p.precio_cenabast_max)}</div>}
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    <div className="text-[10px] text-slate-400">Costo: {formatCLP(p.precio_costo)}</div>
                    <div className="font-bold text-white">{formatCLP(p.precio_venta)}</div>
                  </td>
                  <td className={`py-3 px-4 text-center font-mono font-bold ${p.alerta_reposicion ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {p.stock_total} / mín {p.stock_minimo}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {canEdit ? (
                      <div className="flex justify-center gap-1">
                        <button type="button" onClick={() => openEdit(p)} className="px-2.5 py-1 bg-indigo-500/20 text-indigo-300 rounded-lg font-bold cursor-pointer">Editar</button>
                        <button type="button" onClick={() => del(p.id)} className="px-2.5 py-1 bg-rose-500/20 text-rose-300 rounded-lg font-bold cursor-pointer">Eliminar</button>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-500 font-semibold">Solo lectura</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} isCentered scrollBehavior="inside" size="xl" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(8px)" />
        <ModalContent borderRadius="24px" bg="#12151E" color="white" borderWidth="1px" borderColor="whiteAlpha.200">
          <ModalHeader fontSize="md" fontWeight="bold" pb={2} borderBottomWidth="1px" borderColor="whiteAlpha.100">
            {form.id ? `Editar: ${form.nombre}` : 'Registrar Producto / Insumo'}
          </ModalHeader>
          <ModalCloseButton color="slate.400" />
          <ModalBody py={5} className="text-xs">
            <form onSubmit={save} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Tipo:</label>
                  <select value={form.tipo_producto} onChange={(e) => setForm({ ...form, tipo_producto: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white">
                    <option value="MEDICAMENTO">Medicamento</option>
                    <option value="INSUMO">Insumo Clínico</option>
                    <option value="OTRO">Otro Producto</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Categoría:</label>
                  <select value={form.categoria_id} onChange={(e) => setForm({ ...form, categoria_id: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white">
                    {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre} ({c.tipo})</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block font-bold text-slate-300 mb-1">Código ISP / SKU *</label><input type="text" required value={form.codigo_isp} onChange={(e) => setForm({ ...form, codigo_isp: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" /></div>
                <div><label className="block font-bold text-slate-300 mb-1">EAN-13 *</label><input type="text" required value={form.codigo_barra} onChange={(e) => setForm({ ...form, codigo_barra: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block font-bold text-slate-300 mb-1">Nombre Comercial *</label><input type="text" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
                <div><label className="block font-bold text-slate-300 mb-1">Principio Activo / Material</label><input type="text" value={form.principio_activo} onChange={(e) => setForm({ ...form, principio_activo: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="block font-bold text-slate-300 mb-1">Laboratorio</label><input type="text" value={form.laboratorio} onChange={(e) => setForm({ ...form, laboratorio: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
                <div><label className="block font-bold text-slate-300 mb-1">Costo ($)</label><input type="number" min="0" value={form.precio_costo} onChange={(e) => setForm({ ...form, precio_costo: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" /></div>
                <div><label className="block font-bold text-slate-300 mb-1">Precio Venta ($) *</label><input type="number" min="1" required value={form.precio_venta} onChange={(e) => setForm({ ...form, precio_venta: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono font-bold text-white" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Condición Venta:</label>
                  <select value={form.condicion} onChange={(e) => setForm({ ...form, condicion: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white">
                    <option value="VENTA_DIRECTA">Venta Directa</option>
                    <option value="RECETA_SIMPLE">Receta Simple</option>
                    <option value="RECETA_RETENIDA">Receta Retenida (ISP)</option>
                    <option value="RECETA_CHEQUE">Receta Cheque (ISP)</option>
                  </select>
                </div>
                <div><label className="block font-bold text-slate-300 mb-1">Stock Mínimo:</label><input type="number" min="1" value={form.stock_minimo} onChange={(e) => setForm({ ...form, stock_minimo: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" /></div>
              </div>
              <div className="p-3 bg-sky-950/40 border border-sky-500/30 rounded-xl space-y-2">
                <label className="flex items-center gap-2 font-bold text-sky-300 cursor-pointer">
                  <input type="checkbox" checked={form.es_cenabast} onChange={(e) => setForm({ ...form, es_cenabast: e.target.checked })} />
                  <span>Producto regulado por Ley CENABAST N° 21.198</span>
                </label>
                {form.es_cenabast && (
                  <input type="number" min="1" value={form.precio_cenabast_max} onChange={(e) => setForm({ ...form, precio_cenabast_max: e.target.value })} placeholder="Precio tope legal CENABAST ($)" className="w-full p-2 bg-[#181B24] border border-sky-500/30 rounded-lg font-mono text-white" />
                )}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 bg-white/10 hover:bg-white/15 text-slate-300 rounded-xl font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">Guardar en MySQL</button>
              </div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}
