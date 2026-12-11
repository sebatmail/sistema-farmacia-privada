import React, { useEffect, useState, useCallback } from 'react';
import {
  useToast, Tooltip, Drawer, DrawerOverlay, DrawerContent, DrawerBody, DrawerCloseButton,
  Stat, StatLabel, StatNumber, StatHelpText, Avatar, Menu, MenuButton, MenuList, MenuItem, MenuDivider, Tag
} from '@chakra-ui/react';
import { motion } from 'framer-motion';
import {
  BarChart3, GitBranch, Receipt, Layers, Pill, Boxes, Truck, Building2,
  Users, Shield, History, Calendar, ChevronLeft, ChevronRight, Menu as MenuIcon,
  ShoppingCart, LogOut, Lock, ChevronDown
} from 'lucide-react';
import { apiFetch, formatCLP } from '../shared/utils';
import ProcessFlows from '../shared/ProcessFlows';
import { AdminDashboardView, AdminCategoriesView, AdminProductsView } from './AdminDashboardAndCategories';
import { AdminLotsView, AdminPurchaseOrdersView, AdminAgreementsView, AdminMovementsView } from './AdminOpsViews';
import { AdminUsersView, AdminRolesView, AdminAuditView, AdminSchedulesView } from './AdminGovernanceViews';

export default function AdminApp() {
  const [user, setUser] = useState(null);
  const [loginEmail, setLoginEmail] = useState('admin@farmacia.cl');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const [sec, setSec] = useState('dashboard');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('farmared_admin_collapsed') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const chakraToast = useToast();

  // Data
  const [kpiData, setKpiData] = useState({});
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [lotesData, setLotesData] = useState({ data: [], alertas_reposicion: [] });
  const [proveedores, setProveedores] = useState([]);
  const [ordenesCompra, setOrdenesCompra] = useState([]);
  const [convenios, setConvenios] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [filtroDte, setFiltroDte] = useState('TODOS');
  const [rolesData, setRolesData] = useState({ data: [], catalogo_permisos: [] });
  const [usuarios, setUsuarios] = useState([]);
  const [auditoria, setAuditoria] = useState([]);
  const [filtroAuditMod, setFiltroAuditMod] = useState('TODOS');
  const [turnos, setTurnos] = useState([]);

  const addToast = useCallback((msg, tipo = 'info') => {
    const statusMap = { success: 'success', warning: 'warning', error: 'error', info: 'info' };
    chakraToast({
      title: msg,
      status: statusMap[tipo] || 'info',
      variant: 'left-accent',
      position: 'bottom-right',
      duration: 4000,
      isClosable: true
    });
  }, [chakraToast]);

  const syncAll = async () => {
    const [k, p, c, l, pr, oc, cv, mv, rl, us, au, tr] = await Promise.allSettled([
      apiFetch('../api/dashboard/kpis.php'),
      apiFetch('../api/products/list.php'),
      apiFetch('../api/categories/list.php'),
      apiFetch('../api/inventory/stock.php'),
      apiFetch('../api/suppliers/list.php'),
      apiFetch('../api/purchase_orders/list.php'),
      apiFetch('../api/agreements/list.php'),
      apiFetch(`../api/movements/list.php?tipo_dte=${encodeURIComponent(filtroDte)}`),
      apiFetch('../api/roles/list.php'),
      apiFetch('../api/users/list.php'),
      apiFetch(`../api/audit/list.php?modulo=${encodeURIComponent(filtroAuditMod)}`),
      apiFetch('../api/schedules/list.php')
    ]);

    if (k.status === 'fulfilled') setKpiData(k.value);
    if (p.status === 'fulfilled') setProductos(p.value.data || []);
    if (c.status === 'fulfilled') setCategorias(c.value.data || []);
    if (l.status === 'fulfilled') setLotesData(l.value);
    if (pr.status === 'fulfilled') setProveedores(pr.value.data || []);
    if (oc.status === 'fulfilled') setOrdenesCompra(oc.value.data || []);
    if (cv.status === 'fulfilled') setConvenios(cv.value.data || []);
    if (mv.status === 'fulfilled') setMovimientos(mv.value.data || []);
    if (rl.status === 'fulfilled') setRolesData(rl.value);
    if (us.status === 'fulfilled') setUsuarios(us.value.data || []);
    if (au.status === 'fulfilled') setAuditoria(au.value.data || []);
    if (tr.status === 'fulfilled') setTurnos(tr.value.data || []);
  };

  useEffect(() => {
    const urlSec = new URLSearchParams(window.location.search).get('sec');
    if (urlSec) setSec(urlSec);

    (async () => {
      try {
        const me = await apiFetch('../api/auth/me.php');
        if (me.authenticated && me.user) {
          if (me.user.rol === 'ADMIN') {
            setUser(me.user);
            setSec(resolveInitialSec(me.user, urlSec));
            await syncAll();
          } else {
            setLoginError(`Acceso exclusivo del Administrador General. El perfil ${me.user.rol_nombre} opera desde el Portal Clínico POS.`);
          }
        }
      } catch (e) {}
    })();
  }, []);

  useEffect(() => {
    if (user) {
      apiFetch(`../api/movements/list.php?tipo_dte=${encodeURIComponent(filtroDte)}`)
        .then(j => setMovimientos(j.data || []))
        .catch(() => {});
    }
  }, [filtroDte]);

  useEffect(() => {
    if (user) {
      apiFetch(`../api/audit/list.php?modulo=${encodeURIComponent(filtroAuditMod)}`)
        .then(j => setAuditoria(j.data || []))
        .catch(() => {});
    }
  }, [filtroAuditMod]);

  const autenticarAdmin = async (email = loginEmail, pass = loginPass) => {
    setLoginError('');
    setLoginLoading(true);
    try {
      const json = await apiFetch('../api/auth/login.php', { method: 'POST', body: { email, password: pass } });
      if (json.user.rol !== 'ADMIN') {
        setLoginError(`Acceso exclusivo del Administrador General. El perfil ${json.user.rol_nombre} no tiene acceso a /admin.`);
        return;
      }
      setUser(json.user);
      setSec(resolveInitialSec(json.user));
      addToast('Sesión gerencial iniciada correctamente.', 'success');
      await syncAll();
    } catch (err) {
      setLoginError(err.message || 'Credenciales inválidas.');
    } finally {
      setLoginLoading(false);
    }
  };

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem('farmared_admin_collapsed', next ? '1' : '0');
  };

  const hasPerm = useCallback(
    (permList, targetUser = user) => {
      if (!targetUser) return false;
      if (targetUser.rol === 'ADMIN') return true;
      if (!permList || permList.length === 0) return true;
      const p = targetUser.permisos || [];
      return permList.some(req => p.includes(req));
    },
    [user]
  );

  const navGroups = [
    {
      label: 'GENERAL',
      items: [
        { id: 'dashboard', label: 'Dashboard & Reportes', icon: BarChart3, perms: ['dashboard', 'reportes'] },
        { id: 'procesos', label: 'Flujos de Procesos', icon: GitBranch, perms: ['dashboard', 'ordenes_compra', 'lotes', 'inventario', 'admin_panel'] },
        { id: 'movimientos', label: 'Ventas DTE (39/33)', icon: Receipt, perms: ['facturacion', 'dashboard', 'reportes'] }
      ]
    },
    {
      label: 'INVENTARIO & COMPRAS',
      items: [
        { id: 'categorias', label: 'Categorías & Stock', icon: Layers, perms: ['categorias', 'productos', 'inventario', 'lotes'] },
        { id: 'medicamentos', label: 'Productos e Insumos', icon: Pill, perms: ['productos', 'inventario', 'ordenes_compra'] },
        { id: 'lotes', label: 'Lotes FEFO & Alertas', icon: Boxes, perms: ['inventario', 'lotes'] },
        { id: 'compras', label: 'Órdenes de Compra', icon: Truck, perms: ['ordenes_compra'] },
        { id: 'convenios', label: 'Convenios & Seguros', icon: Building2, perms: ['convenios'] }
      ]
    },
    {
      label: 'SEGURIDAD & PERSONAS',
      items: [
        { id: 'usuarios', label: 'Usuarios del Sistema', icon: Users, perms: ['usuarios'] },
        { id: 'roles', label: 'Roles & Permisos', icon: Shield, perms: ['roles'] },
        { id: 'auditoria', label: 'Auditoría Inmutable', icon: History, perms: ['auditoria'] },
        { id: 'turnos', label: 'Horarios & Turnos', icon: Calendar, perms: ['turnos'] }
      ]
    }
  ];

  const allNavItems = navGroups.flatMap(g => g.items);

  const resolveInitialSec = useCallback((targetUser, requestedSec = null) => {
    if (requestedSec) {
      const targetItem = allNavItems.find(i => i.id === requestedSec);
      if (targetItem && hasPerm(targetItem.perms, targetUser)) return requestedSec;
    }
    const firstAllowed = allNavItems.find(i => hasPerm(i.perms, targetUser));
    return firstAllowed ? firstAllowed.id : 'turnos';
  }, [hasPerm]);

  const activeTitle = navGroups.flatMap(g => g.items).find(i => i.id === sec)?.label || sec;
  const k = kpiData.kpis || {};

  return (
    <div className="h-full flex flex-col bg-[#090B0F] text-slate-100 overflow-hidden">
      {/* LOGIN OVERLAY */}
      {!user && (
        <div className="fixed inset-0 bg-[#07090D]/95 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="obsidian-card rounded-3xl max-w-md w-full p-7 space-y-5 animate-slide-up">
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 rounded-full text-[10px] font-black uppercase">
                <Lock className="w-3 h-3" /> FARMARED ADMIN · EXCLUSIVO ADMINISTRADOR
              </div>
              <h2 className="text-2xl font-bold text-white">Suite Administrativa Ejecutiva</h2>
              <p className="text-xs text-slate-400">Acceso restringido al Administrador General (PHP + bcrypt + RBAC).</p>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); autenticarAdmin(); }} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Correo Institucional:</label>
                <input type="email" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Contraseña:</label>
                <input type="password" required value={loginPass} onChange={(e) => setLoginPass(e.target.value)} placeholder="••••••••" className="w-full px-3.5 py-2.5 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              {loginError && <div className="p-2.5 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-xl font-semibold text-[11px] text-center">{loginError}</div>}
              <button type="submit" disabled={loginLoading} className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-sm cursor-pointer">
                {loginLoading ? 'Verificando...' : 'Desbloquear Consola Administrativa →'}
              </button>
            </form>
            <div className="pt-3 border-t border-white/10 flex justify-between items-center text-[11px]">
              <button type="button" onClick={() => { setLoginEmail('admin@farmacia.cl'); setLoginPass('inacap2026'); autenticarAdmin('admin@farmacia.cl', 'inacap2026'); }} className="text-emerald-400 hover:underline font-bold cursor-pointer">
                ⚡ Auto-relleno Demo Admin
              </button>
              <a href="../index.html" className="text-slate-400 hover:text-white font-semibold">← Volver al POS</a>
            </div>
          </div>
        </div>
      )}

      {/* CHAKRA MOBILE DRAWER NAVIGATION (< md) */}
      <Drawer isOpen={mobileOpen} placement="left" onClose={() => setMobileOpen(false)} size="xs">
        <DrawerOverlay bg="blackAlpha.700" backdropFilter="blur(6px)" />
        <DrawerContent bg="#0E1016" color="white" borderRightWidth="1px" borderColor="whiteAlpha.200">
          <DrawerCloseButton color="slate.400" top={3} right={3} />
          <DrawerBody p={3} display="flex" flexDirection="column" gap={4}>
            <div className="pt-1 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-black text-[11px]">FARMA</span>
                <span className="font-display font-bold text-white text-sm tracking-tight">FARMARED</span>
              </div>
              <p className="text-[9px] text-slate-500 font-bold tracking-wider uppercase mt-0.5">SANTIAGO · EXECUTIVE SUITE</p>
            </div>
            <div className="flex-1 overflow-y-auto space-y-4">
              {navGroups.map(group => (
                <div key={group.label} className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 tracking-wider uppercase px-2 block mb-1">{group.label}</span>
                  {group.items.map(item => {
                    const Icon = item.icon;
                    const act = sec === item.id;
                    const allowed = hasPerm(item.perms);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!allowed) {
                            addToast(`Acceso denegado (RBAC): el perfil ${user?.rol_nombre || user?.rol} no tiene permiso para "${item.label}".`, 'warning');
                            return;
                          }
                          setSec(item.id);
                          setMobileOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          !allowed
                            ? 'text-slate-600 opacity-50'
                            : act
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'text-slate-400 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate flex-1 text-left">{item.label}</span>
                        {!allowed && <Lock className="w-3 h-3 shrink-0 text-slate-600" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-white/10">
              <a href="../index.html?tab=pos" className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-emerald-400 hover:bg-white/5">
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span>Terminal POS</span>
              </a>
            </div>
          </DrawerBody>
        </DrawerContent>
      </Drawer>

      <div className="flex-1 flex overflow-hidden h-full">
        {/* COLLAPSIBLE OBSIDIAN DESKTOP SIDEBAR WITH CHAKRA TOOLTIPS */}
        <aside
          className={`bg-[#0E1016] border-r border-white/10 hidden md:flex flex-col transition-all duration-300 shrink-0 overflow-hidden ${
            collapsed ? 'w-[4.5rem]' : 'w-64'
          }`}
        >
          <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
            {!collapsed && (
              <div className="overflow-hidden">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-black text-[11px]">FARMA</span>
                  <span className="font-display font-bold text-white text-sm tracking-tight">FARMARED</span>
                </div>
                <p className="text-[9px] text-slate-500 font-bold tracking-wider uppercase truncate mt-0.5">SANTIAGO · EXECUTIVE SUITE</p>
              </div>
            )}
            <Tooltip label={collapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'} hasArrow placement="right" bg="gray.800" color="white">
              <button
                type="button"
                onClick={toggleCollapsed}
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 cursor-pointer shrink-0 mx-auto"
              >
                {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </Tooltip>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
            {navGroups.map(group => (
              <div key={group.label} className="space-y-1">
                {!collapsed && <span className="text-[10px] font-bold text-slate-500 tracking-wider uppercase px-2.5 block mb-1">{group.label}</span>}
                {group.items.map(item => {
                  const Icon = item.icon;
                  const act = sec === item.id;
                  const allowed = hasPerm(item.perms);
                  return (
                    <Tooltip
                      key={item.id}
                      label={allowed ? item.label : `${item.label} (Restringido RBAC)`}
                      hasArrow
                      placement="right"
                      isDisabled={!collapsed && allowed}
                      bg="gray.800"
                      color="white"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!allowed) {
                            addToast(`Acceso denegado (RBAC): el perfil ${user?.rol_nombre || user?.rol} no tiene permiso para "${item.label}".`, 'warning');
                            return;
                          }
                          setSec(item.id);
                          setMobileOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          collapsed ? 'justify-center px-0' : ''
                        } ${
                          !allowed
                            ? 'text-slate-600 opacity-50 hover:bg-white/5'
                            : act
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-xs'
                              : 'text-slate-400 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                        {!collapsed && !allowed && <Lock className="w-3 h-3 shrink-0 text-slate-600" />}
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="p-3 border-t border-white/10 space-y-2 bg-[#0B0C11]">
            <Tooltip label="Ir al Terminal POS (/)" hasArrow placement="right" isDisabled={!collapsed} bg="gray.800" color="white">
              <a href="../index.html?tab=pos" className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-emerald-400 hover:bg-white/5 ${collapsed ? 'justify-center px-0' : ''}`}>
                <ShoppingCart className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Terminal POS</span>}
              </a>
            </Tooltip>
            {!collapsed && user && (
              <div className="px-2 pt-1">
                <p className="text-xs font-bold text-white truncate">{user.nombre}</p>
                <p className="text-[10px] text-emerald-400 truncate">{user.rol_nombre || user.rol}</p>
              </div>
            )}
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          <header className="bg-[#0E1016]/90 backdrop-blur-md border-b border-white/10 sticky top-0 z-30 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setMobileOpen(true)} className="md:hidden p-2 rounded-lg bg-white/5 text-slate-300 border border-white/10 cursor-pointer"><MenuIcon className="w-4 h-4" /></button>
              <div className="text-xs flex items-center gap-2">
                <span className="text-emerald-400 font-bold">FARMARED / </span>
                <span className="text-white font-bold">{activeTitle}</span>
                <Tag size="sm" colorScheme="purple" variant="subtle" fontSize="9.5px" className="hidden sm:inline-flex">ADMIN ONLY</Tag>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <a href="../index.html?tab=pos" className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl flex items-center gap-1.5">
                <ShoppingCart className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Terminal POS</span>
              </a>
              {user && (
                <Menu placement="bottom-end">
                  <MenuButton as="button" type="button" className="flex items-center gap-2 px-2.5 py-1 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl cursor-pointer">
                    <div className="flex items-center gap-1.5">
                      <Avatar name={user.nombre} size="xs" bg="emerald.500" color="white" />
                      <span className="text-white font-bold hidden sm:inline">{user.nombre}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </MenuButton>
                  <MenuList bg="#12151E" borderColor="whiteAlpha.200" color="white" borderRadius="16px" fontSize="xs" py={1.5} zIndex={60}>
                    <div className="px-3 py-1.5 border-b border-white/10 mb-1">
                      <p className="font-bold text-white">{user.email}</p>
                      <p className="text-[10px] text-emerald-400 font-mono">{user.rol_nombre}</p>
                    </div>
                    <MenuItem bg="transparent" _hover={{ bg: 'whiteAlpha.100' }} onClick={() => setSec('roles')}>Matriz RBAC (20 permisos)</MenuItem>
                    <MenuItem bg="transparent" _hover={{ bg: 'whiteAlpha.100' }} onClick={() => setSec('auditoria')}>Auditoría Inmutable</MenuItem>
                    <MenuDivider borderColor="whiteAlpha.100" />
                    <MenuItem bg="transparent" _hover={{ bg: 'red.900' }} color="red.300" fontWeight="bold" onClick={async () => { try { await apiFetch('../api/auth/logout.php', { method: 'POST' }); } catch (e) {} setUser(null); }}>
                      Cerrar Sesión
                    </MenuItem>
                  </MenuList>
                </Menu>
              )}
              <button type="button" onClick={async () => { try { await apiFetch('../api/auth/logout.php', { method: 'POST' }); } catch (e) {} setUser(null); }} className="px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 font-bold rounded-xl border border-white/10 cursor-pointer flex items-center gap-1">
                <LogOut className="w-3.5 h-3.5" /> Salir
              </button>
            </div>
          </header>

          <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
            {/* GLOBAL CHAKRA STAT KPI CARDS */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {hasPerm(['dashboard', 'reportes']) && (
                <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }} onClick={() => hasPerm(['facturacion', 'dashboard', 'reportes']) && setSec('movimientos')} className="obsidian-card p-5 rounded-2xl cursor-pointer">
                  <Stat>
                    <StatLabel className="text-[11px] font-bold text-slate-400 uppercase">Ingresos Totales</StatLabel>
                    <StatNumber className="text-2xl font-black text-emerald-400 font-mono tabular-nums mt-0.5">{formatCLP(k.total_ingresos)}</StatNumber>
                    <StatHelpText className="text-[11px] text-slate-400 m-0">{k.total_boletas || 0} Boletas · {k.total_facturas || 0} Facturas</StatHelpText>
                  </Stat>
                </motion.div>
              )}
              <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }} onClick={() => setSec('medicamentos')} className="obsidian-card p-5 rounded-2xl cursor-pointer">
                <Stat>
                  <StatLabel className="text-[11px] font-bold text-slate-400 uppercase">Catálogo Activo</StatLabel>
                  <StatNumber className="text-2xl font-black text-white font-mono tabular-nums mt-0.5">{k.total_productos || 0}</StatNumber>
                  <StatHelpText className="text-[11px] text-slate-400 m-0">Vitrina: {Number(k.stock_vitrina || 0).toLocaleString('es-CL')} un.</StatHelpText>
                </Stat>
              </motion.div>
              <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }} onClick={() => setSec('lotes')} className="obsidian-card p-5 rounded-2xl cursor-pointer">
                <Stat>
                  <StatLabel className="text-[11px] font-bold text-slate-400 uppercase">Bodega / Alertas FEFO</StatLabel>
                  <StatNumber className="text-2xl font-black text-amber-400 font-mono tabular-nums mt-0.5">{Number(k.stock_bodega || 0).toLocaleString('es-CL')} un.</StatNumber>
                  <StatHelpText className="text-[11px] text-rose-400 m-0">{k.lotes_criticos_30 || 0} FEFO ≤30d · {k.productos_stock_bajo || 0} stock bajo</StatHelpText>
                </Stat>
              </motion.div>
              <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.15 }} onClick={() => setSec('compras')} className="obsidian-card p-5 rounded-2xl cursor-pointer">
                <Stat>
                  <StatLabel className="text-[11px] font-bold text-slate-400 uppercase">OC Pendientes / Recetas</StatLabel>
                  <StatNumber className="text-2xl font-black text-sky-400 font-mono tabular-nums mt-0.5">{k.oc_pendientes || 0} OC</StatNumber>
                  <StatHelpText className="text-[11px] text-slate-400 m-0">{k.recetas_con_saldo || 0} recetas con saldo</StatHelpText>
                </Stat>
              </motion.div>
            </div>

            {(() => {
              const currentNav = allNavItems.find(i => i.id === sec);
              if (currentNav && !hasPerm(currentNav.perms)) {
                return (
                  <div className="obsidian-card p-8 rounded-2xl border border-rose-500/30 text-center space-y-3">
                    <Lock className="w-10 h-10 text-rose-400 mx-auto" />
                    <h3 className="text-lg font-bold text-white">Acceso Restringido por RBAC</h3>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">Su rol actual ({user?.rol_nombre}) no tiene permiso asignado para acceder al módulo <strong>{currentNav.label}</strong>.</p>
                  </div>
                );
              }
              return null;
            })()}

            {sec === 'dashboard' && hasPerm(['dashboard', 'reportes']) && <AdminDashboardView kpiData={kpiData} categorias={categorias} onToast={addToast} />}
            {sec === 'procesos' && <ProcessFlows kpis={k} procesos={kpiData.procesos} dark={true} onNavigate={(t) => { if (t === 'pos' || t === 'recetas' || t === 'controlados') window.location.href = `../index.html?tab=${t}`; else if (t === 'inventario') setSec('lotes'); else { const ni = allNavItems.find(i => i.id === t); if (!ni || hasPerm(ni.perms)) setSec(t); else addToast('Módulo restringido para su perfil.', 'warning'); } }} />}
            {sec === 'categorias' && hasPerm(['categorias', 'productos', 'inventario', 'lotes']) && <AdminCategoriesView categorias={categorias} canEdit={hasPerm(['categorias', 'productos'])} onReload={syncAll} onToast={addToast} />}
            {sec === 'medicamentos' && hasPerm(['productos', 'inventario', 'ordenes_compra']) && <AdminProductsView productos={productos} categorias={categorias} canEdit={hasPerm(['productos'])} onReload={syncAll} onToast={addToast} />}
            {sec === 'lotes' && hasPerm(['inventario', 'lotes']) && <AdminLotsView lotes={lotesData.data} alertas={lotesData.alertas_reposicion} productos={productos} onReload={syncAll} onToast={addToast} />}
            {sec === 'compras' && hasPerm(['ordenes_compra']) && <AdminPurchaseOrdersView ordenes={ordenesCompra} proveedores={proveedores} productos={productos} onReload={syncAll} onToast={addToast} />}
            {sec === 'convenios' && hasPerm(['convenios']) && <AdminAgreementsView convenios={convenios} onReload={syncAll} onToast={addToast} />}
            {sec === 'movimientos' && hasPerm(['facturacion', 'dashboard', 'reportes']) && <AdminMovementsView movimientos={movimientos} filtroDte={filtroDte} onChangeFiltro={setFiltroDte} onToast={addToast} />}
            {sec === 'usuarios' && hasPerm(['usuarios']) && <AdminUsersView usuarios={usuarios} roles={rolesData.data} onReload={syncAll} onToast={addToast} />}
            {sec === 'roles' && hasPerm(['roles']) && <AdminRolesView roles={rolesData.data} catalogoPermisos={rolesData.catalogo_permisos} onReload={syncAll} onToast={addToast} />}
            {sec === 'auditoria' && hasPerm(['auditoria']) && <AdminAuditView auditoria={auditoria} modulo={filtroAuditMod} onChangeModulo={setFiltroAuditMod} onReload={syncAll} adminUser={user} />}
            {sec === 'turnos' && hasPerm(['turnos']) && <AdminSchedulesView turnos={turnos} onReload={syncAll} onToast={addToast} />}
          </main>
        </div>
      </div>
    </div>
  );
}
