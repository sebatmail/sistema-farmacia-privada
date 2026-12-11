import React, { useState } from 'react';
import {
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalCloseButton, Badge
} from '@chakra-ui/react';
import { Printer, Plus, CheckCircle2, FileText, Truck, Building2, Receipt, AlertTriangle } from 'lucide-react';
import { apiFetch, formatCLP, validarRutChile, exportPDF, exportExcel, exportOrderPDF } from '../shared/utils';

export function AdminLotsView({ lotes = [], alertas = [], productos = [], onReload, onToast }) {
  const [prodId, setProdId] = useState('');
  const [loteNum, setLoteNum] = useState('');
  const [vence, setVence] = useState(new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10));
  const [cantBodega, setCantBodega] = useState(50);

  const guardarLote = async () => {
    try {
      const json = await apiFetch('../api/inventory/save_lot.php', {
        method: 'POST',
        body: {
          producto_id: parseInt(prodId || productos[0]?.id, 10),
          numero_lote: loteNum.trim(),
          fecha_vencimiento: vence,
          stock_bodega: parseInt(cantBodega, 10) || 0,
          stock_vitrina: 0
        }
      });
      onToast(json.message, 'success');
      setLoteNum('');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const transferir = async (loteId) => {
    try {
      const json = await apiFetch('../api/inventory/transfer.php', { method: 'POST', body: { lote_id: loteId, cantidad: 10 } });
      onToast(json.message, 'success');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const expExcel = async () => {
    try {
      const rep = await apiFetch('../api/reports/data.php?tipo=inventario_fefo');
      exportExcel(rep, 'FarmaRed_Lotes_FEFO');
      onToast('Excel FEFO generado.', 'success');
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl space-y-3">
        <h2 className="text-base font-bold text-white">Recepción Directa de Lote FEFO (Bodega Central)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
          <div className="sm:col-span-4">
            <label className="block font-bold text-slate-300 mb-1">Producto / Insumo:</label>
            <select value={prodId || productos[0]?.id || ''} onChange={(e) => setProdId(e.target.value)} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white">
              {productos.map(p => <option key={p.id} value={p.id}>{p.nombre} ({p.codigo_isp})</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-300 mb-1">N° Lote:</label>
            <input type="text" value={loteNum} onChange={(e) => setLoteNum(e.target.value)} placeholder="LT-2027-A" className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-300 mb-1">Vencimiento:</label>
            <input type="date" value={vence} onChange={(e) => setVence(e.target.value)} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-300 mb-1">Cant. Bodega:</label>
            <input type="number" min="1" value={cantBodega} onChange={(e) => setCantBodega(e.target.value)} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl font-mono font-bold text-white" />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button type="button" onClick={guardarLote} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl cursor-pointer">Ingresar Lote</button>
          </div>
        </div>
      </div>

      {alertas.length > 0 && (
        <div className="bg-rose-950/50 border border-rose-500/40 text-rose-100 p-4 rounded-2xl text-xs space-y-2">
          <strong className="flex items-center gap-1.5 uppercase"><AlertTriangle className="w-4 h-4 text-rose-400" /> Alertas de Reposición (Stock ≤ Mínimo):</strong>
          <div className="flex flex-wrap gap-2">
            {alertas.map(a => <span key={a.id} className="px-2.5 py-1 rounded bg-rose-900/70 border border-rose-500/40 font-bold">{a.nombre}: {a.stock_total} / mín. {a.stock_minimo}</span>)}
          </div>
        </div>
      )}

      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-white/10 flex justify-between items-center">
          <h3 className="text-sm font-bold text-white">Todos los Lotes Activos (Ordenados FEFO)</h3>
          <button type="button" onClick={expExcel} className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer">📊 Exportar Excel</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10.5px]">
                <th className="py-3 px-4">Código ISP</th>
                <th className="py-3 px-4">Producto</th>
                <th className="py-3 px-4">Lote</th>
                <th className="py-3 px-4">Vencimiento</th>
                <th className="py-3 px-4 text-center">Estado FEFO</th>
                <th className="py-3 px-4 text-center">Bodega</th>
                <th className="py-3 px-4 text-center">Vitrina</th>
                <th className="py-3 px-4 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {lotes.map(l => (
                <tr key={l.id} className="hover:bg-white/5">
                  <td className="py-3 px-4 font-mono font-bold text-white">{l.codigo_isp}</td>
                  <td className="py-3 px-4 font-bold text-white">{l.producto_nombre}</td>
                  <td className="py-3 px-4 font-mono text-indigo-300 font-bold">{l.numero_lote}</td>
                  <td className="py-3 px-4 font-mono">{l.fecha_vencimiento}</td>
                  <td className="py-3 px-4 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      l.estado_fefo === 'VENCIDO' ? 'bg-slate-800 text-slate-300' :
                      l.estado_fefo === 'CRITICO_FEFO' ? 'bg-rose-500/20 text-rose-300' :
                      l.estado_fefo === 'ALERTA_90' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                    }`}>{l.estado_fefo === 'VENCIDO' ? 'VENCIDO' : `${l.dias_para_vencer}d`}</span>
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-bold">{l.stock_bodega}</td>
                  <td className="py-3 px-4 text-center font-mono font-bold text-emerald-400">{l.stock_vitrina}</td>
                  <td className="py-3 px-4 text-center">
                    <button type="button" disabled={l.estado_fefo === 'VENCIDO' || Number(l.stock_bodega) <= 0} onClick={() => transferir(l.id)} className="px-2.5 py-1 bg-white/10 hover:bg-emerald-500/20 rounded-lg font-bold text-[11px] cursor-pointer disabled:opacity-30">+10 Vitrina</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminPurchaseOrdersView({ ordenes = [], proveedores = [], productos = [], onReload, onToast }) {
  const [provId, setProvId] = useState('');
  const [prodId, setProdId] = useState('');
  const [cantidad, setCantidad] = useState(30);
  const [precio, setPrecio] = useState(2500);
  const [borrador, setBorrador] = useState([]);
  const [obs, setObs] = useState('');
  const [fechaEsp, setFechaEsp] = useState(new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  const [showProvModal, setShowProvModal] = useState(false);
  const [provForm, setProvForm] = useState({ rut: '', razon_social: '', email: '', telefono: '' });
  const [printPreviewOc, setPrintPreviewOc] = useState(null);

  const agregarItem = () => {
    const pid = parseInt(prodId || productos[0]?.id, 10);
    const p = productos.find(x => Number(x.id) === pid);
    if (!p || cantidad <= 0 || precio <= 0) return;
    setBorrador(prev => [...prev, { producto_id: pid, nombre: p.nombre, cantidad: parseInt(cantidad, 10), precio_unitario: parseInt(precio, 10) }]);
  };

  const emitirOC = async () => {
    if (borrador.length === 0) {
      onToast('Agregue al menos un ítem a la orden de compra.', 'warning');
      return;
    }
    try {
      const json = await apiFetch('../api/purchase_orders/save.php', {
        method: 'POST',
        body: { proveedor_id: parseInt(provId || proveedores[0]?.id, 10), fecha_esperada: fechaEsp, observaciones: obs, items: borrador }
      });
      onToast(json.message, 'success');
      setBorrador([]);
      setObs('');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const recepcionar = async (id) => {
    if (!window.confirm('¿Confirmar recepción de mercadería e ingreso automático de lotes FEFO a Bodega Central?')) return;
    try {
      const json = await apiFetch('../api/purchase_orders/receive.php', { method: 'POST', body: { orden_compra_id: id } });
      onToast(json.message, 'success');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const cancelar = async (id) => {
    if (!window.confirm('¿Cancelar esta Orden de Compra?')) return;
    try {
      const json = await apiFetch('../api/purchase_orders/save.php', { method: 'POST', body: { action: 'cancel', id } });
      onToast(json.message, 'info');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const guardarProveedor = async (e) => {
    e.preventDefault();
    if (!validarRutChile(provForm.rut)) {
      onToast('RUT proveedor inválido (Módulo 11).', 'warning');
      return;
    }
    try {
      const json = await apiFetch('../api/suppliers/save.php', { method: 'POST', body: provForm });
      onToast(json.message, 'success');
      setShowProvModal(false);
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const expPdf = async () => {
    try {
      const rep = await apiFetch('../api/reports/data.php?tipo=ordenes_compra');
      exportPDF(rep, 'FarmaRed_Ordenes_Compra');
    } catch (err) { onToast(err.message, 'warning'); }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Truck className="w-5 h-5 text-emerald-400" /> Órdenes de Compra & Plantilla Oficial Imprimible</h2>
            <p className="text-xs text-slate-400">Emisión de OC, impresión en plantilla corporativa y recepción automática a Bodega FEFO + Libro ISP.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowProvModal(true)} className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold cursor-pointer">+ Proveedor</button>
            <button type="button" onClick={expPdf} className="px-3.5 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold cursor-pointer">📄 Listado PDF</button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs p-4 bg-black/30 rounded-xl border border-white/10">
          <div className="sm:col-span-4"><label className="block font-bold text-slate-300 mb-1">Proveedor:</label><select value={provId || proveedores[0]?.id || ''} onChange={(e) => setProvId(e.target.value)} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white">{proveedores.map(p => <option key={p.id} value={p.id}>{p.razon_social} ({p.rut})</option>)}</select></div>
          <div className="sm:col-span-3"><label className="block font-bold text-slate-300 mb-1">Producto:</label><select value={prodId || productos[0]?.id || ''} onChange={(e) => setProdId(e.target.value)} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white">{productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
          <div className="sm:col-span-2"><label className="block font-bold text-slate-300 mb-1">Cantidad:</label><input type="number" min="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" /></div>
          <div className="sm:col-span-2"><label className="block font-bold text-slate-300 mb-1">Costo Unit.:</label><input type="number" min="1" value={precio} onChange={(e) => setPrecio(e.target.value)} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" /></div>
          <div className="sm:col-span-1 flex items-end"><button type="button" onClick={agregarItem} className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl cursor-pointer">+ Ítem</button></div>

          {borrador.length > 0 && (
            <div className="sm:col-span-12 space-y-1.5">
              {borrador.map((it, idx) => (
                <div key={idx} className="flex justify-between items-center bg-[#181B24] px-3 py-1.5 rounded-lg border border-white/10 text-slate-200">
                  <span><strong>{it.cantidad}x</strong> {it.nombre} ({formatCLP(it.precio_unitario)})</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-emerald-400">{formatCLP(it.cantidad * it.precio_unitario)}</span>
                    <button type="button" onClick={() => setBorrador(prev => prev.filter((_, i) => i !== idx))} className="text-rose-400 font-bold cursor-pointer">✕</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="sm:col-span-6"><input type="text" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Observaciones de la orden..." className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
          <div className="sm:col-span-3"><input type="date" value={fechaEsp} onChange={(e) => setFechaEsp(e.target.value)} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
          <div className="sm:col-span-3"><button type="button" onClick={emitirOC} className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl cursor-pointer">Emitir Orden de Compra</button></div>
        </div>
      </div>

      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10px]">
                <th className="py-2.5 px-2.5">Folio OC</th>
                <th className="py-2.5 px-2.5">Proveedor</th>
                <th className="py-2.5 px-2.5">Emisión</th>
                <th className="py-2.5 px-2.5">Detalle</th>
                <th className="py-2.5 px-2.5 text-right">Total</th>
                <th className="py-2.5 px-2.5 text-center">Estado</th>
                <th className="py-2.5 px-2.5 text-center">Acciones & Plantilla</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {ordenes.map(oc => (
                <tr key={oc.id} className="hover:bg-white/5">
                  <td className="py-2.5 px-2.5 font-mono font-bold text-indigo-300 whitespace-nowrap text-[11px]">{oc.folio_oc}</td>
                  <td className="py-2.5 px-2.5 max-w-[155px]"><strong className="text-white block truncate">{oc.proveedor_nombre}</strong><div className="text-[10px] font-mono text-slate-400">{oc.proveedor_rut}</div></td>
                  <td className="py-2.5 px-2.5 font-mono whitespace-nowrap text-[11px]">{oc.fecha_emision}</td>
                  <td className="py-2.5 px-2.5 max-w-[140px] truncate">{(oc.detalles || []).map(d => `${d.cantidad_solicitada}x ${d.producto_nombre}`).join(', ')}</td>
                  <td className="py-2.5 px-2.5 text-right font-mono font-bold text-white whitespace-nowrap">{formatCLP(oc.total)}</td>
                  <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      oc.estado === 'RECIBIDA' ? 'bg-emerald-500/20 text-emerald-300' :
                      oc.estado === 'EMITIDA' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-700 text-slate-300'
                    }`}>{oc.estado}</span>
                  </td>
                  <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                    <div className="flex justify-center items-center gap-1">
                      <button type="button" onClick={() => setPrintPreviewOc(oc)} className="px-2 py-1 bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-300 rounded-lg font-bold text-[10px] cursor-pointer inline-flex items-center gap-1">
                        <Printer className="w-3 h-3" /> Plantilla OC
                      </button>
                      {oc.estado === 'EMITIDA' && (
                        <>
                          <button type="button" onClick={() => recepcionar(oc.id)} className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[10px] cursor-pointer">✓ Recepcionar</button>
                          <button type="button" onClick={() => cancelar(oc.id)} title="Cancelar OC" className="px-1.5 py-1 bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 rounded-lg font-bold text-[10px] cursor-pointer">✕</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CHAKRA PLANTILLA IMPRIMIBLE DETERMINADA DE ORDEN DE COMPRA (Slide 4 Requirement) */}
      <Modal isOpen={Boolean(printPreviewOc)} onClose={() => setPrintPreviewOc(null)} isCentered scrollBehavior="inside" size="2xl" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(8px)" />
        <ModalContent borderRadius="24px" bg="#FFFFFF" color="#0F172A" className="shadow-2xl text-slate-900">
          <ModalCloseButton color="#475569" />
          <ModalBody p={{ base: 5, sm: 7 }} color="#0F172A">
            {printPreviewOc && (
              <div className="space-y-5 text-xs text-slate-900">
            <div className="flex flex-wrap justify-between items-start gap-3 border-b-2 border-slate-900 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase text-emerald-700 tracking-wider">FARMARED CHILE SpA · RUT 76.849.201-8</span>
                <h3 className="text-lg sm:text-xl font-black text-slate-900">ORDEN DE COMPRA OFICIAL</h3>
                <p className="text-slate-600">Alameda Lib. B. O&apos;Higgins 1245, Santiago Centro</p>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <span className="font-mono font-black text-base sm:text-lg text-indigo-700 block">{printPreviewOc.folio_oc}</span>
                <span className="inline-block px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold text-[10px] whitespace-nowrap">Estado: {printPreviewOc.estado}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-slate-800">
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block">Proveedor Adjudicado</span>
                <strong className="text-sm text-slate-900 block">{printPreviewOc.proveedor_nombre}</strong>
                <span className="font-mono text-slate-700">RUT: {printPreviewOc.proveedor_rut}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block">Condiciones & Fechas</span>
                <div>Emisión: <strong className="font-mono text-slate-900">{printPreviewOc.fecha_emision}</strong></div>
                <div>Entrega Esperada: <strong className="font-mono text-slate-900">{printPreviewOc.fecha_esperada || 'A convenir'}</strong></div>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-slate-900">
              <thead>
                <tr className="bg-slate-900 text-white text-[11px]">
                  <th className="py-2 px-3">Código ISP</th>
                  <th className="py-2 px-3">Producto / Insumo</th>
                  <th className="py-2 px-3 text-center">Cant.</th>
                  <th className="py-2 px-3 text-right">Costo Unit.</th>
                  <th className="py-2 px-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-800">
                {(printPreviewOc.detalles || []).map((d, i) => (
                  <tr key={i}>
                    <td className="py-2 px-3 font-mono font-bold text-slate-900">{d.codigo_isp}</td>
                    <td className="py-2 px-3 font-semibold text-slate-900">{d.producto_nombre}</td>
                    <td className="py-2 px-3 text-center font-mono text-slate-800">{d.cantidad_solicitada}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-800">{formatCLP(d.precio_unitario)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">{formatCLP(d.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between items-end pt-2">
              <div className="max-w-xs text-[11px] text-slate-600">
                <strong className="text-slate-900">Observaciones Sanitarias:</strong><br />
                {printPreviewOc.observaciones || 'Lotes deben ingresar con vigencia mínima 12 meses según normativa BPA / FEFO.'}
              </div>
              <div className="w-52 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1 text-right font-mono text-slate-800">
                <div className="flex justify-between"><span>Neto:</span><span className="font-semibold">{formatCLP(printPreviewOc.subtotal_neto)}</span></div>
                <div className="flex justify-between"><span>IVA (19%):</span><span className="font-semibold">{formatCLP(printPreviewOc.iva)}</span></div>
                <div className="flex justify-between font-black text-sm text-emerald-700 border-t border-slate-300 pt-1"><span>TOTAL:</span><span>{formatCLP(printPreviewOc.total)}</span></div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setPrintPreviewOc(null)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-900 rounded-xl font-bold cursor-pointer">Cerrar</button>
              <button type="button" onClick={() => exportOrderPDF(printPreviewOc)} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold cursor-pointer flex items-center gap-1.5">
                <FileText className="w-4 h-4" /> Descargar PDF Oficial
              </button>
              <button type="button" onClick={() => window.print()} className="px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-xl font-bold cursor-pointer flex items-center gap-1.5">
                <Printer className="w-4 h-4" /> Imprimir Plantilla
              </button>
            </div>
              </div>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>

      <Modal isOpen={showProvModal} onClose={() => setShowProvModal(false)} isCentered size="md" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(6px)" />
        <ModalContent borderRadius="24px" bg="#12151E" color="white" borderWidth="1px" borderColor="whiteAlpha.200">
          <ModalCloseButton color="slate.400" />
          <ModalBody p={6} className="space-y-3 text-xs">
            <h3 className="text-base font-bold text-white">Registrar Proveedor</h3>
            <form onSubmit={guardarProveedor} className="space-y-3">
              <div><label className="block font-bold text-slate-300 mb-1">RUT *</label><input type="text" required value={provForm.rut} onChange={(e) => setProvForm({ ...provForm, rut: e.target.value })} placeholder="76.123.456-0" className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" /></div>
              <div><label className="block font-bold text-slate-300 mb-1">Razón Social *</label><input type="text" required value={provForm.razon_social} onChange={(e) => setProvForm({ ...provForm, razon_social: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              <div><label className="block font-bold text-slate-300 mb-1">Email</label><input type="email" value={provForm.email} onChange={(e) => setProvForm({ ...provForm, email: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              <div><label className="block font-bold text-slate-300 mb-1">Teléfono</label><input type="text" value={provForm.telefono} onChange={(e) => setProvForm({ ...provForm, telefono: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowProvModal(false)} className="px-4 py-2 bg-white/10 text-slate-300 rounded-xl font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">Guardar</button>
              </div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}

export function AdminAgreementsView({ convenios = [], onReload, onToast }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, codigo: '', nombre: '', tipo: 'ISAPRE', porcentaje_descuento: 25, tope_monto: '', cobertura_detalle: '' });

  const save = async (e) => {
    e.preventDefault();
    try {
      const json = await apiFetch('../api/agreements/save.php', {
        method: 'POST',
        body: { ...form, porcentaje_descuento: parseFloat(form.porcentaje_descuento) || 0, tope_monto: form.tope_monto ? parseInt(form.tope_monto, 10) : null }
      });
      onToast(json.message, 'success');
      setModalOpen(false);
      await onReload();
    } catch (err) { onToast(err.message, 'warning'); }
  };

  const toggle = async (id) => {
    try {
      const json = await apiFetch('../api/agreements/save.php', { method: 'POST', body: { action: 'toggle_status', id } });
      onToast(json.message, 'info');
      await onReload();
    } catch (err) { onToast(err.message, 'warning'); }
  };

  return (
    <div className="space-y-4 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2"><Building2 className="w-5 h-5 text-emerald-400" /> Convenios Isapres, Seguros & Descuentos (RFP-08)</h2>
          <p className="text-xs text-slate-400">Porcentajes de bonificación, topes y coberturas aplicadas automáticamente en caja POS.</p>
        </div>
        <button type="button" onClick={() => { setForm({ id: 0, codigo: '', nombre: '', tipo: 'ISAPRE', porcentaje_descuento: 25, tope_monto: '', cobertura_detalle: '' }); setModalOpen(true); }} className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer">+ Nuevo Convenio</button>
      </div>
      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead><tr className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10.5px]"><th className="py-3 px-4">Código</th><th className="py-3 px-4">Nombre & Cobertura</th><th className="py-3 px-4">Tipo</th><th className="py-3 px-4 text-center">% Desc.</th><th className="py-3 px-4 text-right">Tope ($)</th><th className="py-3 px-4 text-center">Estado</th><th className="py-3 px-4 text-center">Acciones</th></tr></thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {convenios.map(c => (
                <tr key={c.id} className="hover:bg-white/5">
                  <td className="py-3 px-4 font-mono font-bold text-white">{c.codigo}</td>
                  <td className="py-3 px-4"><strong className="text-white">{c.nombre}</strong><div className="text-[10px] text-slate-400">{c.cobertura_detalle}</div></td>
                  <td className="py-3 px-4"><span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold text-[10px]">{c.tipo}</span></td>
                  <td className="py-3 px-4 text-center font-mono font-bold text-emerald-400">{Number(c.porcentaje_descuento)}%</td>
                  <td className="py-3 px-4 text-right font-mono">{c.tope_monto ? formatCLP(c.tope_monto) : 'Sin tope'}</td>
                  <td className="py-3 px-4 text-center"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${Number(c.activo) === 1 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-400'}`}>{Number(c.activo) === 1 ? 'ACTIVO' : 'INACTIVO'}</span></td>
                  <td className="py-3 px-4 text-center space-x-1">
                    <button type="button" onClick={() => { setForm({ id: c.id, codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, porcentaje_descuento: c.porcentaje_descuento, tope_monto: c.tope_monto || '', cobertura_detalle: c.cobertura_detalle || '' }); setModalOpen(true); }} className="px-2.5 py-1 bg-indigo-500/20 text-indigo-300 rounded font-bold cursor-pointer">Editar</button>
                    <button type="button" onClick={() => toggle(c.id)} className="px-2.5 py-1 bg-white/10 text-slate-300 rounded font-bold cursor-pointer">{Number(c.activo) === 1 ? 'Desactivar' : 'Activar'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} isCentered size="md" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(8px)" />
        <ModalContent borderRadius="24px" bg="#12151E" color="white" borderWidth="1px" borderColor="whiteAlpha.200">
          <ModalHeader fontSize="md" fontWeight="bold" pb={2} borderBottomWidth="1px" borderColor="whiteAlpha.100">
            {form.id ? 'Editar Convenio / Seguro' : 'Nuevo Convenio / Seguro'}
          </ModalHeader>
          <ModalCloseButton color="slate.400" />
          <ModalBody py={5} className="text-xs">
            <form onSubmit={save} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block font-bold text-slate-300 mb-1">Código *</label><input type="text" required value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} placeholder="ISAPRE-NUEVA" className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white outline-none focus:ring-2 focus:ring-emerald-500" /></div>
                <div><label className="block font-bold text-slate-300 mb-1">Tipo *</label><select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white outline-none"><option value="ISAPRE">Isapre</option><option value="SEGURO_COMPLEMENTARIO">Seguro Complementario</option><option value="FONASA">Fonasa</option><option value="CONVENIO_COMERCIAL">Convenio Comercial</option></select></div>
              </div>
              <div><label className="block font-bold text-slate-300 mb-1">Nombre *</label><input type="text" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. Isapre Nueva Masvida" className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white outline-none focus:ring-2 focus:ring-emerald-500" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block font-bold text-slate-300 mb-1">% Desc. *</label><input type="number" step="0.5" min="0" max="90" value={form.porcentaje_descuento} onChange={(e) => setForm({ ...form, porcentaje_descuento: e.target.value })} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white outline-none" /></div>
                <div><label className="block font-bold text-slate-300 mb-1">Tope ($)</label><input type="number" min="0" value={form.tope_monto} onChange={(e) => setForm({ ...form, tope_monto: e.target.value })} placeholder="Opcional" className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white outline-none" /></div>
              </div>
              <div><label className="block font-bold text-slate-300 mb-1">Detalle de Cobertura</label><input type="text" value={form.cobertura_detalle} onChange={(e) => setForm({ ...form, cobertura_detalle: e.target.value })} placeholder="Descripción de bonificación en farmacia..." className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white outline-none" /></div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 bg-white/10 hover:bg-white/15 text-slate-300 rounded-xl font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">Guardar Convenio</button>
              </div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}

export function AdminMovementsView({ movimientos = [], filtroDte, onChangeFiltro, onToast }) {
  const exp = async (fmt) => {
    try {
      const rep = await apiFetch('../api/reports/data.php?tipo=ventas_sii');
      if (fmt === 'pdf') exportPDF(rep, 'FarmaRed_Ventas_SII'); else exportExcel(rep, 'FarmaRed_Ventas_SII');
    } catch (err) { onToast(err.message, 'warning'); }
  };

  return (
    <div className="space-y-4 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl flex flex-wrap justify-between items-center gap-3">
        <h2 className="text-lg font-bold text-white flex items-center gap-2"><Receipt className="w-5 h-5 text-emerald-400" /> Historial de Ventas, DTE (39/33) & Retiros Terceros</h2>
        <div className="flex gap-2 text-xs">
          <select value={filtroDte} onChange={(e) => onChangeFiltro(e.target.value)} className="p-2 bg-[#181B24] border border-white/10 rounded-xl font-bold text-white">
            <option value="TODOS">Todos los DTE</option>
            <option value="BOLETA_ELECTRONICA">Solo Boletas (39)</option>
            <option value="FACTURA_ELECTRONICA">Solo Facturas (33)</option>
          </select>
          <button type="button" onClick={() => exp('pdf')} className="px-3 py-2 bg-rose-600 text-white font-bold rounded-xl cursor-pointer">📄 PDF</button>
          <button type="button" onClick={() => exp('xlsx')} className="px-3 py-2 bg-emerald-600 text-white font-bold rounded-xl cursor-pointer">📊 Excel</button>
        </div>
      </div>

      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10.5px]">
                <th className="py-3 px-4">Folio / Tipo</th>
                <th className="py-3 px-4">Fecha / Cajero</th>
                <th className="py-3 px-4">Cliente / Receptor</th>
                <th className="py-3 px-4">Retiro / Trazabilidad</th>
                <th className="py-3 px-4">Convenio</th>
                <th className="py-3 px-4 text-right">Neto / IVA</th>
                <th className="py-3 px-4 text-right">Total Pagado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {movimientos.map(m => (
                <tr key={m.id} className="hover:bg-white/5">
                  <td className="py-3 px-4"><div className="font-mono font-bold text-emerald-400">#{m.folio_dte}</div><span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-200">{Number(m.codigo_sii) === 33 ? 'FACTURA 33' : 'BOLETA 39'}</span></td>
                  <td className="py-3 px-4"><div className="font-mono">{m.fecha_hora}</div><div className="text-[10px] text-slate-400">{m.cajero_nombre}</div></td>
                  <td className="py-3 px-4"><strong className="text-white">{m.nombre_cliente}</strong><div className="text-[10px] font-mono text-slate-400">{m.rut_cliente}</div></td>
                  <td className="py-3 px-4">
                    {Number(m.es_tercero) === 1 && m.nombre_receptor_tercero ? (
                      <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold text-[10px]">👥 {m.relacion_receptor_tercero || 'Tercero'}: {m.nombre_receptor_tercero}</span>
                    ) : (
                      <span className="text-[11px] text-emerald-400">Titular</span>
                    )}
                  </td>
                  <td className="py-3 px-4">{m.convenio_salud}{m.seguro_nombre ? ` + ${m.seguro_nombre}` : ''}</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-400">{formatCLP(m.monto_neto)} / {formatCLP(m.monto_iva)}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-white">{formatCLP(m.copago_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
