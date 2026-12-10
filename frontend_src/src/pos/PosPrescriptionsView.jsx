import React, { useEffect, useState } from 'react';
import {
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalCloseButton,
  Badge, Progress, Tooltip, Stat, StatLabel, StatNumber
} from '@chakra-ui/react';
import {
  FileCheck2, Upload, ShieldAlert, Eye, CheckCircle2, Users, History, Plus, FileText, UserPlus
} from 'lucide-react';
import { apiFetch, uploadFormData, validarRutChile, formatCLP } from '../shared/utils';

export default function PosPrescriptionsView({
  recetas = [],
  resumen = {},
  productos = [],
  convenios = [],
  user,
  showNewModal,
  onCloseNewModal,
  onOpenNewModal,
  onFilterChange,
  onReloadRecetas,
  onUseInPos,
  onToast
}) {
  const [subTab, setSubTab] = useState('recetas'); // recetas | entregas | pacientes
  const [filtroSaldo, setFiltroSaldo] = useState('TODAS');
  const [filtroTipo, setFiltroTipo] = useState('TODOS');
  const [filtroRut, setFiltroRut] = useState('');

  // Entregas / Historial
  const [entregas, setEntregas] = useState([]);
  // Pacientes
  const [pacientes, setPacientes] = useState([]);
  const [showPacModal, setShowPacModal] = useState(false);
  const [pacForm, setPacForm] = useState({ id: 0, rut: '', nombre: '', email: '', telefono: '', direccion: '', convenio_id: '', seguro_id: '', datos_sensibles: '' });

  // Nueva Receta Form
  const [rxForm, setRxForm] = useState({
    formato: 'FISICA',
    tipo_receta: 'SIMPLE',
    folio: '',
    archivo_adjunto: '',
    rut_paciente: '12.345.678-5',
    nombre_paciente: 'Juan Alberto Pérez Soto',
    rut_medico: '8.765.432-K',
    nombre_medico: 'Dr. Alejandro Morales',
    rnpi_medico: '44912',
    producto_id: '',
    fecha_emision: new Date().toISOString().slice(0, 10),
    vigencia_dias: 30,
    dosis_autorizada: 1,
    indicaciones: ''
  });
  const [uploadStatus, setUploadStatus] = useState({ state: 'idle', msg: '' });

  const esQf = user?.rol === 'ADMIN' || (user?.permisos || []).includes('visar_controlados');

  useEffect(() => {
    onFilterChange?.({ saldo: filtroSaldo, tipo: filtroTipo, rut: filtroRut });
  }, [filtroSaldo, filtroTipo, filtroRut]);

  const cargarEntregas = async () => {
    try {
      const json = await apiFetch('api/movements/list.php?limit=50');
      setEntregas(json.data || []);
    } catch (e) {}
  };

  const cargarPacientes = async () => {
    try {
      const json = await apiFetch('api/patients/list.php');
      setPacientes(json.data || []);
    } catch (e) {}
  };

  useEffect(() => {
    if (subTab === 'entregas') cargarEntregas();
    if (subTab === 'pacientes') cargarPacientes();
  }, [subTab]);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStatus({ state: 'uploading', msg: `Validando firma MIME de "${file.name}"...` });
    const fd = new FormData();
    fd.append('archivo', file);
    try {
      const json = await uploadFormData('api/prescriptions/upload.php', fd);
      setRxForm(prev => ({ ...prev, archivo_adjunto: json.file_name }));
      setUploadStatus({ state: 'ok', msg: json.message });
      onToast(json.message, 'success');
    } catch (err) {
      setRxForm(prev => ({ ...prev, archivo_adjunto: '' }));
      setUploadStatus({ state: 'error', msg: err.message });
      onToast(err.message, 'warning');
    }
  };

  const submitReceta = async (e) => {
    e.preventDefault();
    if (uploadStatus.state === 'error') {
      onToast('El archivo seleccionado fue rechazado por seguridad. Adjunte un PDF/JPG/PNG válido o cambie a Receta Física.', 'warning');
      return;
    }
    if (rxForm.formato === 'DIGITAL' && !rxForm.archivo_adjunto) {
      onToast('Para una Receta Digital debe adjuntar un archivo PDF, JPG o PNG validado.', 'warning');
      return;
    }
    if (!validarRutChile(rxForm.rut_paciente)) {
      onToast('RUT del paciente inválido (Módulo 11).', 'warning');
      return;
    }
    if (!validarRutChile(rxForm.rut_medico)) {
      onToast('RUT del médico prescriptor inválido (Módulo 11).', 'warning');
      return;
    }
    try {
      const json = await apiFetch('api/prescriptions/save.php', {
        method: 'POST',
        body: { ...rxForm, producto_id: rxForm.producto_id || null }
      });
      onToast(json.message, 'success');
      onCloseNewModal();
      setRxForm(prev => ({ ...prev, folio: '', indicaciones: '', archivo_adjunto: '' }));
      setUploadStatus({ state: 'idle', msg: '' });
      await onReloadRecetas();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const visarQF = async (id) => {
    try {
      const json = await apiFetch('api/prescriptions/save.php', {
        method: 'POST',
        body: { action: 'visar', id }
      });
      onToast(json.message, 'success');
      await onReloadRecetas();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const guardarPaciente = async (e) => {
    e.preventDefault();
    if (!validarRutChile(pacForm.rut)) {
      onToast('RUT de paciente inválido (Módulo 11).', 'warning');
      return;
    }
    try {
      const json = await apiFetch('api/patients/save.php', {
        method: 'POST',
        body: { ...pacForm, convenio_id: pacForm.convenio_id || null, seguro_id: pacForm.seguro_id || null }
      });
      onToast(json.message, 'success');
      setShowPacModal(false);
      await cargarPacientes();
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-white border border-slate-200 rounded-2xl shadow-xs text-xs font-bold">
          <button
            type="button"
            onClick={() => setSubTab('recetas')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              subTab === 'recetas' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCheck2 className="w-4 h-4" /> Recetas Médicas & Saldos
          </button>
          <button
            type="button"
            onClick={() => setSubTab('entregas')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              subTab === 'entregas' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4" /> Seguimiento de Entregas (Retiros Terceros)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pacientes')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              subTab === 'pacientes' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" /> Directorio de Pacientes (AES-256)
          </button>
        </div>

        {subTab === 'recetas' && (
          <button
            type="button"
            onClick={onOpenNewModal}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs cursor-pointer flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Registrar Receta (Física / Digital)
          </button>
        )}
        {subTab === 'pacientes' && (
          <button
            type="button"
            onClick={() => {
              setPacForm({ id: 0, rut: '', nombre: '', email: '', telefono: '', direccion: '', convenio_id: '', seguro_id: '', datos_sensibles: '' });
              setShowPacModal(true);
            }}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold rounded-xl text-xs cursor-pointer flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" /> Nuevo Paciente
          </button>
        )}
      </div>

      {/* SUBTAB 1: RECETAS MÉDICAS */}
      {subTab === 'recetas' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Stat className="clinical-card p-4 rounded-2xl"><StatLabel className="text-xs text-slate-500">Total Recetas</StatLabel><StatNumber className="text-2xl font-black text-slate-900 font-mono tabular-nums">{resumen.total || 0}</StatNumber></Stat>
            <Stat className="clinical-card p-4 rounded-2xl border-emerald-200"><StatLabel className="text-xs text-emerald-700 font-semibold">Con Saldo Vigente</StatLabel><StatNumber className="text-2xl font-black text-emerald-700 font-mono tabular-nums">{resumen.con_saldo || 0}</StatNumber></Stat>
            <Stat className="clinical-card p-4 rounded-2xl"><StatLabel className="text-xs text-slate-500">Sin Saldo (Cerradas)</StatLabel><StatNumber className="text-2xl font-black text-slate-700 font-mono tabular-nums">{resumen.sin_saldo || 0}</StatNumber></Stat>
            <Stat className="clinical-card p-4 rounded-2xl border-amber-200"><StatLabel className="text-xs text-amber-700 font-semibold">Caducadas</StatLabel><StatNumber className="text-2xl font-black text-amber-600 font-mono tabular-nums">{resumen.caducadas || 0}</StatNumber></Stat>
            <Stat className="clinical-card p-4 rounded-2xl border-rose-200"><StatLabel className="text-xs text-rose-700 font-semibold">Retenidas / Cheque</StatLabel><StatNumber className="text-2xl font-black text-rose-700 font-mono tabular-nums">{resumen.controladas || 0}</StatNumber></Stat>
          </div>

          <div className="clinical-card p-4 rounded-2xl flex flex-wrap items-center gap-2 text-xs">
            <select value={filtroSaldo} onChange={(e) => setFiltroSaldo(e.target.value)} className="p-2 border border-slate-300 rounded-xl font-bold bg-white">
              <option value="TODAS">Todas las recetas</option>
              <option value="CON_SALDO">Con Control de Saldo (Activas)</option>
              <option value="SIN_SALDO">Sin Saldo (Cerradas)</option>
              <option value="CADUCADA">Caducadas</option>
            </select>
            <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className="p-2 border border-slate-300 rounded-xl font-semibold bg-white">
              <option value="TODOS">Todos los tipos</option>
              <option value="SIMPLE">Receta Simple</option>
              <option value="RETENIDA">Receta Retenida</option>
              <option value="CHEQUE">Receta Cheque</option>
            </select>
            <input
              type="text"
              value={filtroRut}
              onChange={(e) => setFiltroRut(e.target.value)}
              placeholder="Buscar RUT paciente..."
              className="p-2 border border-slate-300 rounded-xl font-mono"
            />
          </div>

          <div className="clinical-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                    <th className="py-3 px-4">Folio / Formato</th>
                    <th className="py-3 px-4">Paciente (RUT)</th>
                    <th className="py-3 px-4">Médico (RNPI)</th>
                    <th className="py-3 px-4">Medicamento</th>
                    <th className="py-3 px-4">Tipo / Vigencia</th>
                    <th className="py-3 px-4 text-center">Saldo Dosis</th>
                    <th className="py-3 px-4 text-center">Estado / Visado Q.F.</th>
                    <th className="py-3 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recetas.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-slate-400">No hay recetas para el filtro seleccionado.</td></tr>
                  ) : (
                    recetas.map(r => {
                      const necesitaVisado = ['RETENIDA', 'CHEQUE'].includes(r.tipo_receta) && !r.visado_por_qf;
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-slate-900">{r.folio}</div>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${r.formato === 'DIGITAL' ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>
                                {r.formato}
                              </span>
                              {r.archivo_adjunto && (
                                <a
                                  href={`api/prescriptions/view_file.php?file=${encodeURIComponent(r.archivo_adjunto)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold hover:underline inline-flex items-center gap-0.5"
                                >
                                  <Eye className="w-3 h-3" /> Adjunto
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{r.nombre_paciente}</div>
                            <div className="font-mono text-[11px] text-slate-500">{r.rut_paciente}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{r.nombre_medico}</div>
                            <div className="font-mono text-[10px] text-slate-500">RNPI: {r.rnpi_medico}</div>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800">{r.producto_nombre || 'Prescripción General'}</td>
                          <td className="py-3 px-4">
                            <span className={`font-bold ${r.tipo_receta !== 'SIMPLE' ? 'text-rose-700' : 'text-slate-700'}`}>{r.tipo_receta}</span>
                            <div className="text-[10px] text-slate-500">Vence: {r.fecha_vencimiento}</div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className={`font-mono font-black tabular-nums ${Number(r.dosis_restante) > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                              {r.dosis_restante} / {r.dosis_autorizada}
                            </div>
                            <Progress
                              value={Math.round((Number(r.dosis_restante) / Math.max(1, Number(r.dosis_autorizada))) * 100)}
                              size="xs"
                              colorScheme={Number(r.dosis_restante) > 0 ? 'emerald' : 'gray'}
                              borderRadius="full"
                              mt={1}
                              maxW="68px"
                              mx="auto"
                            />
                          </td>
                          <td className="py-3 px-4 text-center space-y-1">
                            <Badge
                              colorScheme={
                                r.estado === 'ACTIVA' ? 'emerald' :
                                r.estado === 'DISPENSADA_PARCIAL' ? 'blue' :
                                r.estado === 'CERRADA_SIN_SALDO' ? 'gray' : 'red'
                              }
                              variant="subtle"
                              px={2}
                              py={0.5}
                              borderRadius="full"
                              fontSize="10px"
                            >
                              {r.estado}
                            </Badge>
                            {r.visado_por_qf_nombre ? (
                              <div className="text-[10px] text-emerald-700 font-bold">✓ Visada: {r.visado_por_qf_nombre}</div>
                            ) : necesitaVisado ? (
                              <div className="text-[10px] text-amber-700 font-bold">Pendiente Q.F.</div>
                            ) : null}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex justify-center gap-1">
                              {necesitaVisado && esQf && (
                                <button type="button" onClick={() => visarQF(r.id)} className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold text-[10px] cursor-pointer">
                                  Visar Q.F.
                                </button>
                              )}
                              {Number(r.dosis_restante) > 0 && r.estado !== 'CADUCADA' && (
                                <button type="button" onClick={() => onUseInPos?.(r)} className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-[10px] cursor-pointer">
                                  Usar en POS
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* SUBTAB 2: SEGUIMIENTO DE ENTREGAS Y RETIRO TERCEROS */}
      {subTab === 'entregas' && (
        <div className="clinical-card rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex justify-between items-center">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Trazabilidad de Entregas & Retiro de Medicamentos</h3>
              <p className="text-xs text-slate-500">Registro histórico completo indicando titular, receta utilizada y retiro por tercero autorizado (ej. Retira Padre).</p>
            </div>
            <button type="button" onClick={cargarEntregas} className="px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer">
              Actualizar
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                  <th className="py-3 px-4">Folio DTE</th>
                  <th className="py-3 px-4">Fecha / Cajero</th>
                  <th className="py-3 px-4">Paciente Titular</th>
                  <th className="py-3 px-4">Quién Retira (Trazabilidad)</th>
                  <th className="py-3 px-4">Medicamentos / Receta</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entregas.map(m => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-emerald-700">
                      #{m.folio_dte}
                      <span className="block text-[10px] text-slate-400">{Number(m.codigo_sii) === 33 ? 'FACTURA 33' : 'BOLETA 39'}</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-slate-700">{m.fecha_hora}</div>
                      <div className="text-[10px] text-slate-500">{m.cajero_nombre}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{m.nombre_cliente}</div>
                      <div className="font-mono text-[10px] text-slate-500">{m.rut_cliente}</div>
                    </td>
                    <td className="py-3 px-4">
                      {Number(m.es_tercero) === 1 && m.nombre_receptor_tercero ? (
                        <div className="p-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900">
                          <span className="font-extrabold block">👥 {m.relacion_receptor_tercero || 'Tercero'}: {m.nombre_receptor_tercero}</span>
                          <span className="font-mono text-[10px]">{m.rut_receptor_tercero} · {m.telefono_receptor || 'Sin tel.'}</span>
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold text-[11px]">✓ Retira Titular</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700 max-w-xs truncate" title={m.items_resumen || ''}>{m.items_resumen || 'Detalle DTE'}</div>
                      {m.receta_folio && <span className="text-[10px] font-mono text-sky-700 font-bold">Receta: {m.receta_folio}</span>}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-black text-slate-900 tabular-nums">{formatCLP(m.copago_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: DIRECTORIO DE PACIENTES (AES-256-GCM) */}
      {subTab === 'pacientes' && (
        <div className="clinical-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                  <th className="py-3 px-4">RUT</th>
                  <th className="py-3 px-4">Nombre Paciente</th>
                  <th className="py-3 px-4">Contacto</th>
                  <th className="py-3 px-4">Previsión / Seguro</th>
                  <th className="py-3 px-4">Notas Clínicas (AES-256-GCM)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pacientes.map(p => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.rut}</td>
                    <td className="py-3 px-4 font-bold text-slate-800">{p.nombre}</td>
                    <td className="py-3 px-4 text-slate-600">{p.telefono || '-'} <div className="text-[10px] text-slate-400">{p.email || ''}</div></td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold text-[10px]">{p.convenio_nombre || 'Particular'}</span>
                      {p.seguro_nombre && <span className="ml-1 px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-bold text-[10px]">{p.seguro_nombre}</span>}
                    </td>
                    <td className="py-3 px-4 text-[11px] font-mono text-slate-500">
                      {p.datos_sensibles ? p.datos_sensibles : '🔒 Cifrado (Solo Admin/QF)'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CHAKRA MODAL NUEVA RECETA CON SUBIDA SEGURA REAL */}
      <Modal isOpen={showNewModal} onClose={onCloseNewModal} isCentered scrollBehavior="inside" size="xl" motionPreset="slideInBottom">
        <ModalOverlay bg="blackAlpha.700" backdropFilter="blur(6px)" />
        <ModalContent borderRadius="24px" className="shadow-2xl border border-slate-200">
          <ModalHeader borderBottomWidth="1px" borderColor="slate.200" pb={3}>
            <h3 className="text-base font-bold text-slate-900">Registrar y Validar Receta Médica</h3>
            <p className="text-xs font-normal text-slate-500">RUT Módulo 11, médico RNPI, archivo validado anti-spoofing y cifrado AES-256-GCM.</p>
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody py={4}>
            <form id="rx-new-form" onSubmit={submitReceta} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Formato:</label>
                  <select value={rxForm.formato} onChange={(e) => { const fmt = e.target.value; setRxForm({ ...rxForm, formato: fmt, ...(fmt === 'FISICA' ? { archivo_adjunto: '' } : {}) }); if (fmt === 'FISICA') setUploadStatus({ state: 'idle', msg: '' }); }} className="w-full p-2 border border-slate-300 rounded-xl bg-white font-bold">
                    <option value="FISICA">Receta Física</option>
                    <option value="DIGITAL">Receta Digital (Subir Archivo)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tipo Receta:</label>
                  <select value={rxForm.tipo_receta} onChange={(e) => setRxForm({ ...rxForm, tipo_receta: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl bg-white font-bold">
                    <option value="SIMPLE">Simple</option>
                    <option value="RETENIDA">Retenida (Psicotrópico)</option>
                    <option value="CHEQUE">Cheque (Estupefaciente)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Folio Receta:</label>
                  <input type="text" value={rxForm.folio} onChange={(e) => setRxForm({ ...rxForm, folio: e.target.value })} placeholder="Auto (REC-2026-...)" className="w-full p-2 border border-slate-300 rounded-xl font-mono" />
                </div>
              </div>

              {rxForm.formato === 'DIGITAL' && (
                <div className="p-3 bg-sky-50 border border-sky-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-sky-950 flex items-center gap-1.5">
                      <Upload className="w-4 h-4 text-sky-600" />
                      Adjuntar Receta Digital (Validación estricta PDF / JPG / PNG, máx 5 MB)
                    </label>
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={handleFileUpload}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-sky-600 file:text-white hover:file:bg-sky-700 cursor-pointer"
                  />
                  {uploadStatus.state !== 'idle' && (
                    <div className={`p-2 rounded-xl text-[11px] font-bold flex items-center gap-1.5 ${
                      uploadStatus.state === 'ok' ? 'bg-emerald-100 text-emerald-800' :
                      uploadStatus.state === 'error' ? 'bg-rose-100 text-rose-800' : 'bg-white text-sky-800'
                    }`}>
                      {uploadStatus.state === 'error' ? <ShieldAlert className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      <span>{uploadStatus.msg}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="block font-bold text-slate-700 mb-1">RUT Paciente *</label><input type="text" required value={rxForm.rut_paciente} onChange={(e) => setRxForm({ ...rxForm, rut_paciente: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl font-mono" /></div>
                <div><label className="block font-bold text-slate-700 mb-1">Nombre Paciente *</label><input type="text" required value={rxForm.nombre_paciente} onChange={(e) => setRxForm({ ...rxForm, nombre_paciente: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl" /></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className="block font-bold text-slate-700 mb-1">RUT Médico *</label><input type="text" required value={rxForm.rut_medico} onChange={(e) => setRxForm({ ...rxForm, rut_medico: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl font-mono" /></div>
                <div><label className="block font-bold text-slate-700 mb-1">Nombre Médico *</label><input type="text" required value={rxForm.nombre_medico} onChange={(e) => setRxForm({ ...rxForm, nombre_medico: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl" /></div>
                <div><label className="block font-bold text-slate-700 mb-1">RNPI Médico *</label><input type="text" required value={rxForm.rnpi_medico} onChange={(e) => setRxForm({ ...rxForm, rnpi_medico: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl font-mono" /></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Medicamento:</label>
                  <select value={rxForm.producto_id} onChange={(e) => setRxForm({ ...rxForm, producto_id: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl bg-white">
                    <option value="">Prescripción General</option>
                    {productos.filter(p => p.tipo_producto === 'MEDICAMENTO').map(p => (
                      <option key={p.id} value={p.id}>{p.nombre}{Number(p.es_controlado) === 1 ? ' [ISP]' : ''}</option>
                    ))}
                  </select>
                </div>
                <div><label className="block font-bold text-slate-700 mb-1">Emisión *</label><input type="date" required value={rxForm.fecha_emision} onChange={(e) => setRxForm({ ...rxForm, fecha_emision: e.target.value })} className="w-full p-2 border border-slate-300 rounded-xl" /></div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Días / Dosis</label>
                  <div className="flex gap-1">
                    <input type="number" min="1" max="180" value={rxForm.vigencia_dias} onChange={(e) => setRxForm({ ...rxForm, vigencia_dias: e.target.value })} className="w-1/2 p-2 border border-slate-300 rounded-xl font-mono" />
                    <input type="number" min="1" max="12" value={rxForm.dosis_autorizada} onChange={(e) => setRxForm({ ...rxForm, dosis_autorizada: e.target.value })} className="w-1/2 p-2 border border-slate-300 rounded-xl font-mono" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Indicaciones / Posología (cifrado AES-256-GCM):</label>
                <textarea rows={2} value={rxForm.indicaciones} onChange={(e) => setRxForm({ ...rxForm, indicaciones: e.target.value })} placeholder="Ej. 1 comprimido cada 12 horas por 10 días" className="w-full p-2 border border-slate-300 rounded-xl" />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={onCloseNewModal} className="px-4 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-700 cursor-pointer">Cancelar</button>
                <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold cursor-pointer">Guardar y Validar Receta</button>
              </div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>

      {/* CHAKRA MODAL NUEVO PACIENTE */}
      <Modal isOpen={showPacModal} onClose={() => setShowPacModal(false)} isCentered size="md" motionPreset="slideInBottom">
        <ModalOverlay bg="blackAlpha.700" backdropFilter="blur(6px)" />
        <ModalContent borderRadius="24px" p={2} className="shadow-2xl border border-slate-200">
          <ModalHeader fontSize="md" fontWeight="bold" color="slate.900" pb={2}>
            Registrar Paciente (AES-256-GCM)
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={5} className="text-xs">
            <form onSubmit={guardarPaciente} className="space-y-3">
              <div><label className="block font-bold mb-1">RUT *</label><input type="text" required value={pacForm.rut} onChange={(e) => setPacForm({ ...pacForm, rut: e.target.value })} placeholder="15.321.456-7" className="w-full p-2 border rounded-xl font-mono" /></div>
              <div><label className="block font-bold mb-1">Nombre Completo *</label><input type="text" required value={pacForm.nombre} onChange={(e) => setPacForm({ ...pacForm, nombre: e.target.value })} className="w-full p-2 border rounded-xl" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block font-bold mb-1">Teléfono</label><input type="text" value={pacForm.telefono} onChange={(e) => setPacForm({ ...pacForm, telefono: e.target.value })} className="w-full p-2 border rounded-xl" /></div>
                <div><label className="block font-bold mb-1">Email</label><input type="email" value={pacForm.email} onChange={(e) => setPacForm({ ...pacForm, email: e.target.value })} className="w-full p-2 border rounded-xl" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Previsión</label>
                  <select value={pacForm.convenio_id} onChange={(e) => setPacForm({ ...pacForm, convenio_id: e.target.value })} className="w-full p-2 border rounded-xl bg-white">
                    <option value="">Particular</option>
                    {convenios.filter(c => c.tipo !== 'SEGURO_COMPLEMENTARIO').map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Seguro Comp.</label>
                  <select value={pacForm.seguro_id} onChange={(e) => setPacForm({ ...pacForm, seguro_id: e.target.value })} className="w-full p-2 border rounded-xl bg-white">
                    <option value="">Ninguno</option>
                    {convenios.filter(c => c.tipo === 'SEGURO_COMPLEMENTARIO').map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Antecedentes Clínicos Sensibles (Cifrado AES-256-GCM):</label>
                <textarea rows={2} value={pacForm.datos_sensibles} onChange={(e) => setPacForm({ ...pacForm, datos_sensibles: e.target.value })} placeholder="Ej. Alergia a penicilina, paciente crónico hipertenso" className="w-full p-2 border rounded-xl" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowPacModal(false)} className="px-4 py-2 bg-slate-100 rounded-xl font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">Guardar Ficha</button>
              </div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}
