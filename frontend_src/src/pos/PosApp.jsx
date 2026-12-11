import React, { useEffect, useState, useCallback } from 'react';
import {
  useToast, Tooltip, Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalFooter, ModalCloseButton,
  Badge, Avatar, Menu, MenuButton, MenuList, MenuItem, MenuDivider, Tag
} from '@chakra-ui/react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingCart, FileCheck2, Boxes, ScrollText, BarChart3, Calendar, GitBranch,
  Shield, LogOut, Lock, Clock, ChevronDown
} from 'lucide-react';
import { apiFetch } from '../shared/utils';
import ProcessFlows from '../shared/ProcessFlows';
import PosLoginScreen from './PosLoginScreen';
import PosSalesView from './PosSalesView';
import PosPrescriptionsView from './PosPrescriptionsView';
import {
  PosInventoryView,
  PosControlledView,
  PosDashboardAndCashView,
  PosSchedulesView
} from './PosSecondaryViews';

const TAB_DEFS = [
  { id: 'pos', label: 'Punto de Venta & DTE', icon: ShoppingCart, perms: ['pos', 'facturacion'] },
  { id: 'recetas', label: 'Recetas & Entregas', icon: FileCheck2, perms: ['recetas', 'visar_controlados'] },
  { id: 'inventario', label: 'Inventario FEFO', icon: Boxes, perms: ['inventario', 'lotes'] },
  { id: 'controlados', label: 'Libro ISP', icon: ScrollText, perms: ['controlados', 'visar_controlados'] },
  { id: 'dashboard', label: 'Dashboard, Categorías & Caja', icon: BarChart3, perms: ['dashboard', 'reportes', 'caja'] },
  { id: 'procesos', label: 'Flujo de Procesos', icon: GitBranch, perms: ['pos', 'inventario', 'lotes', 'dashboard', 'recetas', 'caja'] },
  { id: 'turnos_pos', label: 'Horarios & Turnos', icon: Calendar, perms: ['turnos'] }
];

export default function PosApp() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [backendOk, setBackendOk] = useState(true);
  const [backendLabel, setBackendLabel] = useState('Verificando servidor...');
  const [clock, setClock] = useState('');
  const [activeTab, setActiveTab] = useState('pos');
  const [flashMsg, setFlashMsg] = useState('');
  const [rbacDeniedInfo, setRbacDeniedInfo] = useState(null);
  const chakraToast = useToast();

  // Domain states from live MySQL APIs
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [convenios, setConvenios] = useState([]);
  const [recetasData, setRecetasData] = useState({ data: [], resumen: {} });
  const [rxFilters, setRxFilters] = useState({ saldo: 'TODAS', tipo: 'TODOS', rut: '' });
  const [showNewRxModal, setShowNewRxModal] = useState(false);
  const [invData, setInvData] = useState({ data: [], alertas_reposicion: [], resumen: {} });
  const [ordenesCompra, setOrdenesCompra] = useState([]);
  const [ispData, setIspData] = useState({ data: [], integridad_cadena: true });
  const [ispTipo, setIspTipo] = useState('TODOS');
  const [dashboardData, setDashboardData] = useState({});
  const [cashData, setCashData] = useState({});
  const [turnos, setTurnos] = useState([]);

  const addToast = useCallback((mensaje, tipo = 'info') => {
    const statusMap = { success: 'success', warning: 'warning', error: 'error', info: 'info' };
    chakraToast({
      title: mensaje,
      status: statusMap[tipo] || 'info',
      variant: 'left-accent',
      position: 'bottom-right',
      duration: 4200,
      isClosable: true
    });
  }, [chakraToast]);

  const hasPerm = useCallback(
    (permList, targetUser = user) => {
      if (!targetUser) return false;
      if (targetUser.rol === 'ADMIN') return true;
      const p = targetUser.permisos || [];
      return permList.some(req => p.includes(req));
    },
    [user]
  );

  const loadProducts = async () => {
    try {
      const [pJson, cJson] = await Promise.all([apiFetch('api/products/list.php'), apiFetch('api/categories/list.php')]);
      setProductos(pJson.data || []);
      setCategorias(cJson.data || pJson.categorias || []);
    } catch (e) {}
  };

  const loadConvenios = async () => {
    try {
      const json = await apiFetch('api/agreements/list.php?active=1');
      setConvenios(json.data || []);
    } catch (e) {}
  };

  const loadRecetas = useCallback(async (f = rxFilters) => {
    try {
      const qs = new URLSearchParams(f).toString();
      const json = await apiFetch(`api/prescriptions/list.php?${qs}`);
      setRecetasData({ data: json.data || [], resumen: json.resumen || {} });
    } catch (e) {}
  }, [rxFilters]);

  const loadInventario = async () => {
    try {
      const json = await apiFetch('api/inventory/stock.php');
      setInvData(json);
    } catch (e) {}
  };

  const loadOrdenesCompra = async () => {
    try {
      const json = await apiFetch('api/purchase_orders/list.php');
      setOrdenesCompra(json.data || []);
    } catch (e) {}
  };

  const loadControlados = useCallback(async (t = ispTipo) => {
    try {
      const json = await apiFetch(`api/controlled/list.php?tipo=${encodeURIComponent(t)}`);
      setIspData(json);
    } catch (e) {}
  }, [ispTipo]);

  const loadDashboardAndCash = async () => {
    try {
      const [kJson, cJson] = await Promise.allSettled([apiFetch('api/dashboard/kpis.php'), apiFetch('api/cash/status.php')]);
      if (kJson.status === 'fulfilled') setDashboardData(kJson.value);
      if (cJson.status === 'fulfilled') setCashData(cJson.value);
    } catch (e) {}
  };

  const loadTurnos = async () => {
    try {
      const json = await apiFetch('api/schedules/list.php');
      setTurnos(json.data || []);
    } catch (e) {}
  };

  const loadAllForUser = async (targetUser) => {
    const tasks = [loadProducts(), loadConvenios(), loadTurnos()];
    if (hasPerm(['dashboard', 'reportes', 'inventario', 'lotes', 'pos', 'caja'], targetUser)) tasks.push(loadDashboardAndCash());
    if (hasPerm(['recetas', 'pos', 'visar_controlados'], targetUser)) tasks.push(loadRecetas());
    if (hasPerm(['inventario', 'lotes'], targetUser)) tasks.push(loadInventario());
    if (hasPerm(['ordenes_compra'], targetUser)) tasks.push(loadOrdenesCompra());
    if (hasPerm(['controlados', 'visar_controlados'], targetUser)) tasks.push(loadControlados());
    await Promise.allSettled(tasks);
  };

  const handleUserAuthenticated = async (loggedUser) => {
    setUser(loggedUser);
    setBackendOk(true);
    setBackendLabel('MySQL + Sesión Segura Activa');

    const urlTab = new URLSearchParams(window.location.search).get('tab');
    const firstAllowed = TAB_DEFS.find(t => hasPerm(t.perms, loggedUser))?.id || 'turnos_pos';
    if (urlTab && TAB_DEFS.find(t => t.id === urlTab && hasPerm(t.perms, loggedUser))) {
      setActiveTab(urlTab);
    } else {
      setActiveTab(firstAllowed);
    }
    await loadAllForUser(loggedUser);
  };

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' hrs');
    tick();
    const timer = setInterval(tick, 1000);

    (async () => {
      try {
        const json = await apiFetch('api/auth/me.php');
        if (json.authenticated && json.user) {
          await handleUserAuthenticated(json.user);
        }
      } catch (err) {
        if (err.status === 401) {
          setBackendOk(true);
          setBackendLabel('Servidor PHP/MySQL Conectado');
        } else {
          setBackendOk(false);
          setBackendLabel('Servidor PHP/MySQL no disponible');
        }
      } finally {
        setAuthChecked(true);
      }
    })();

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (user && hasPerm(['recetas', 'pos'])) loadRecetas(rxFilters);
  }, [rxFilters]);

  useEffect(() => {
    if (user && hasPerm(['controlados', 'visar_controlados'])) loadControlados(ispTipo);
  }, [ispTipo]);

  const switchTab = (tabId) => {
    const def = TAB_DEFS.find(t => t.id === tabId);
    if (def && !hasPerm(def.perms)) {
      setRbacDeniedInfo({
        tab: def.label,
        rol: user?.rol_nombre || user?.rol,
        msg: `Su rol (${user?.rol_nombre || 'Sin rol'}) no tiene permiso asignado para acceder a "${def.label}". Esta restricción está protegida tanto en la interfaz React como en cada endpoint PHP del servidor.`
      });
      return;
    }
    setActiveTab(tabId);
    if (tabId === 'inventario') loadInventario();
    if (tabId === 'recetas') loadRecetas();
    if (tabId === 'controlados') loadControlados();
    if (tabId === 'dashboard' || tabId === 'procesos') loadDashboardAndCash();
    if (tabId === 'turnos_pos') loadTurnos();
  };

  const logout = async () => {
    try { await apiFetch('api/auth/logout.php', { method: 'POST' }); } catch (e) {}
    setUser(null);
    setFlashMsg('Sesión cerrada de forma segura.');
  };

  const totalAlertasInv =
    (Number(invData.resumen?.lotes_criticos_30) || 0) +
    (Number(invData.resumen?.lotes_vencidos) || 0) +
    (Number(invData.resumen?.productos_stock_bajo) || 0);

  return (
    <div className="min-h-screen flex flex-col">
      {!user && authChecked && (
        <PosLoginScreen
          flashMessage={flashMsg}
          onLoginSuccess={handleUserAuthenticated}
          onToast={addToast}
        />
      )}

      {/* TOP INSTITUTIONAL HEADER */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-40 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-sm font-black text-xl">
              ✚
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-display font-bold text-slate-900">FarmaRed</span>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  Farmacia Privada
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Sucursal Santiago Centro · React 18 + PHP 8 + MySQL ACID</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full font-semibold border ${
              backendOk ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}>
              <span className={`w-2 h-2 rounded-full ${backendOk ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span>{backendLabel}</span>
            </div>

            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 rounded-xl text-slate-600 font-mono font-semibold border border-slate-200 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>{clock}</span>
            </div>

            {user && (
              <Menu placement="bottom-end">
                <MenuButton
                  as="button"
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-xl transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-left">
                    <Avatar name={user.nombre} size="xs" bg="emerald.600" color="white" fontWeight="bold" />
                    <div>
                      <span className="font-extrabold text-slate-900 block leading-tight text-xs">{user.nombre}</span>
                      <Tag size="sm" colorScheme={user.rol === 'ADMIN' ? 'purple' : 'emerald'} variant="subtle" fontSize="9px" px={1.5} py={0}>
                        {user.rol_nombre || user.rol}
                      </Tag>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
                  </div>
                </MenuButton>
                <MenuList borderRadius="16px" boxShadow="xl" borderColor="slate.200" fontSize="xs" py={1.5} zIndex={60}>
                  <div className="px-3 py-1.5 border-b border-slate-100 mb-1">
                    <p className="font-bold text-slate-900">{user.email}</p>
                    <p className="text-[10px] text-slate-500 font-mono">
                      Permisos RBAC activos: {user.rol === 'ADMIN' ? '20/20 (Total)' : `${(user.permisos || []).length}/20`}
                    </p>
                  </div>
                  <MenuItem onClick={() => switchTab('procesos')} fontWeight="semibold">
                    Flujo de Procesos BPMN
                  </MenuItem>
                  <MenuItem onClick={() => switchTab('turnos_pos')} fontWeight="semibold">
                    Mis Horarios & Turnos
                  </MenuItem>
                  {user.rol === 'ADMIN' && (
                    <MenuItem as="a" href="admin/" fontWeight="bold" color="emerald.700">
                      Abrir Admin Suite (/admin)
                    </MenuItem>
                  )}
                  <MenuDivider />
                  <MenuItem onClick={logout} color="red.600" fontWeight="bold">
                    Cerrar Sesión Segura
                  </MenuItem>
                </MenuList>
              </Menu>
            )}

            {user?.rol === 'ADMIN' && (
              <Tooltip label="Consola Gerencial Exclusiva del Administrador (/admin)" hasArrow bg="gray.800">
                <a
                  href="admin/"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-black text-white rounded-xl font-bold text-xs shadow-xs transition-transform hover:-translate-y-0.5"
                >
                  <Shield className="w-3.5 h-3.5 text-emerald-400" /> Admin Suite
                </a>
              </Tooltip>
            )}

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Salir
            </button>
          </div>
        </div>

        {/* MODULE NAVIGATION TABS */}
        <div className="bg-slate-100/80 border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex space-x-1 overflow-x-auto text-[11.5px] py-1.5">
            {TAB_DEFS.map(t => {
              const Icon = t.icon;
              const ok = hasPerm(t.perms);
              const isAct = activeTab === t.id;
              const labelText = t.id === 'dashboard' && !hasPerm(['dashboard', 'reportes']) && hasPerm(['caja']) ? 'Caja Diaria & Arqueo' : t.label;
              return (
                <Tooltip
                  key={t.id}
                  label={ok ? labelText : `Módulo restringido para ${user?.rol_nombre || 'este perfil'} (RBAC)`}
                  hasArrow
                  placement="bottom"
                  isDisabled={ok}
                >
                  <button
                    type="button"
                    onClick={() => switchTab(t.id)}
                    className={`py-2 px-2.5 rounded-xl flex items-center gap-1.5 whitespace-nowrap font-bold transition-all cursor-pointer ${
                      isAct
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    } ${!ok ? 'opacity-45' : ''}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{labelText}</span>
                    {t.id === 'recetas' && ok && Number(recetasData.resumen?.con_saldo || 0) > 0 && (
                      <Badge colorScheme="cyan" variant="subtle" fontSize="10px" px={1.5} rounded="full">
                        {recetasData.resumen.con_saldo}
                      </Badge>
                    )}
                    {t.id === 'inventario' && ok && totalAlertasInv > 0 && (
                      <Badge colorScheme="orange" variant="subtle" fontSize="10px" px={1.5} rounded="full">
                        {totalAlertasInv}
                      </Badge>
                    )}
                    {!ok && <Lock className="w-3 h-3 text-slate-400" />}
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full">
        {activeTab === 'pos' && (
          <PosSalesView
            productos={productos}
            categorias={categorias}
            convenios={convenios}
            recetas={recetasData.data}
            user={user}
            onReloadAll={() => loadAllForUser(user)}
            onOpenNewRx={() => {
              switchTab('recetas');
              setShowNewRxModal(true);
            }}
            onToast={addToast}
          />
        )}

        {activeTab === 'recetas' && (
          <PosPrescriptionsView
            recetas={recetasData.data}
            resumen={recetasData.resumen}
            productos={productos}
            convenios={convenios}
            user={user}
            showNewModal={showNewRxModal}
            onOpenNewModal={() => setShowNewRxModal(true)}
            onCloseNewModal={() => setShowNewRxModal(false)}
            onFilterChange={setRxFilters}
            onReloadRecetas={() => loadRecetas(rxFilters)}
            onUseInPos={() => {
              switchTab('pos');
              addToast('Receta lista para asociar en el Terminal POS.', 'success');
            }}
            onToast={addToast}
          />
        )}

        {activeTab === 'inventario' && (
          <PosInventoryView
            lotes={invData.data}
            alertas={invData.alertas_reposicion}
            resumen={invData.resumen}
            ordenesCompra={ordenesCompra}
            canReceiveOrders={hasPerm(['ordenes_compra'])}
            onReload={async () => {
              const jobs = [loadInventario(), loadProducts()];
              if (hasPerm(['ordenes_compra'])) jobs.push(loadOrdenesCompra());
              await Promise.allSettled(jobs);
            }}
            onToast={addToast}
          />
        )}

        {activeTab === 'controlados' && (
          <PosControlledView
            data={ispData.data}
            integridad={ispData.integridad_cadena}
            filtroTipo={ispTipo}
            onChangeFiltro={setIspTipo}
            onToast={addToast}
          />
        )}

        {activeTab === 'dashboard' && (
          <PosDashboardAndCashView
            dashboardData={dashboardData}
            cashData={cashData}
            canViewDashboard={hasPerm(['dashboard', 'reportes'])}
            canOperateCash={hasPerm(['caja'])}
            onReloadCash={loadDashboardAndCash}
            onToast={addToast}
          />
        )}

        {activeTab === 'procesos' && (
          <ProcessFlows
            kpis={dashboardData.kpis}
            procesos={dashboardData.procesos}
            dark={false}
            onNavigate={(target) => {
              if (TAB_DEFS.some(t => t.id === target)) switchTab(target);
              else if (target === 'movimientos') switchTab('recetas');
              else if (target === 'compras' || target === 'lotes') {
                if (hasPerm(['inventario', 'lotes', 'ordenes_compra'])) switchTab('inventario');
                else if (user?.rol === 'ADMIN') window.location.href = `admin/?sec=${target}`;
                else switchTab('inventario');
              } else if (['categorias', 'usuarios', 'roles', 'auditoria'].includes(target)) {
                if (user?.rol === 'ADMIN') window.location.href = `admin/?sec=${target}`;
                else if (target === 'categorias' && hasPerm(['dashboard', 'reportes'])) switchTab('dashboard');
                else setRbacDeniedInfo({
                  tab: 'Admin Suite',
                  rol: user?.rol_nombre,
                  msg: 'Este módulo de gobernanza es exclusivo del perfil Administrador General (/admin).'
                });
              } else if (target === 'caja') switchTab('dashboard');
            }}
          />
        )}

        {activeTab === 'turnos_pos' && (
          <PosSchedulesView turnos={turnos} onReload={loadTurnos} onToast={addToast} />
        )}
      </main>

      {/* RBAC DENIED CHAKRA MODAL */}
      <Modal isOpen={Boolean(rbacDeniedInfo)} onClose={() => setRbacDeniedInfo(null)} isCentered motionPreset="scale" size="md">
        <ModalOverlay bg="blackAlpha.700" backdropFilter="blur(6px)" />
        <ModalContent borderRadius="24px" p={2} className="border border-rose-200 shadow-2xl">
          <ModalHeader pb={1}>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase text-rose-600 block">CONTROL DE ACCESO RBAC</span>
                <h3 className="text-base font-bold text-slate-900">Módulo Restringido: {rbacDeniedInfo?.tab}</h3>
              </div>
            </div>
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody py={3}>
            <p className="text-xs text-slate-700 bg-amber-50 border border-amber-200 p-3.5 rounded-xl leading-relaxed">
              {rbacDeniedInfo?.msg}
            </p>
          </ModalBody>
          <ModalFooter pt={1}>
            <button
              type="button"
              onClick={() => setRbacDeniedInfo(null)}
              className="px-5 py-2 bg-slate-900 hover:bg-black text-white font-bold rounded-xl text-xs cursor-pointer"
            >
              Entendido
            </button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <footer className="bg-white border-t border-slate-200 text-slate-500 text-xs py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 flex flex-wrap justify-between items-center gap-2">
          <span className="font-bold text-slate-700">FarmaRed Chile • Sistema Integral de Farmacia Privada</span>
          <span>Cumplimiento ISP (D.S. 404/405/466), Ley CENABAST N° 21.198, SII DTE (39/33) & Ley 19.628</span>
        </div>
      </footer>
    </div>
  );
}
