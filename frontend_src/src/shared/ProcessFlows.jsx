import React, { useState } from 'react';
import {
  UserCheck, FileCheck2, ShieldCheck, PackageCheck, Receipt,
  AlertTriangle, Truck, Boxes, ArrowRight, Lock, Wallet, FileSpreadsheet,
  CheckCircle2, Activity, ChevronRight
} from 'lucide-react';

export default function ProcessFlows({ kpis = {}, procesos = {}, dark = false, onNavigate }) {
  const [activeFlow, setActiveFlow] = useState('dispensacion');

  const flows = {
    dispensacion: {
      title: 'Flujo A · Atención Paciente, Recetas & Dispensación DTE',
      subtitle: 'Ciclo clínico-comercial desde la validación de cobertura hasta la entrega y trazabilidad ISP.',
      normativa: 'D.S. 466 · D.S. 404/405 · Ley CENABAST 21.198 · SII Res. 19',
      steps: [
        {
          num: '01',
          title: 'Paciente & Convenio',
          desc: 'Validación RUT Módulo 11 y cálculo automático Isapre, Fonasa o Seguro Complementario.',
          metric: `${kpis.total_descuentos ? '$' + Number(kpis.total_descuentos).toLocaleString('es-CL') : '$0'} bonif.`,
          icon: UserCheck,
          color: 'emerald',
          target: 'pos'
        },
        {
          num: '02',
          title: 'Receta & Archivo',
          desc: 'Registro física/digital, validación MIME real (PDF/JPG/PNG) y control de dosis con/sin saldo.',
          metric: `${procesos.recetas_con_saldo ?? kpis.recetas_con_saldo ?? 0} activas`,
          icon: FileCheck2,
          color: 'sky',
          target: 'recetas'
        },
        {
          num: '03',
          title: 'Visación Q.F. (ISP)',
          desc: 'Control obligatorio de Químico Farmacéutico en recetas retenidas/cheque antes de dispensar.',
          metric: `${procesos.recetas_pendientes_qf ?? 0} por visar`,
          icon: ShieldCheck,
          color: 'rose',
          target: 'controlados'
        },
        {
          num: '04',
          title: 'FEFO & Retiro Tercero',
          desc: 'Descuento automático del lote más próximo a vencer + registro titular o tercero (ej. Retira Padre).',
          metric: `${procesos.ventas_terceros ?? 0} ret. tercero`,
          icon: PackageCheck,
          color: 'amber',
          target: 'inventario'
        },
        {
          num: '05',
          title: 'Boleta/Factura DTE',
          desc: 'Emisión SII DTE 39/33, timbre TED SHA-256, asiento ISP y actualización de Caja Diaria.',
          metric: `${kpis.total_ventas ?? 0} DTE emit.`,
          icon: Receipt,
          color: 'indigo',
          target: 'movimientos'
        }
      ]
    },
    abastecimiento: {
      title: 'Flujo B · Abastecimiento, Órdenes de Compra & Bodega FEFO',
      subtitle: 'Control de reposición ante stock crítico, impresión de OC oficial y recepción por lotes.',
      normativa: 'Buenas Prácticas de Almacenamiento (BPA) · Regla FEFO',
      steps: [
        {
          num: '01',
          title: 'Alerta Stock Mínimo',
          desc: 'Detección automática cuando el stock vigente (Vitrina + Bodega) cae bajo el umbral mínimo.',
          metric: `${kpis.productos_stock_bajo ?? 0} alertas`,
          icon: AlertTriangle,
          color: 'amber',
          target: 'inventario'
        },
        {
          num: '02',
          title: 'Emisión & Plantilla OC',
          desc: 'Generación de Orden de Compra a proveedor con impresión en plantilla oficial corporativa.',
          metric: `${procesos.oc_emitidas ?? kpis.oc_pendientes ?? 0} emitidas`,
          icon: Truck,
          color: 'indigo',
          target: 'compras'
        },
        {
          num: '03',
          title: 'Recepción en Bodega',
          desc: 'Ingreso de lotes con fecha de vencimiento a Bodega Central (+ asiento ingreso ISP si es controlado).',
          metric: `${procesos.oc_recibidas ?? 0} recibidas`,
          icon: Boxes,
          color: 'emerald',
          target: 'lotes'
        },
        {
          num: '04',
          title: 'Traspaso a Vitrina',
          desc: 'Reposición interna Bodega → Vitrina priorizando el semáforo FEFO más próximo a caducar.',
          metric: `${procesos.traspasos_realizados ?? 0} traspasos`,
          icon: ArrowRight,
          color: 'sky',
          target: 'inventario'
        },
        {
          num: '05',
          title: 'Stock por Categoría',
          desc: 'Monitoreo continuo por categoría terapéutica e insumo con indicadores de rotación y margen.',
          metric: `${kpis.total_productos ?? 0} SKU activos`,
          icon: Activity,
          color: 'purple',
          target: 'categorias'
        }
      ]
    },
    seguridad: {
      title: 'Flujo C · Gobernanza RBAC, Caja Diaria & Auditoría Forense',
      subtitle: 'Cumplimiento RNF: Autenticación bcrypt, permisos por rol, cifrado AES-256-GCM y trazabilidad.',
      normativa: 'OWASP Top 10 · Ley 19.628 Datos Sensibles · ITIL v4',
      steps: [
        {
          num: '01',
          title: 'Login PHP + bcrypt',
          desc: 'Sesiones HttpOnly con regeneración anti-fixation y bloqueo de bypass en servidor.',
          metric: 'Activo 24/7',
          icon: Lock,
          color: 'emerald',
          target: 'usuarios'
        },
        {
          num: '02',
          title: 'Matriz RBAC Granular',
          desc: 'Vistas diferenciadas y middleware PHP validando permisos por cada módulo y endpoint.',
          metric: '5 roles base',
          icon: ShieldCheck,
          color: 'indigo',
          target: 'roles'
        },
        {
          num: '03',
          title: 'Caja Diaria & Arqueo',
          desc: 'Apertura con fondo inicial, acumulación automática por medio de pago y cierre ciego.',
          metric: 'En línea',
          icon: Wallet,
          color: 'amber',
          target: 'caja'
        },
        {
          num: '04',
          title: 'Auditoría Inmutable',
          desc: 'Registro append-only con timestamp, IP, usuario y detalle de accesos o rechazos de seguridad.',
          metric: `${procesos.eventos_auditoria ?? 0} eventos`,
          icon: CheckCircle2,
          color: 'rose',
          target: 'auditoria'
        },
        {
          num: '05',
          title: 'Reportes PDF / Excel',
          desc: 'Exportación nativa jsPDF y SheetJS .xlsx en tiempo real para SII, ISP y Gerencia.',
          metric: '6 reportes',
          icon: FileSpreadsheet,
          color: 'sky',
          target: 'dashboard'
        }
      ]
    }
  };

  const current = flows[activeFlow];
  const colorMap = {
    emerald: dark ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    sky: dark ? 'bg-sky-500/15 text-sky-300 border-sky-500/30' : 'bg-sky-50 text-sky-700 border-sky-200',
    rose: dark ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-rose-50 text-rose-700 border-rose-200',
    amber: dark ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-amber-50 text-amber-700 border-amber-200',
    indigo: dark ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' : 'bg-indigo-50 text-indigo-700 border-indigo-200',
    purple: dark ? 'bg-purple-500/15 text-purple-300 border-purple-500/30' : 'bg-purple-50 text-purple-700 border-purple-200'
  };

  return (
    <div className="space-y-5 animate-slide-up">
      {/* Header Banner */}
      <div className={`p-6 rounded-3xl border ${dark ? 'obsidian-card' : 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white border-slate-800 shadow-lg'}`}>
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 mb-2">
              <Activity className="w-3.5 h-3.5" /> Arquitectura de Procesos BPMN 2.0 en Vivo
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-white">{current.title}</h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">{current.subtitle}</p>
            <p className="text-[11px] font-mono text-emerald-400/90 mt-2">Marco Normativo: {current.normativa}</p>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-black/30 p-1.5 rounded-2xl border border-white/10">
            {[
              { id: 'dispensacion', label: '1. Ventas & Recetas' },
              { id: 'abastecimiento', label: '2. Compras & FEFO' },
              { id: 'seguridad', label: '3. RBAC & Caja' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFlow(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeFlow === tab.id
                    ? 'bg-emerald-500 text-slate-950 shadow-md'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Connected BPMN Stepper Grid */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5">
        {current.steps.map((step, idx) => {
          const Icon = step.icon;
          const badgeCls = colorMap[step.color] || colorMap.emerald;
          return (
            <div
              key={step.num}
              className={`relative p-4 rounded-2xl border flex flex-col justify-between transition-all ${
                dark
                  ? 'obsidian-card hover:-translate-y-0.5'
                  : 'clinical-card hover:border-emerald-300 hover:-translate-y-0.5'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${badgeCls}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${badgeCls}`}>
                    PASO {step.num}
                  </span>
                </div>
                <h3 className={`text-sm font-bold mb-1.5 ${dark ? 'text-white' : 'text-slate-900'}`}>
                  {step.title}
                </h3>
                <p className={`text-xs leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {step.desc}
                </p>
              </div>

              <div className={`mt-4 pt-3 border-t flex items-center justify-between gap-2 ${dark ? 'border-white/10' : 'border-slate-100'}`}>
                <span className={`text-[11px] font-mono font-bold tabular-nums ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  {step.metric}
                </span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate(step.target)}
                    className={`inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer ${
                      dark ? 'text-slate-300 hover:text-white' : 'text-indigo-600 hover:text-indigo-800'
                    }`}
                  >
                    Abrir <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {idx < current.steps.length - 1 && (
                <div className="hidden md:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-5 h-5 rounded-full bg-emerald-600 text-white items-center justify-center shadow">
                  <ArrowRight className="w-3 h-3" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
