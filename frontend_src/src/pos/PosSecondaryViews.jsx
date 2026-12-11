import React, { useState } from 'react';
import {
  Tabs, TabList, TabPanels, TabPanel, Tab, Stat, StatLabel, StatNumber, StatHelpText,
  Alert, AlertIcon, Badge, Progress, Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalCloseButton
} from '@chakra-ui/react';
import {
  ArrowLeftRight, ShieldCheck, FileSpreadsheet, FileText, Wallet, Lock, Unlock,
  Calendar, Clock, CheckCircle2, AlertTriangle, Layers, Truck, Printer
} from 'lucide-react';
import { apiFetch, formatCLP, exportPDF, exportExcel, exportOrderPDF } from '../shared/utils';
import { CategoryStockSalesChart } from '../shared/CategoryCharts';

export function PosInventoryView({ lotes = [], alertas = [], resumen = {}, ordenesCompra = [], canReceiveOrders = false, onReload, onToast }) {
  const [showTransfer, setShowTransfer] = useState(false);
  const [selLoteId, setSelLoteId] = useState('');
  const [cantTransfer, setCantTransfer] = useState(10);
  const [printPreviewOc, setPrintPreviewOc] = useState(null);

  const lotesDisponibles = lotes.filter(l => l.estado_fefo !== 'VENCIDO' && Number(l.stock_bodega) > 0);
  const totalAlertas = (Number(resumen.lotes_criticos_30) || 0) + (Number(resumen.lotes_vencidos) || 0) + (Number(resumen.productos_stock_bajo) || 0);

  const recepcionarOC = async (id) => {
    try {
      const json = await apiFetch('api/purchase_orders/receive.php', { method: 'POST', body: { orden_compra_id: id } });
      onToast(json.message, 'success');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const transferirRapido = async (loteId, cantidad = 10) => {
    try {
      const json = await apiFetch('api/inventory/transfer.php', { method: 'POST', body: { lote_id: loteId, cantidad } });
      onToast(json.message, 'success');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const ejecutarTransferencia = async () => {
    const id = parseInt(selLoteId || lotesDisponibles[0]?.id, 10);
    if (!id || cantTransfer <= 0) return;
    await transferirRapido(id, parseInt(cantTransfer, 10));
    setShowTransfer(false);
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat className="clinical-card p-4 rounded-2xl"><StatLabel className="text-xs text-slate-500">Catálogo Activo</StatLabel><StatNumber className="text-2xl font-black text-slate-900 font-mono tabular-nums">{resumen.total_productos || 0} SKUs</StatNumber><StatHelpText className="text-[11px] text-slate-500 m-0">100% catalogados</StatHelpText></Stat>
        <Stat className="clinical-card p-4 rounded-2xl border-emerald-200"><StatLabel className="text-xs text-emerald-700 font-semibold">Stock Vitrina (Vigente)</StatLabel><StatNumber className="text-2xl font-black text-emerald-700 font-mono tabular-nums">{Number(resumen.stock_vitrina || 0).toLocaleString('es-CL')} un.</StatNumber><StatHelpText className="text-[11px] text-emerald-600 m-0">Mesón clínico POS</StatHelpText></Stat>
        <Stat className="clinical-card p-4 rounded-2xl"><StatLabel className="text-xs text-slate-500">Stock Bodega Central</StatLabel><StatNumber className="text-2xl font-black text-slate-800 font-mono tabular-nums">{Number(resumen.stock_bodega || 0).toLocaleString('es-CL')} un.</StatNumber><StatHelpText className="text-[11px] text-slate-500 m-0">Reserva FEFO</StatHelpText></Stat>
        <Stat className="clinical-card p-4 rounded-2xl border-amber-200"><StatLabel className="text-xs text-amber-700 font-semibold">Alertas FEFO / Stock Bajo</StatLabel><StatNumber className="text-2xl font-black text-amber-600 font-mono tabular-nums">{totalAlertas} alertas</StatNumber><StatHelpText className="text-[11px] text-rose-600 m-0">Monitoreo automático</StatHelpText></Stat>
      </div>

      {alertas.length > 0 && (
        <Alert status="error" variant="left-accent" borderRadius="16px" flexDirection="column" alignItems="flex-start" gap={2} p={4}>
          <div className="flex items-center gap-1.5 text-xs font-black uppercase text-rose-800">
            <AlertIcon /> Alertas de Reposición Activas (Stock Total ≤ Stock Mínimo)
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {alertas.map(a => (
              <Badge key={a.id} colorScheme="red" variant="subtle" px={2.5} py={1} borderRadius="lg" fontSize="11px">
                {a.nombre}: {a.stock_total} / mín. {a.stock_minimo}
              </Badge>
            ))}
          </div>
        </Alert>
      )}

      <Tabs variant="soft-rounded" colorScheme="emerald" size="sm">
        <TabList className="clinical-card p-1.5 rounded-2xl inline-flex flex-wrap gap-1 mb-4">
          <Tab fontSize="12px" fontWeight="bold" borderRadius="xl" color="#334155" _selected={{ bg: '#059669', color: '#FFFFFF' }}>
            📦 Lotes FEFO & Traslados Bodega → Vitrina
          </Tab>
          {canReceiveOrders && (
            <Tab fontSize="12px" fontWeight="bold" borderRadius="xl" color="#334155" _selected={{ bg: '#0F172A', color: '#FFFFFF' }}>
              🚚 Recepción Órdenes de Compra ({ordenesCompra.filter(o => o.estado === 'EMITIDA').length} pendientes)
            </Tab>
          )}
        </TabList>
        <TabPanels>
          <TabPanel p={0}>
            <div className="clinical-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap justify-between items-center gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Matriz Completa de Lotes FEFO (First Expired, First Out)</h3>
            <p className="text-xs text-slate-500">Lotes ordenados por vencimiento más próximo, segregados en Vitrina y Bodega.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelLoteId(String(lotesDisponibles[0]?.id || ''));
              setShowTransfer(true);
            }}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Traspasar Bodega → Vitrina
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                <th className="py-3 px-4">Código ISP</th>
                <th className="py-3 px-4">Producto / Laboratorio</th>
                <th className="py-3 px-4">Lote</th>
                <th className="py-3 px-4">Vencimiento</th>
                <th className="py-3 px-4">Semáforo FEFO</th>
                <th className="py-3 px-4 text-center">Vitrina</th>
                <th className="py-3 px-4 text-center">Bodega</th>
                <th className="py-3 px-4 text-center">Reposición</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lotes.map(l => {
                const dias = Number(l.dias_para_vencer);
                return (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-700">{l.codigo_isp}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{l.producto_nombre}</div>
                      <div className="text-[11px] text-slate-500">{l.laboratorio} • {l.tipo_producto}</div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">{l.numero_lote}</td>
                    <td className="py-3 px-4 font-mono">{l.fecha_vencimiento}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        l.estado_fefo === 'VENCIDO' ? 'bg-slate-900 text-white' :
                        l.estado_fefo === 'CRITICO_FEFO' ? 'bg-rose-100 text-rose-800 border border-rose-300' :
                        l.estado_fefo === 'ALERTA_90' ? 'bg-amber-100 text-amber-800 border border-amber-300' :
                        'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      }`}>
                        {l.estado_fefo === 'VENCIDO' ? `⛔ VENCIDO (${dias}d)` :
                         l.estado_fefo === 'CRITICO_FEFO' ? `🔴 Crítico (${dias}d)` :
                         l.estado_fefo === 'ALERTA_90' ? `🟡 Alerta (${dias}d)` : `🟢 Óptimo (${dias}d)`}
                      </span>
                    </td>
                    <td className={`py-3 px-4 text-center font-mono font-bold ${Number(l.stock_vitrina) <= 5 ? 'text-rose-600' : 'text-emerald-700'}`}>{l.stock_vitrina}</td>
                    <td className="py-3 px-4 text-center font-mono font-semibold text-slate-700">{l.stock_bodega}</td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        disabled={l.estado_fefo === 'VENCIDO' || Number(l.stock_bodega) <= 0}
                        onClick={() => transferirRapido(l.id, 10)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded-lg font-bold border border-slate-300 text-[11px] cursor-pointer disabled:opacity-40"
                      >
                        +10 Vitrina
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
          </TabPanel>

          {canReceiveOrders && (
            <TabPanel p={0}>
              <div className="clinical-card rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap justify-between items-center gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-emerald-600" /> Recepción de Órdenes de Compra & Plantilla Oficial
                    </h3>
                    <p className="text-xs text-slate-500">Recepciona mercadería directo a Bodega FEFO o imprime la plantilla oficial de orden de compra.</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                        <th className="py-3 px-4">Folio OC</th>
                        <th className="py-3 px-4">Proveedor</th>
                        <th className="py-3 px-4">Detalle Solicitado</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-center">Estado</th>
                        <th className="py-3 px-4 text-center">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ordenesCompra.map(oc => (
                        <tr key={oc.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-bold text-indigo-700">{oc.folio_oc}</td>
                          <td className="py-3 px-4"><strong>{oc.proveedor_nombre}</strong><div className="text-[10px] font-mono text-slate-500">{oc.proveedor_rut}</div></td>
                          <td className="py-3 px-4 max-w-xs truncate">{(oc.detalles || []).map(d => `${d.cantidad_solicitada}x ${d.producto_nombre}`).join(', ')}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold">{formatCLP(oc.total)}</td>
                          <td className="py-3 px-4 text-center">
                            <Badge colorScheme={oc.estado === 'RECIBIDA' ? 'emerald' : oc.estado === 'EMITIDA' ? 'orange' : 'gray'} borderRadius="full" fontSize="10px">
                              {oc.estado}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex justify-center gap-1.5">
                              <button type="button" onClick={() => setPrintPreviewOc(oc)} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg font-bold text-[10px] cursor-pointer inline-flex items-center gap-1">
                                <Printer className="w-3 h-3" /> Plantilla OC
                              </button>
                              {oc.estado === 'EMITIDA' && (
                                <button type="button" onClick={() => recepcionarOC(oc.id)} className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[10px] cursor-pointer">
                                  ✓ Recepcionar Bodega
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabPanel>
          )}
        </TabPanels>
      </Tabs>

      {/* CHAKRA MODAL TRASPASO BODEGA -> VITRINA */}
      <Modal isOpen={showTransfer} onClose={() => setShowTransfer(false)} isCentered size="md" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.700" backdropFilter="blur(6px)" />
        <ModalContent borderRadius="24px" p={2} className="shadow-2xl border border-slate-200">
          <ModalHeader fontSize="md" fontWeight="bold" color="slate.900" pb={1}>
            Traspasar Bodega → Vitrina (FEFO)
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={5} className="text-xs space-y-3">
            <p className="text-slate-500">Solo se permiten lotes vigentes ordenados por fecha FEFO.</p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Lote en Bodega:</label>
              <select value={selLoteId} onChange={(e) => setSelLoteId(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl bg-white">
                {lotesDisponibles.map(l => (
                  <option key={l.id} value={l.id}>{l.producto_nombre} | {l.numero_lote} (Vence {l.fecha_vencimiento}) | Bod: {l.stock_bodega}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Cantidad:</label>
              <input type="number" min="1" value={cantTransfer} onChange={(e) => setCantTransfer(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-mono font-bold" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowTransfer(false)} className="px-4 py-2 border border-slate-300 rounded-xl font-bold cursor-pointer">Cancelar</button>
              <button type="button" onClick={ejecutarTransferencia} className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-xl cursor-pointer">Confirmar Traslado</button>
            </div>
          </ModalBody>
        </ModalContent>
      </Modal>

      {/* CHAKRA MODAL PLANTILLA OC DESDE POS/BODEGA */}
      <Modal isOpen={Boolean(printPreviewOc)} onClose={() => setPrintPreviewOc(null)} isCentered scrollBehavior="inside" size="xl" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.700" backdropFilter="blur(6px)" />
        <ModalContent borderRadius="24px" bg="#FFFFFF" color="#0F172A">
          <ModalCloseButton />
          <ModalBody p={6} className="text-xs text-slate-900">
            {printPreviewOc && (
              <div className="space-y-4">
                <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
                  <div>
                    <span className="text-[10px] font-black uppercase text-emerald-700">FARMARED CHILE SpA · RUT 76.849.201-8</span>
                    <h3 className="text-lg font-black text-slate-900">ORDEN DE COMPRA OFICIAL</h3>
                  </div>
                  <div className="text-right">
                    <span className="font-mono font-black text-indigo-700 text-base block">{printPreviewOc.folio_oc}</span>
                    <Badge colorScheme="gray">{printPreviewOc.estado}</Badge>
                  </div>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <strong>Proveedor:</strong> {printPreviewOc.proveedor_nombre} ({printPreviewOc.proveedor_rut}) · <strong>Emisión:</strong> {printPreviewOc.fecha_emision}
                </div>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px]"><th className="py-2 px-3">ISP</th><th className="py-2 px-3">Producto</th><th className="py-2 px-3 text-center">Cant.</th><th className="py-2 px-3 text-right">Subtotal</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(printPreviewOc.detalles || []).map((d, i) => (
                      <tr key={i}><td className="py-2 px-3 font-mono font-bold">{d.codigo_isp}</td><td className="py-2 px-3">{d.producto_nombre}</td><td className="py-2 px-3 text-center font-mono">{d.cantidad_solicitada}</td><td className="py-2 px-3 text-right font-mono font-bold">{formatCLP(d.subtotal)}</td></tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setPrintPreviewOc(null)} className="px-4 py-2 bg-slate-200 text-slate-900 rounded-xl font-bold cursor-pointer">Cerrar</button>
                  <button type="button" onClick={() => exportOrderPDF(printPreviewOc)} className="px-4 py-2 bg-rose-600 text-white rounded-xl font-bold cursor-pointer">Descargar PDF Oficial</button>
                </div>
              </div>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}

export function PosControlledView({ data = [], integridad = true, filtroTipo, onChangeFiltro, onToast }) {
  const descargar = async (fmt) => {
    try {
      const rep = await apiFetch('api/reports/data.php?tipo=controlados_isp');
      if (fmt === 'pdf') exportPDF(rep, 'FarmaRed_Libro_ISP');
      else exportExcel(rep, 'FarmaRed_Libro_ISP');
      onToast(`Reporte Libro ISP (${fmt.toUpperCase()}) generado.`, 'success');
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white p-6 rounded-3xl flex flex-wrap justify-between items-center gap-4 shadow-lg">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-rose-600 text-white text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">D.S. 404 Psicotrópicos & D.S. 405 Estupefacientes</span>
            <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> {integridad ? 'Cadena SHA-256 Íntegra' : 'Alerta Integridad'}
            </span>
          </div>
          <h2 className="text-lg font-bold">Libro Electrónico Oficial de Medicamentos Controlados ISP</h2>
          <p className="text-xs text-slate-300">Registro append-only inmutable con firma del Químico Farmacéutico Regente.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={filtroTipo} onChange={(e) => onChangeFiltro(e.target.value)} className="px-3 py-2 bg-slate-800 border border-slate-600 text-white rounded-xl text-xs font-bold">
            <option value="TODOS">Todos los Controlados</option>
            <option value="PSICOTROPICO">Solo Psicotrópicos</option>
            <option value="ESTUPEFACIENTE">Solo Estupefacientes</option>
          </select>
          <button type="button" onClick={() => descargar('pdf')} className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl cursor-pointer">📄 PDF</button>
          <button type="button" onClick={() => descargar('xlsx')} className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl cursor-pointer">📊 Excel</button>
        </div>
      </div>

      <div className="clinical-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                <th className="py-3 px-4">Folio / Mov.</th>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Fármaco & Clasificación</th>
                <th className="py-3 px-4">Médico (RNPI)</th>
                <th className="py-3 px-4">Paciente / Proveedor</th>
                <th className="py-3 px-4 text-center">Cant.</th>
                <th className="py-3 px-4 text-center">Saldo</th>
                <th className="py-3 px-4">Firmado Q.F. / SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map(c => {
                const esIng = c.tipo_movimiento === 'INGRESO';
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900">{c.folio_receta}</div>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${esIng ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>{c.tipo_movimiento}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{c.fecha}</td>
                    <td className="py-3 px-4"><div className="font-bold text-slate-900">{c.producto_nombre}</div><div className="text-[10px] text-slate-500">{c.tipo_controlado} · {c.numero_lote}</div></td>
                    <td className="py-3 px-4"><div>{c.nombre_medico}</div><div className="text-[10px] font-mono text-slate-500">RNPI: {c.rnpi_medico}</div></td>
                    <td className="py-3 px-4"><div>{c.nombre_paciente}</div><div className="text-[10px] font-mono text-slate-500">{c.rut_paciente}</div></td>
                    <td className={`py-3 px-4 text-center font-mono font-bold ${esIng ? 'text-emerald-700' : 'text-rose-600'}`}>{esIng ? '+' : '-'}{c.cantidad}</td>
                    <td className="py-3 px-4 text-center font-mono font-black text-slate-900">{c.saldo_resultante}</td>
                    <td className="py-3 px-4"><div className="font-semibold text-slate-800 text-[11px]">{c.firmado_por_qf}</div><div className="font-mono text-[10px] text-emerald-700">{String(c.hash_sha256 || '').slice(0, 16)}...</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function PosDashboardAndCashView({ dashboardData = {}, cashData = {}, canViewDashboard = true, canOperateCash = true, onReloadCash, onToast }) {
  const k = dashboardData.kpis || {};
  const porCategoria = dashboardData.por_categoria || [];
  const porProducto = dashboardData.por_producto || [];
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [fondoInicial, setFondoInicial] = useState(50000);
  const [montoCierre, setMontoCierre] = useState('');

  const descargar = async (tipo, formato) => {
    try {
      const qs = new URLSearchParams({ tipo, desde, hasta }).toString();
      const rep = await apiFetch(`api/reports/data.php?${qs}`);
      if (formato === 'pdf') exportPDF(rep, `FarmaRed_${tipo}`);
      else exportExcel(rep, `FarmaRed_${tipo}`);
      onToast(`${formato.toUpperCase()} real generado: ${rep.titulo}`, 'success');
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const operarCaja = async (action) => {
    try {
      const body = action === 'abrir' ? { action, fondo_inicial: parseInt(fondoInicial, 10) || 50000 } : { action, total_declarado_ciego: parseInt(montoCierre, 10) || 0 };
      const json = await apiFetch('api/cash/action.php', { method: 'POST', body });
      onToast(json.message, 'success');
      setMontoCierre('');
      await onReloadCash?.();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const turnoActivo = cashData.turno_activo;

  return (
    <div className="space-y-5 animate-slide-up">
      {/* KPIs */}
      {canViewDashboard && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="clinical-card p-5 rounded-2xl">
          <span className="text-xs text-slate-500 font-semibold uppercase">Ingresos Acumulados</span>
          <p className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">{formatCLP(k.total_ingresos)}</p>
          <span className="text-xs text-emerald-600 font-bold">Hoy: {formatCLP(k.ventas_hoy)} ({k.transacciones_hoy || 0} ventas)</span>
        </div>
        <div className="clinical-card p-5 rounded-2xl">
          <span className="text-xs text-slate-500 font-semibold uppercase">DTE Emitidos (SII)</span>
          <p className="text-2xl font-black text-emerald-700 font-mono tabular-nums mt-1">{k.total_ventas || 0} docs</p>
          <span className="text-xs text-slate-500">{k.total_boletas || 0} Boletas · {k.total_facturas || 0} Facturas</span>
        </div>
        <div className="clinical-card p-5 rounded-2xl">
          <span className="text-xs text-slate-500 font-semibold uppercase">Beneficios & Convenios</span>
          <p className="text-2xl font-black text-sky-700 font-mono tabular-nums mt-1">{formatCLP(k.total_descuentos)}</p>
          <span className="text-xs text-sky-600 font-semibold">CENABAST: {formatCLP(k.ahorro_cenabast)}</span>
        </div>
        <div className="clinical-card p-5 rounded-2xl">
          <span className="text-xs text-slate-500 font-semibold uppercase">Stock & Alertas</span>
          <p className="text-2xl font-black text-amber-600 font-mono tabular-nums mt-1">{(k.lotes_criticos_30 || 0) + (k.productos_stock_bajo || 0)} alertas</p>
          <span className="text-xs text-slate-500">Vitrina: {k.stock_vitrina || 0} · Bodega: {k.stock_bodega || 0}</span>
        </div>
      </div>
      )}

      {/* CAJA DIARIA EN VIVO (Alcance PDF 1: "caja diaria") */}
      {canOperateCash && (
      <div className="clinical-card p-5 rounded-2xl border-l-4 border-l-emerald-600 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${turnoActivo ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Control de Caja Diaria & Arqueo de Turno</h3>
              <p className="text-xs text-slate-500">
                {turnoActivo
                  ? `Caja #${turnoActivo.id} ABIERTA desde ${turnoActivo.fecha_apertura} por ${turnoActivo.usuario_nombre || 'Cajero'}`
                  : 'Caja actualmente CERRADA. Inicie apertura para habilitar arqueo.'}
              </p>
            </div>
          </div>
          {turnoActivo ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-xl font-mono font-bold text-emerald-900">
                Esperado: {formatCLP(turnoActivo.total_esperado)}
              </div>
              <input
                type="number"
                value={montoCierre}
                onChange={(e) => setMontoCierre(e.target.value)}
                placeholder="Monto arqueo $"
                className="w-36 p-2 border border-slate-300 rounded-xl font-mono font-bold"
              />
              <button type="button" onClick={() => operarCaja('cerrar')} className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> Cierre Ciego
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <input type="number" value={fondoInicial} onChange={(e) => setFondoInicial(e.target.value)} className="w-32 p-2 border border-slate-300 rounded-xl font-mono font-bold" />
              <button type="button" onClick={() => operarCaja('abrir')} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer flex items-center gap-1">
                <Unlock className="w-3.5 h-3.5" /> Abrir Caja
              </button>
            </div>
          )}
        </div>
        {(cashData.desglose_pagos || []).length > 0 && (
          <div className="flex flex-wrap gap-2 text-xs pt-2 border-t border-slate-100">
            {cashData.desglose_pagos.map(dp => (
              <span key={dp.metodo_pago} className="px-3 py-1 bg-slate-100 rounded-lg font-mono text-slate-700 font-semibold">
                {dp.metodo_pago}: {dp.transacciones} tx · <strong>{formatCLP(dp.total)}</strong>
              </span>
            ))}
          </div>
        )}
      </div>
      )}

      {!canViewDashboard && (
        <div className="clinical-card p-4 rounded-2xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 flex items-center gap-2.5 font-semibold">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Su rol tiene acceso operativo únicamente a <strong>Control de Caja Diaria & Arqueo de Turno</strong>. Los indicadores comerciales globales, márgenes y reportes SII/ISP están restringidos a Administración y Químico Farmacéutico (RBAC).</span>
        </div>
      )}

      {/* CHARTS + STOCK POR CATEGORÍA + TOP PRODUCTOS */}
      {canViewDashboard && (
      <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="clinical-card p-5 rounded-2xl space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Stock Disponible vs Unidades Vendidas por Categoría</h3>
          <CategoryStockSalesChart categorias={porCategoria} dark={false} />
        </div>

        <div className="clinical-card p-5 rounded-2xl space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-emerald-600" /> Número de Stock por Categoría e Indicadores
          </h3>
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b font-bold text-slate-700">
                  <th className="py-2 px-3">Categoría</th>
                  <th className="py-2 px-3 text-center">SKU</th>
                  <th className="py-2 px-3 text-center">Vitrina</th>
                  <th className="py-2 px-3 text-center">Bodega</th>
                  <th className="py-2 px-3 text-center">Stock Total</th>
                  <th className="py-2 px-3 text-right">Vendido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {porCategoria.map(c => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-bold text-slate-800">{c.categoria}</td>
                    <td className="py-2 px-3 text-center font-mono">{c.total_productos}</td>
                    <td className="py-2 px-3 text-center font-mono text-emerald-700 font-bold">{c.stock_vitrina}</td>
                    <td className="py-2 px-3 text-center font-mono text-slate-600">{c.stock_bodega}</td>
                    <td className="py-2 px-3 text-center font-mono font-black text-slate-900">{c.stock_total}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-indigo-700">{formatCLP(c.monto_vendido)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* TOP PRODUCTOS + EXPORTACIONES */}
      <div className="clinical-card p-5 rounded-2xl space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Top Productos Vendidos y Rentabilidad</h3>
        <div className="overflow-x-auto max-h-60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b font-bold text-slate-700">
                <th className="py-2 px-3">Producto / Categoría</th>
                <th className="py-2 px-3 text-center">Unidades</th>
                <th className="py-2 px-3 text-right">Vendido</th>
                <th className="py-2 px-3 text-right">Margen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {porProducto.map(p => (
                <tr key={p.id}>
                  <td className="py-2 px-3 font-semibold text-slate-800">{p.nombre}<span className="block text-[10px] text-slate-400">{p.categoria}</span></td>
                  <td className="py-2 px-3 text-center font-mono font-bold">{p.unidades_vendidas}</td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">{formatCLP(p.monto_vendido)}</td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">{formatCLP(p.margen_estimado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* REPORT CENTER */}
      <div className="clinical-card p-5 rounded-2xl space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Centro de Reportes Exportables (PDF y Excel .xlsx Reales)</h3>
            <p className="text-xs text-slate-500">Generados en tiempo real desde MySQL para gestión administrativa, SII e ISP.</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="p-2 border border-slate-300 rounded-xl" />
            <span className="text-slate-400">a</span>
            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="p-2 border border-slate-300 rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            { id: 'ventas_sii', title: 'Libro de Ventas DTE (SII)', sub: 'Boletas y Facturas' },
            { id: 'controlados_isp', title: 'Controlados ISP (404/405)', sub: 'Psicotrópicos y Estup.' },
            { id: 'inventario_fefo', title: 'Inventario & Lotes FEFO', sub: 'Vitrina, Bodega y Caducidad' },
            { id: 'recetas', title: 'Recetas Médicas', sub: 'Saldos y Vigencias' },
            { id: 'ordenes_compra', title: 'Órdenes de Compra', sub: 'Proveedores y Recepciones' },
            { id: 'stock_por_categoria', title: 'Stock por Categoría', sub: 'Existencias Vitrina / Bodega' },
            { id: 'categoria_producto', title: 'Categorías y Productos', sub: 'Ventas y Margen Bruto' }
          ].map(rep => (
            <div key={rep.id} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center">
              <div><strong className="block text-slate-900">{rep.title}</strong><span className="text-slate-500">{rep.sub}</span></div>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => descargar(rep.id, 'pdf')} className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"><FileText className="w-3 h-3" /> PDF</button>
                <button type="button" onClick={() => descargar(rep.id, 'xlsx')} className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"><FileSpreadsheet className="w-3 h-3" /> Excel</button>
              </div>
            </div>
          ))}
        </div>
      </div>
      </>
      )}
    </div>
  );
}

export function PosSchedulesView({ turnos = [], onReload, onToast }) {
  const marcar = async (action) => {
    try {
      const json = await apiFetch('api/schedules/save.php', { method: 'POST', body: { action } });
      onToast(json.message, 'success');
      await onReload();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl flex flex-wrap justify-between items-center gap-4 shadow-lg">
        <div>
          <span className="text-xs text-indigo-300 font-bold uppercase flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Gestión de Personal</span>
          <h2 className="text-xl font-bold mt-1">Horarios, Reloj Control y Calendarios (Google / Apple .ics)</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => marcar('clock_in')} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Marcar Entrada</button>
          <button type="button" onClick={() => marcar('clock_out')} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-xl text-xs cursor-pointer">🚪 Marcar Salida</button>
          <a href="api/schedules/ical.php" target="_blank" rel="noreferrer" className="px-4 py-2 bg-white text-slate-900 font-extrabold rounded-xl text-xs">🍏 Exportar .ics</a>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {turnos.map(t => {
          const startIso = String(t.fecha_inicio || '').replace(' ', 'T').replace(/[-:]/g, '');
          const endIso = String(t.fecha_fin || '').replace(' ', 'T').replace(/[-:]/g, '');
          const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(t.titulo)}&dates=${startIso}/${endIso}&details=${encodeURIComponent(t.descripcion || '')}&location=${encodeURIComponent(t.ubicacion || '')}`;
          return (
            <div key={t.id} className="clinical-card p-4 rounded-2xl flex flex-col justify-between gap-3">
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">{t.trabajador_nombre} ({t.trabajador_rol})</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${t.estado_asistencia === 'PRESENTE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{t.estado_asistencia}</span>
                </div>
                <h4 className="font-bold text-sm text-slate-900">{t.titulo}</h4>
                <p className="text-xs text-indigo-700 font-mono mt-1">{t.fecha_inicio} → {String(t.fecha_fin || '').slice(11, 16)}</p>
                <p className="text-[11px] text-slate-500 mt-1">{t.ubicacion}</p>
              </div>
              <div className="flex gap-2 text-xs pt-2 border-t border-slate-100">
                <a href={gcal} target="_blank" rel="noreferrer" className="flex-1 py-1.5 text-center border border-slate-300 rounded-lg font-bold text-slate-700 hover:bg-slate-50">Google Cal</a>
                <a href={`api/schedules/ical.php?turno_id=${t.id}`} target="_blank" rel="noreferrer" className="flex-1 py-1.5 text-center bg-slate-900 text-white rounded-lg font-bold hover:bg-slate-800">Apple .ics</a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
