import React, { useMemo, useState } from 'react';
import {
  Switch, Kbd, Badge, Progress, Tooltip, Modal, ModalOverlay, ModalContent, ModalBody, ModalCloseButton,
  Stepper, Step, StepIndicator, StepStatus, StepIcon, StepNumber, StepTitle, StepSeparator,
  Tabs, TabList, Tab, InputGroup, InputLeftElement, InputRightElement, Input
} from '@chakra-ui/react';
import { motion } from 'framer-motion';
import {
  Search, ShieldCheck, UserPlus, Receipt, Building2, CreditCard, Banknote, Landmark,
  Plus, Minus, Trash2, CheckCircle2, AlertCircle, FileText, Users, Sparkles, Tag
} from 'lucide-react';
import { apiFetch, formatCLP, validarRutChile, formatearRutChile, exportDtePDF } from '../shared/utils';

export default function PosSalesView({
  productos = [],
  categorias = [],
  convenios = [],
  recetas = [],
  user,
  onReloadAll,
  onOpenNewRx,
  onToast
}) {
  const [tipoDte, setTipoDte] = useState('BOLETA_ELECTRONICA');
  const [rut, setRut] = useState('12.345.678-5');
  const [nombre, setNombre] = useState('Juan Alberto Pérez Soto');
  const [giro, setGiro] = useState('');
  const [direccion, setDireccion] = useState('');
  const [convenioId, setConvenioId] = useState('');
  const [seguroId, setSeguroId] = useState('');
  const [descComercial, setDescComercial] = useState(0);
  const [recetaId, setRecetaId] = useState('');
  const [bannerMsg, setBannerMsg] = useState('Valide el RUT del beneficiario para calcular cobertura Isapre / Seguro y recetas vigentes.');

  // Retiro por Tercero Autorizado (Alcance: "ej. Retira Padre")
  const [esTercero, setEsTercero] = useState(false);
  const [relacionTercero, setRelacionTercero] = useState('Padre');
  const [rutTercero, setRutTercero] = useState('');
  const [nombreTercero, setNombreTercero] = useState('');
  const [telefonoTercero, setTelefonoTercero] = useState('');

  // Catálogo & Carrito
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('TODOS');
  const [filtroCatId, setFiltroCatId] = useState('TODAS');
  const [cart, setCart] = useState([]);
  const [metodoPago, setMetodoPago] = useState('TARJETA_DEBITO');
  const [cashReceived, setCashReceived] = useState('');
  const [processing, setProcessing] = useState(false);
  const [dteModal, setDteModal] = useState(null);

  const rutValido = useMemo(() => validarRutChile(rut), [rut]);
  const rutTerceroValido = useMemo(() => !esTercero || !rutTercero.trim() || validarRutChile(rutTercero), [esTercero, rutTercero]);

  const recetasActivas = useMemo(
    () => recetas.filter(r => Number(r.dosis_restante) > 0 && ['ACTIVA', 'DISPENSADA_PARCIAL'].includes(r.estado)),
    [recetas]
  );

  const validarCobertura = async () => {
    if (!rutValido) {
      onToast('RUT del paciente inválido según Módulo 11.', 'warning');
      return;
    }
    try {
      const json = await apiFetch('api/agreements/validate.php', {
        method: 'POST',
        body: { rut, convenio_id: convenioId || null, seguro_id: seguroId || null }
      });
      setRut(json.rut_formateado);
      if (json.paciente) {
        setNombre(json.paciente.nombre);
        if (json.paciente.convenio_id && !convenioId) setConvenioId(String(json.paciente.convenio_id));
        if (json.paciente.seguro_id && !seguroId) setSeguroId(String(json.paciente.seguro_id));
      }
      setBannerMsg(
        json.mensaje + (json.recetas_activas?.length ? ` • ${json.recetas_activas.length} receta(s) activa(s) con saldo.` : '')
      );
      onToast(json.mensaje, 'success');
    } catch (err) {
      onToast(err.message, 'warning');
    }
  };

  const productosFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return productos.filter(p => {
      const matchTipo =
        filtroTipo === 'TODOS' ||
        (filtroTipo === 'MEDICAMENTO' && p.tipo_producto === 'MEDICAMENTO') ||
        (filtroTipo === 'INSUMO' && p.tipo_producto === 'INSUMO') ||
        (filtroTipo === 'CONTROLADO' && Number(p.es_controlado) === 1) ||
        (filtroTipo === 'CENABAST' && Number(p.es_cenabast) === 1);
      const matchCat = filtroCatId === 'TODAS' || String(p.categoria_id) === String(filtroCatId);
      const matchSearch =
        !q ||
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.principio_activo || '').toLowerCase().includes(q) ||
        (p.laboratorio || '').toLowerCase().includes(q) ||
        (p.codigo_barra || '').includes(q) ||
        (p.codigo_isp || '').toLowerCase().includes(q);
      return matchTipo && matchCat && matchSearch;
    });
  }, [productos, filtroTipo, filtroCatId, busqueda]);

  const agregarAlCarro = (prod) => {
    const maxDisp = Number(prod.total_vitrina || 0) + Number(prod.total_bodega || 0);
    if (maxDisp <= 0) {
      onToast('Producto sin stock vigente disponible.', 'warning');
      return;
    }
    setCart(prev => {
      const ex = prev.find(i => i.producto_id === prod.id);
      if (ex) {
        if (ex.cantidad >= maxDisp) {
          onToast(`Stock máximo vigente alcanzado (${maxDisp} un.)`, 'warning');
          return prev;
        }
        return prev.map(i => (i.producto_id === prod.id ? { ...i, cantidad: i.cantidad + 1 } : i));
      }
      return [...prev, { producto_id: prod.id, cantidad: 1 }];
    });
  };

  const cambiarCantidad = (prodId, delta) => {
    const prod = productos.find(p => p.id === prodId);
    const maxDisp = prod ? Number(prod.total_vitrina || 0) + Number(prod.total_bodega || 0) : 999;
    setCart(prev =>
      prev
        .map(i => {
          if (i.producto_id !== prodId) return i;
          const next = i.cantidad + delta;
          if (next > maxDisp) {
            onToast(`Stock máximo vigente: ${maxDisp} un.`, 'warning');
            return { ...i, cantidad: maxDisp };
          }
          return { ...i, cantidad: next };
        })
        .filter(i => i.cantidad > 0)
    );
  };

  const totales = useMemo(() => {
    let subtotalBruto = 0;
    let ahorroCenabast = 0;
    let subtotalPostCenabast = 0;

    cart.forEach(item => {
      const p = productos.find(x => Number(x.id) === Number(item.producto_id));
      if (!p) return;
      const pLista = Number(p.precio_venta);
      let pEfectivo = pLista;
      if (Number(p.es_cenabast) === 1 && p.precio_cenabast_max && pLista > Number(p.precio_cenabast_max)) {
        ahorroCenabast += (pLista - Number(p.precio_cenabast_max)) * item.cantidad;
        pEfectivo = Number(p.precio_cenabast_max);
      }
      subtotalBruto += pLista * item.cantidad;
      subtotalPostCenabast += pEfectivo * item.cantidad;
    });

    const pctCom = Math.max(0, Math.min(50, Number(descComercial) || 0));
    const descCom = Math.round(subtotalPostCenabast * (pctCom / 100));
    const baseTrasCom = Math.max(0, subtotalPostCenabast - descCom);

    const convObj = convenios.find(c => String(c.id) === String(convenioId));
    let descIsapre = 0;
    if (convObj) {
      descIsapre = Math.round(baseTrasCom * (Number(convObj.porcentaje_descuento) / 100));
      if (convObj.tope_monto) descIsapre = Math.min(descIsapre, Number(convObj.tope_monto));
      descIsapre = Math.min(baseTrasCom, descIsapre);
    }
    const baseTrasIsapre = Math.max(0, baseTrasCom - descIsapre);

    const segObj = convenios.find(c => String(c.id) === String(seguroId));
    let descSeguro = 0;
    if (segObj) {
      descSeguro = Math.round(baseTrasIsapre * (Number(segObj.porcentaje_descuento) / 100));
      if (segObj.tope_monto) descSeguro = Math.min(descSeguro, Number(segObj.tope_monto));
      descSeguro = Math.min(baseTrasIsapre, descSeguro);
    }

    const totalPagar = Math.max(0, baseTrasIsapre - descSeguro);
    return { subtotalBruto, ahorroCenabast, descCom, descIsapre, descSeguro, totalPagar };
  }, [cart, productos, convenios, convenioId, seguroId, descComercial]);

  const requiereRecetaEnCarro = useMemo(
    () =>
      cart.some(it => {
        const p = productos.find(x => Number(x.id) === Number(it.producto_id));
        return p && (Number(p.es_controlado) === 1 || Number(p.requiere_receta) === 1);
      }),
    [cart, productos]
  );

  const procesarVenta = async () => {
    if (cart.length === 0) {
      onToast('Agregue al menos un producto al ticket.', 'warning');
      return;
    }
    if (!rutValido) {
      onToast('RUT del cliente inválido (Módulo 11).', 'warning');
      return;
    }
    if (esTercero && (!nombreTercero.trim() || !rutTercero.trim() || !rutTerceroValido)) {
      onToast('Complete RUT válido y nombre del tercero que retira (ej. Padre / Apoderado).', 'warning');
      return;
    }

    setProcessing(true);
    try {
      const json = await apiFetch('api/pos/checkout.php', {
        method: 'POST',
        body: {
          items: cart,
          tipo_dte: tipoDte,
          rut_cliente: rut,
          nombre_cliente: nombre || 'Cliente Mostrador',
          receptor_razon_social: tipoDte === 'FACTURA_ELECTRONICA' ? nombre : null,
          receptor_giro: tipoDte === 'FACTURA_ELECTRONICA' ? giro : null,
          receptor_direccion: tipoDte === 'FACTURA_ELECTRONICA' ? direccion : null,
          convenio_id: convenioId || null,
          seguro_id: seguroId || null,
          descuento_comercial_pct: Number(descComercial) || 0,
          receta_id: recetaId || null,
          metodo_pago: metodoPago,
          es_tercero: esTercero ? 1 : 0,
          rut_receptor_tercero: esTercero ? formatearRutChile(rutTercero) : null,
          nombre_receptor_tercero: esTercero ? nombreTercero.trim() : null,
          relacion_receptor_tercero: esTercero ? relacionTercero : null,
          telefono_receptor: esTercero ? telefonoTercero.trim() : null
        }
      });
      setDteModal(json.dte);
      onToast(json.message, 'success');
      setCart([]);
      setCashReceived('');
      await onReloadAll?.();
    } catch (err) {
      onToast(err.message, 'warning');
    } finally {
      setProcessing(false);
    }
  };

  // Guided workflow step indicator (Chakra UI Stepper)
  const chakraStepIndex = dteModal ? 4 : cart.length === 0 ? (rutValido ? 1 : 0) : requiereRecetaEnCarro && !recetaId ? 1 : 3;
  const filterTabs = [
    { id: 'TODOS', label: 'Todos' },
    { id: 'MEDICAMENTO', label: '💊 Medicamentos' },
    { id: 'INSUMO', label: '🩹 Insumos' },
    { id: 'CONTROLADO', label: '🔴 Controlados ISP' },
    { id: 'CENABAST', label: '🏛️ Ley CENABAST' }
  ];
  const filterTabIdx = Math.max(0, filterTabs.findIndex(f => f.id === filtroTipo));

  return (
    <div className="space-y-5 animate-slide-up">
      {/* Guided Process Stepper (Chakra UI Stepper) */}
      <div className="clinical-card rounded-2xl p-3 sm:px-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex-1 min-w-[260px]">
          <Stepper index={chakraStepIndex} colorScheme="emerald" size="xs" gap="3">
            {[
              { title: 'RUT & Convenio' },
              { title: 'Receta & Retiro' },
              { title: 'Catálogo FEFO' },
              { title: 'Emitir DTE' }
            ].map((st, idx) => (
              <Step key={idx}>
                <StepIndicator>
                  <StepStatus complete={<StepIcon />} incomplete={<StepNumber />} active={<StepNumber />} />
                </StepIndicator>
                <StepTitle className="!text-[11px] !font-bold text-slate-800 whitespace-nowrap">{st.title}</StepTitle>
                <StepSeparator />
              </Step>
            ))}
          </Stepper>
        </div>
        <span className="text-[11px] font-mono text-slate-500 shrink-0">
          Cajero: <strong className="text-slate-800">{user?.nombre}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-8 space-y-4">
          {/* 1. Patient, DTE & Pickup */}
          <div className="clinical-card rounded-2xl p-5 space-y-3.5">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                1. Cliente / Beneficiario, DTE & Trazabilidad de Entrega
              </h2>
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTipoDte('BOLETA_ELECTRONICA')}
                  className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer ${
                    tipoDte === 'BOLETA_ELECTRONICA'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" /> Boleta (39)
                </button>
                <button
                  type="button"
                  onClick={() => setTipoDte('FACTURA_ELECTRONICA')}
                  className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer ${
                    tipoDte === 'FACTURA_ELECTRONICA'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" /> Factura (33)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
              <div className="sm:col-span-4">
                <label className="block font-semibold text-slate-700 mb-1">RUT Cliente (Módulo 11)</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={rut}
                    onChange={(e) => setRut(e.target.value)}
                    className="w-full font-mono font-bold px-3 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={validarCobertura}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl whitespace-nowrap cursor-pointer"
                  >
                    Validar
                  </button>
                </div>
                <span className={`text-[10px] font-semibold block mt-0.5 ${rutValido ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {rutValido ? `✓ RUT válido (${formatearRutChile(rut)})` : '✕ Dígito verificador inválido'}
                </span>
              </div>

              <div className="sm:col-span-4">
                <label className="block font-semibold text-slate-700 mb-1">Nombre / Razón Social</label>
                <input
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-medium outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-semibold text-slate-700 mb-1">Previsión / Isapre / Fonasa</label>
                <select
                  value={convenioId}
                  onChange={(e) => setConvenioId(e.target.value)}
                  className="w-full font-bold px-3 py-2 border border-slate-300 rounded-xl bg-white text-emerald-800 outline-none"
                >
                  <option value="">Particular (Sin Convenio)</option>
                  {convenios
                    .filter(c => c.tipo !== 'SEGURO_COMPLEMENTARIO')
                    .map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} ({Number(c.porcentaje_descuento)}%)
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {tipoDte === 'FACTURA_ELECTRONICA' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs">
                <div>
                  <label className="block font-bold text-indigo-900 mb-1">Giro Comercial del Receptor *</label>
                  <input
                    type="text"
                    value={giro}
                    onChange={(e) => setGiro(e.target.value)}
                    placeholder="Ej. Servicios Clínicos y Médicos"
                    className="w-full px-3 py-2 bg-white border border-indigo-300 rounded-lg outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-indigo-900 mb-1">Dirección Tributaria *</label>
                  <input
                    type="text"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                    placeholder="Ej. Alameda 1540, Santiago"
                    className="w-full px-3 py-2 bg-white border border-indigo-300 rounded-lg outline-none"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
              <div className="sm:col-span-5">
                <label className="block font-semibold text-slate-700 mb-1">Seguro Complementario</label>
                <select
                  value={seguroId}
                  onChange={(e) => setSeguroId(e.target.value)}
                  className="w-full font-semibold px-3 py-2 border border-slate-300 rounded-xl bg-white text-sky-800 outline-none"
                >
                  <option value="">Sin Seguro Complementario</option>
                  {convenios
                    .filter(c => c.tipo === 'SEGURO_COMPLEMENTARIO')
                    .map(s => (
                      <option key={s.id} value={s.id}>
                        {s.nombre} ({Number(s.porcentaje_descuento)}%)
                      </option>
                    ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1">Desc. Comercial (%)</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={descComercial}
                  onChange={(e) => setDescComercial(e.target.value)}
                  className="w-full font-mono font-bold px-3 py-2 border border-slate-300 rounded-xl outline-none tabular-nums"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-semibold text-slate-700 mb-1">Receta Médica Asociada</label>
                <select
                  value={recetaId}
                  onChange={(e) => setRecetaId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-800 font-medium outline-none"
                >
                  <option value="">Sin receta seleccionada</option>
                  {recetasActivas.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.folio} ({r.tipo_receta}) · Saldo {r.dosis_restante}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tercero Autorizado Toggle (Alcance: Retira Padre) */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2.5 text-xs font-bold text-slate-700 select-none">
                  <Switch
                    id="tercero-switch"
                    colorScheme="emerald"
                    size="md"
                    isChecked={esTercero}
                    onChange={(e) => setEsTercero(e.target.checked)}
                  />
                  <label htmlFor="tercero-switch" className="inline-flex items-center gap-1.5 cursor-pointer">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>¿Retira un Tercero Autorizado? (ej. Retira Padre / Madre / Apoderado)</span>
                  </label>
                </div>
                <button
                  type="button"
                  onClick={onOpenNewRx}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> + Registrar Nueva Receta
                </button>
              </div>

              {esTercero && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs animate-slide-up">
                  <div className="sm:col-span-3">
                    <label className="block font-bold text-indigo-950 mb-1">Parentesco / Rol:</label>
                    <select
                      value={relacionTercero}
                      onChange={(e) => setRelacionTercero(e.target.value)}
                      className="w-full p-2 bg-white border border-indigo-300 rounded-lg font-bold"
                    >
                      <option value="Padre">Retira Padre</option>
                      <option value="Madre">Retira Madre</option>
                      <option value="Cónyuge">Retira Cónyuge</option>
                      <option value="Hijo/a">Retira Hijo/a</option>
                      <option value="Apoderado">Apoderado / Tutor</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block font-bold text-indigo-950 mb-1">RUT Tercero *</label>
                    <input
                      type="text"
                      value={rutTercero}
                      onChange={(e) => setRutTercero(e.target.value)}
                      placeholder="14.221.980-8"
                      className={`w-full p-2 bg-white border rounded-lg font-mono ${rutTerceroValido ? 'border-indigo-300' : 'border-rose-500'}`}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-bold text-indigo-950 mb-1">Nombre Quien Retira *</label>
                    <input
                      type="text"
                      value={nombreTercero}
                      onChange={(e) => setNombreTercero(e.target.value)}
                      placeholder="Carlos Pérez Muñoz"
                      className="w-full p-2 bg-white border border-indigo-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-indigo-950 mb-1">Teléfono</label>
                    <input
                      type="text"
                      value={telefonoTercero}
                      onChange={(e) => setTelefonoTercero(e.target.value)}
                      placeholder="+56 9..."
                      className="w-full p-2 bg-white border border-indigo-300 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{bannerMsg}</span>
            </div>
          </div>

          {/* 2. Search & Category Filter */}
          <div className="clinical-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <InputGroup size="md" className="flex-1">
                <InputLeftElement pointerEvents="none" h="full">
                  <Search className="w-4 h-4 text-slate-400" />
                </InputLeftElement>
                <Input
                  id="search-input"
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Escanear código EAN-13 o buscar medicamento, insumo, principio activo..."
                  bg="#F8FAFC"
                  borderColor="#CBD5E1"
                  borderRadius="xl"
                  fontSize="xs"
                  pr="3.5rem"
                  _focus={{ bg: '#FFFFFF', borderColor: '#10B981', boxShadow: '0 0 0 2px rgba(16,185,129,0.2)' }}
                />
                <InputRightElement width="3rem" h="full">
                  <Kbd className="text-[10px] font-mono bg-white text-slate-500 border border-slate-200">
                    F2
                  </Kbd>
                </InputRightElement>
              </InputGroup>
              <div className="sm:w-56 flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-emerald-600 shrink-0" />
                <select
                  value={filtroCatId}
                  onChange={(e) => setFiltroCatId(e.target.value)}
                  className="w-full text-xs font-bold p-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="TODAS">Todas las Categorías ({categorias.length})</option>
                  {categorias.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} ({c.stock_total ?? c.total_productos ?? 0})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Tabs
              index={filterTabIdx}
              onChange={(idx) => setFiltroTipo(filterTabs[idx]?.id || 'TODOS')}
              variant="soft-rounded"
              colorScheme="emerald"
              size="sm"
            >
              <TabList flexWrap="wrap" gap={1.5}>
                {filterTabs.map(pill => (
                  <Tab
                    key={pill.id}
                    fontSize="11.5px"
                    fontWeight="bold"
                    borderRadius="xl"
                    px={3}
                    py={1.5}
                    _selected={{ bg: '#0F172A', color: '#FFFFFF', boxShadow: 'sm' }}
                    bg={pill.id === 'CONTROLADO' ? '#FFF1F2' : pill.id === 'CENABAST' ? '#ECFEFF' : '#F1F5F9'}
                    color={pill.id === 'CONTROLADO' ? '#9F1239' : pill.id === 'CENABAST' ? '#155E75' : '#334155'}
                  >
                    {pill.label}
                  </Tab>
                ))}
              </TabList>
            </Tabs>
          </div>

          {/* Product Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {productosFiltrados.length === 0 ? (
              <div className="col-span-2 py-10 text-center text-slate-400 clinical-card rounded-2xl text-xs">
                No se encontraron productos para el filtro seleccionado.
              </div>
            ) : (
              productosFiltrados.map(p => {
                const stockTotal = Number(p.total_vitrina || 0) + Number(p.total_bodega || 0);
                const stockPct = Math.min(100, Math.round((Number(p.total_vitrina || 0) / Math.max(1, Number(p.stock_minimo || 15) * 2)) * 100));
                return (
                  <motion.div
                    key={p.id}
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.16 }}
                    className="clinical-card p-4 rounded-2xl hover:border-emerald-400 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div>
                          <h4 className="font-bold text-sm text-slate-900 leading-tight">{p.nombre}</h4>
                          <p className="text-[11px] text-slate-500">
                            {p.laboratorio} • <span className="text-emerald-700 font-semibold">{p.categoria_nombre}</span>
                          </p>
                        </div>
                        <span className="text-[10.5px] font-mono text-slate-400 font-semibold">{p.codigo_isp}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mb-2">
                        Principio: <em>{p.principio_activo}</em>
                      </p>
                      <div className="flex flex-wrap gap-1 mb-2.5 text-[10px] font-bold">
                        {Number(p.es_controlado) === 1 ? (
                          <Badge colorScheme="red" variant="subtle" fontSize="9.5px" px={2} py={0.5}>
                            {p.tipo_controlado === 'ESTUPEFACIENTE' ? 'Receta Cheque (ISP)' : 'Receta Retenida (ISP)'}
                          </Badge>
                        ) : Number(p.requiere_receta) === 1 ? (
                          <Badge colorScheme="blue" variant="subtle" fontSize="9.5px" px={2} py={0.5}>
                            Receta Simple
                          </Badge>
                        ) : (
                          <Badge colorScheme="emerald" variant="subtle" fontSize="9.5px" px={2} py={0.5}>
                            Venta Directa
                          </Badge>
                        )}
                        {p.tipo_producto === 'INSUMO' && (
                          <Badge colorScheme="purple" variant="subtle" fontSize="9.5px" px={2} py={0.5}>
                            Insumo
                          </Badge>
                        )}
                        {Number(p.es_cenabast) === 1 && (
                          <Tooltip label="Precio máximo regulado por Ley CENABAST N° 21.198" hasArrow>
                            <Badge colorScheme="cyan" variant="solid" fontSize="9.5px" px={2} py={0.5} cursor="help">
                              CENABAST {formatCLP(p.precio_cenabast_max || p.precio_venta)}
                            </Badge>
                          </Tooltip>
                        )}
                        {p.alerta_reposicion && (
                          <Badge colorScheme="orange" variant="subtle" fontSize="9.5px" px={2} py={0.5}>
                            Stock Bajo
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 space-y-2">
                      <Progress
                        value={stockPct}
                        size="xs"
                        colorScheme={p.alerta_reposicion ? 'orange' : 'emerald'}
                        borderRadius="full"
                        bg="slate.100"
                      />
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-base font-black font-mono text-slate-900 tabular-nums">
                            {formatCLP(p.precio_venta)}
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            Vitrina: <strong className="text-emerald-700">{Number(p.total_vitrina)}</strong> · Bodega:{' '}
                            <strong>{Number(p.total_bodega)}</strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={stockTotal <= 0}
                          onClick={() => agregarAlCarro(p)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all ${
                            stockTotal <= 0
                              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs active:scale-95'
                          }`}
                        >
                          {stockTotal <= 0 ? 'Sin Stock' : '+ Agregar'}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: TICKET DE VENTA */}
        <div className="lg:col-span-4">
          <div className="clinical-card rounded-2xl p-5 flex flex-col justify-between sticky top-24">
            <div>
              <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Ticket de Venta en Curso</h3>
                  <p className="text-[11px] text-emerald-700 font-bold">
                    {tipoDte === 'FACTURA_ELECTRONICA' ? 'Factura Electrónica (DTE 33)' : 'Boleta Electrónica (DTE 39)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg font-bold cursor-pointer flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Vaciar
                </button>
              </div>

              <div className="my-3 space-y-2 max-h-[280px] overflow-y-auto pr-1">
                {cart.length === 0 ? (
                  <div className="py-10 text-center text-slate-400 text-xs">
                    Ticket vacío. Seleccione productos del catálogo.
                  </div>
                ) : (
                  cart.map(item => {
                    const p = productos.find(x => Number(x.id) === Number(item.producto_id));
                    if (!p) return null;
                    const pLista = Number(p.precio_venta);
                    const pEfectivo =
                      Number(p.es_cenabast) === 1 && p.precio_cenabast_max && pLista > Number(p.precio_cenabast_max)
                        ? Number(p.precio_cenabast_max)
                        : pLista;
                    return (
                      <div key={p.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-slate-800 truncate">{p.nombre}</div>
                          <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                            {formatCLP(pEfectivo)} c/u {Number(p.es_controlado) === 1 && <strong className="text-rose-700">· ISP</strong>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => cambiarCantidad(p.id, -1)} className="w-6 h-6 rounded bg-white border border-slate-300 flex items-center justify-center cursor-pointer">
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-mono font-bold tabular-nums">{item.cantidad}</span>
                          <button type="button" onClick={() => cambiarCantidad(p.id, 1)} className="w-6 h-6 rounded bg-white border border-slate-300 flex items-center justify-center cursor-pointer">
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="text-right font-mono font-bold text-slate-900 tabular-nums">
                          {formatCLP(pEfectivo * item.cantidad)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal Precio Lista:</span>
                <span className="font-mono font-medium tabular-nums">{formatCLP(totales.subtotalBruto)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                <span className="font-semibold">🏛️ Ahorro CENABAST:</span>
                <span className="font-mono font-bold tabular-nums">-{formatCLP(totales.ahorroCenabast)}</span>
              </div>
              <div className="flex justify-between text-amber-800 bg-amber-50 px-2 py-1 rounded">
                <span className="font-semibold">🏷️ Desc. Comercial:</span>
                <span className="font-mono font-bold tabular-nums">-{formatCLP(totales.descCom)}</span>
              </div>
              <div className="flex justify-between text-sky-700 bg-sky-50 px-2 py-1 rounded">
                <span className="font-semibold">🏥 Bonif. Convenio:</span>
                <span className="font-mono font-bold tabular-nums">-{formatCLP(totales.descIsapre)}</span>
              </div>
              <div className="flex justify-between text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                <span className="font-semibold">🛡️ Seguro Comp.:</span>
                <span className="font-mono font-bold tabular-nums">-{formatCLP(totales.descSeguro)}</span>
              </div>

              <div className="pt-2 border-t-2 border-slate-900 flex justify-between items-baseline">
                <span className="text-sm font-extrabold text-slate-900 uppercase">Total a Pagar:</span>
                <span className="text-2xl font-black font-mono text-emerald-700 tabular-nums">
                  {formatCLP(totales.totalPagar)}
                </span>
              </div>

              <div className="pt-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1.5">Medio de Pago:</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'TARJETA_DEBITO', label: 'Débito', icon: CreditCard },
                    { id: 'TARJETA_CREDITO', label: 'Crédito', icon: CreditCard },
                    { id: 'EFECTIVO', label: 'Efectivo', icon: Banknote },
                    { id: 'TRANSFERENCIA', label: 'Transferencia', icon: Landmark }
                  ].map(m => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMetodoPago(m.id)}
                        className={`p-2 rounded-xl border font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer ${
                          metodoPago === m.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" /> {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {metodoPago === 'EFECTIVO' && (
                <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 mt-2">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-slate-700">Efectivo Recibido:</span>
                    <input
                      type="number"
                      value={cashReceived}
                      onChange={(e) => setCashReceived(e.target.value)}
                      placeholder="0"
                      className="w-24 text-right font-mono font-bold p-1 border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <div className="flex justify-between items-center text-slate-900 font-bold">
                    <span>Vuelto:</span>
                    <span className="font-mono text-emerald-700 text-sm tabular-nums">
                      {formatCLP(Math.max(0, (parseInt(cashReceived, 10) || 0) - totales.totalPagar))}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={processing}
                onClick={procesarVenta}
                className="w-full mt-3 py-3.5 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold rounded-xl shadow-md text-sm cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 transition-transform active:scale-[0.99]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{processing ? 'Procesando ACID...' : 'Emitir DTE & Finalizar Venta'}</span>
                <Kbd bg="whiteAlpha.300" color="white" borderColor="whiteAlpha.400" fontSize="10px">F12</Kbd>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Chakra Modal DTE Emitido */}
      <Modal isOpen={Boolean(dteModal)} onClose={() => setDteModal(null)} isCentered motionPreset="slideInBottom" size="md">
        <ModalOverlay bg="blackAlpha.700" backdropFilter="blur(6px)" />
        <ModalContent borderRadius="24px" p={2} className="shadow-2xl border border-slate-200">
          <ModalCloseButton />
          <ModalBody py={5}>
            {dteModal && (
              <div>
                <div className="text-center pb-3 border-b border-dashed border-slate-300">
                  <Badge colorScheme="emerald" variant="subtle" px={2} py={1} mb={1}>
                    R.U.T.: 76.849.201-8
                  </Badge>
                  <h4 className="text-sm font-black text-slate-900 uppercase">FARMACIA FARMARED CHILE SpA</h4>
                  <p className="text-[10px] text-slate-400">Alameda Lib. B. O&apos;Higgins 1245, Santiago Centro</p>
                  <div className="mt-2 py-1 px-3 bg-slate-100 rounded-md font-bold text-xs text-slate-800 inline-block font-mono">
                    {Number(dteModal.codigo_sii) === 33 ? 'FACTURA ELECTRÓNICA' : 'BOLETA ELECTRÓNICA'} N° {dteModal.folio}
                  </div>
                </div>

                <div className="py-2.5 border-b border-dashed border-slate-300 text-xs space-y-1">
                  <div className="flex justify-between"><span className="text-slate-500">Fecha/Hora:</span><span className="font-mono">{dteModal.fecha}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Cajero:</span><span className="font-medium">{dteModal.cajero}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Receptor:</span><span className="font-medium">{dteModal.cliente}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">RUT:</span><span className="font-mono">{dteModal.rut}</span></div>
                  {Number(dteModal.es_tercero) === 1 && dteModal.nombre_receptor_tercero && (
                    <div className="p-1.5 bg-indigo-50 rounded-lg text-indigo-900 text-[11px] font-bold">
                      Retira {dteModal.relacion_receptor_tercero || 'Tercero'}: {dteModal.nombre_receptor_tercero} ({dteModal.rut_receptor_tercero})
                    </div>
                  )}
                  <div className="flex justify-between"><span className="text-slate-500">Medio de Pago:</span><span className="font-bold text-emerald-700">{dteModal.metodo_pago}</span></div>
                </div>

                <div className="py-2.5 border-b border-dashed border-slate-300 text-xs space-y-1 max-h-36 overflow-y-auto">
                  {(dteModal.items || []).map((it, idx) => (
                    <div key={idx} className="flex justify-between text-slate-700">
                      <span>{it.cantidad}x {it.nombre} <em className="text-slate-400">({it.lote})</em></span>
                      <span className="font-mono tabular-nums">{formatCLP(it.subtotal)}</span>
                    </div>
                  ))}
                </div>

                <div className="py-2.5 border-b border-slate-300 text-xs space-y-1">
                  <div className="flex justify-between"><span className="text-slate-500">Neto:</span><span className="font-mono">{formatCLP(dteModal.monto_neto)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">IVA (19%):</span><span className="font-mono">{formatCLP(dteModal.monto_iva)}</span></div>
                  <div className="flex justify-between text-base font-black text-slate-900 pt-1">
                    <span>TOTAL PAGADO:</span>
                    <span className="font-mono text-emerald-700 tabular-nums">{formatCLP(dteModal.copago_total)}</span>
                  </div>
                </div>

                <div className="py-2 text-center">
                  <p className="text-[9px] font-mono bg-slate-100 px-2 py-1 rounded text-slate-700 break-all">
                    TED SII SHA-256: {dteModal.timbre_ted}
                  </p>
                </div>

                <div className="flex gap-2 text-xs pt-1">
                  <button type="button" onClick={() => setDteModal(null)} className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer">
                    Nueva Venta
                  </button>
                  <button type="button" onClick={() => exportDtePDF(dteModal)} className="px-3.5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl cursor-pointer">
                    📄 PDF
                  </button>
                </div>
              </div>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}
