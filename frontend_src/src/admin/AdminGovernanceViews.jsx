import React, { useState } from 'react';
import {
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalCloseButton
} from '@chakra-ui/react';
import { Users, Shield, History, Calendar, Plus } from 'lucide-react';
import { apiFetch, validarRutChile, exportPDF, exportExcel } from '../shared/utils';

export function AdminUsersView({ usuarios = [], roles = [], onReload, onToast }) {
  const [modalUsr, setModalUsr] = useState(false);
  const [modalPwd, setModalPwd] = useState(null);
  const [form, setForm] = useState({ id: 0, rut: '', nombre: '', email: '', rol_id: '', password: '' });
  const [pwd1, setPwd1] = useState('');
  const [pwd2, setPwd2] = useState('');

  const openNew = () => {
    setForm({ id: 0, rut: '', nombre: '', email: '', rol_id: String(roles[0]?.id || 4), password: '' });
    setModalUsr(true);
  };

  const openEdit = (u) => {
    setForm({ id: u.id, rut: u.rut, nombre: u.nombre, email: u.email, rol_id: String(u.rol_id), password: '' });
    setModalUsr(true);
  };

  const saveUsr = async (e) => {
    e.preventDefault();
    if (!validarRutChile(form.rut)) {
      onToast('RUT inválido según Módulo 11.', 'warning');
      return;
    }
    try {
      const json = await apiFetch('../api/users/save.php', { method: 'POST', body: { ...form, rol_id: parseInt(form.rol_id, 10) } });
      onToast(json.message, 'success');
      setModalUsr(false);
      await onReload();
    } catch (err) { onToast(err.message, 'warning'); }
  };

  const toggleUsr = async (id) => {
    try {
      const json = await apiFetch('../api/users/save.php', { method: 'POST', body: { action: 'toggle_status', id } });
      onToast(json.message, 'info');
      await onReload();
    } catch (err) { onToast(err.message, 'warning'); }
  };

  const savePwd = async (e) => {
    e.preventDefault();
    if (pwd1.length < 6 || pwd1 !== pwd2) {
      onToast('Las contraseñas deben coincidir y tener mín. 6 caracteres.', 'warning');
      return;
    }
    try {
      const json = await apiFetch('../api/users/change_password.php', { method: 'POST', body: { user_id: modalPwd.id, new_password: pwd1 } });
      onToast(json.message, 'success');
      setModalPwd(null);
      setPwd1('');
      setPwd2('');
    } catch (err) { onToast(err.message, 'warning'); }
  };

  return (
    <div className="space-y-4 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2"><Users className="w-5 h-5 text-emerald-400" /> Gestión de Usuarios del Sistema (RFP-01)</h2>
          <p className="text-xs text-slate-400">Alta, edición, asignación de rol RBAC, cambio de clave y activación/desactivación.</p>
        </div>
        <button type="button" onClick={openNew} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"><Plus className="w-4 h-4" /> Nuevo Usuario</button>
      </div>

      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10.5px]">
                <th className="py-3 px-4">Nombre</th><th className="py-3 px-4">RUT</th><th className="py-3 px-4">Correo</th><th className="py-3 px-4">Rol Asignado</th><th className="py-3 px-4 text-center">Estado</th><th className="py-3 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {usuarios.map(u => {
                const act = Number(u.activo) === 1;
                return (
                  <tr key={u.id} className="hover:bg-white/5">
                    <td className="py-3 px-4 font-bold text-white">{u.nombre}</td>
                    <td className="py-3 px-4 font-mono">{u.rut}</td>
                    <td className="py-3 px-4 font-mono text-slate-400">{u.email}</td>
                    <td className="py-3 px-4"><span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold text-[10px]">{u.rol_nombre || u.rol}</span></td>
                    <td className="py-3 px-4 text-center"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${act ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>{act ? 'ACTIVO' : 'INACTIVO'}</span></td>
                    <td className="py-3 px-4 text-center space-x-1">
                      <button type="button" onClick={() => openEdit(u)} className="px-2 py-1 bg-indigo-500/20 text-indigo-300 rounded font-bold cursor-pointer">Editar</button>
                      <button type="button" onClick={() => setModalPwd(u)} className="px-2 py-1 bg-amber-500/20 text-amber-300 rounded font-bold cursor-pointer">Clave</button>
                      <button type="button" onClick={() => toggleUsr(u.id)} className={`px-2 py-1 rounded font-bold cursor-pointer ${act ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>{act ? 'Desactivar' : 'Activar'}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={modalUsr} onClose={() => setModalUsr(false)} isCentered size="md" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(8px)" />
        <ModalContent borderRadius="24px" bg="#12151E" color="white" borderWidth="1px" borderColor="whiteAlpha.200">
          <ModalHeader fontSize="md" fontWeight="bold" pb={2} borderBottomWidth="1px" borderColor="whiteAlpha.100">
            {form.id ? 'Editar Usuario' : 'Registrar Nuevo Usuario'}
          </ModalHeader>
          <ModalCloseButton color="slate.400" />
          <ModalBody py={5} className="text-xs">
            <form onSubmit={saveUsr} className="space-y-3">
              <div><label className="block font-bold text-slate-300 mb-1">RUT *</label><input type="text" required value={form.rut} onChange={(e) => setForm({ ...form, rut: e.target.value })} placeholder="12.345.678-5" className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white" /></div>
              <div><label className="block font-bold text-slate-300 mb-1">Nombre *</label><input type="text" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              <div><label className="block font-bold text-slate-300 mb-1">Correo *</label><input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              <div><label className="block font-bold text-slate-300 mb-1">Rol RBAC *</label><select value={form.rol_id} onChange={(e) => setForm({ ...form, rol_id: e.target.value })} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white">{roles.filter(r => Number(r.activo) === 1).map(r => <option key={r.id} value={r.id}>{r.nombre} ({r.codigo})</option>)}</select></div>
              <div><label className="block font-bold text-slate-300 mb-1">Contraseña (mín. 6, opcional al editar):</label><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              <div className="flex gap-2 pt-3 border-t border-white/10"><button type="button" onClick={() => setModalUsr(false)} className="flex-1 py-2 bg-white/10 rounded-xl font-bold text-slate-300 cursor-pointer">Cancelar</button><button type="submit" className="flex-1 py-2 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">Guardar</button></div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>

      <Modal isOpen={Boolean(modalPwd)} onClose={() => setModalPwd(null)} isCentered size="md" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(8px)" />
        <ModalContent borderRadius="24px" bg="#12151E" color="white" borderWidth="1px" borderColor="whiteAlpha.200">
          <ModalHeader fontSize="md" fontWeight="bold" pb={2} borderBottomWidth="1px" borderColor="whiteAlpha.100">
            Cambiar Contraseña
          </ModalHeader>
          <ModalCloseButton color="slate.400" />
          <ModalBody py={5} className="text-xs space-y-3">
            {modalPwd && <p className="font-bold text-emerald-400">{modalPwd.nombre} ({modalPwd.email})</p>}
            <form onSubmit={savePwd} className="space-y-3">
              <input type="password" value={pwd1} onChange={(e) => setPwd1(e.target.value)} placeholder="Nueva contraseña (mín. 6)" className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white" />
              <input type="password" value={pwd2} onChange={(e) => setPwd2(e.target.value)} placeholder="Confirmar contraseña" className="w-full p-2.5 bg-[#181B24] border border-white/10 rounded-xl text-white" />
              <div className="flex gap-2 pt-2"><button type="button" onClick={() => setModalPwd(null)} className="flex-1 py-2 bg-white/10 rounded-xl font-bold text-slate-300 cursor-pointer">Cancelar</button><button type="submit" className="flex-1 py-2 bg-amber-600 text-white rounded-xl font-bold cursor-pointer">Actualizar</button></div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}

export function AdminRolesView({ roles = [], catalogoPermisos = [], onReload, onToast }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, codigo: '', nombre: '', descripcion: '', permisos: [] });

  const openNew = () => {
    setForm({ id: 0, codigo: '', nombre: '', descripcion: '', permisos: ['pos', 'turnos'] });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setForm({ id: r.id, codigo: r.codigo, nombre: r.nombre, descripcion: r.descripcion || '', permisos: r.permisos || [] });
    setModalOpen(true);
  };

  const togglePerm = (key) => {
    setForm(prev => ({
      ...prev,
      permisos: prev.permisos.includes(key) ? prev.permisos.filter(p => p !== key) : [...prev.permisos, key]
    }));
  };

  const save = async (e) => {
    e.preventDefault();
    try {
      const json = await apiFetch('../api/roles/save.php', { method: 'POST', body: form });
      onToast(json.message, 'success');
      setModalOpen(false);
      await onReload();
    } catch (err) { onToast(err.message, 'warning'); }
  };

  return (
    <div className="space-y-4 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2"><Shield className="w-5 h-5 text-indigo-400" /> Gestión de Roles y Permisos Granulares (RFP-02)</h2>
          <p className="text-xs text-slate-400">Matriz de control aplicada en vivo por el middleware de autorización PHP.</p>
        </div>
        <button type="button" onClick={openNew} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer">+ Nuevo Rol</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {roles.map(r => (
          <div key={r.id} className="obsidian-card p-5 rounded-2xl flex flex-col justify-between gap-3">
            <div>
              <div className="flex justify-between items-start gap-2">
                <div><span className="text-[10px] font-mono text-indigo-400 font-bold">{r.codigo}</span><h3 className="text-base font-bold text-white">{r.nombre}</h3></div>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300">{r.total_usuarios} usuario(s)</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">{r.descripcion}</p>
              <div className="flex flex-wrap gap-1 mt-3">
                {(r.permisos || []).map(p => <span key={p} className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10">{p}</span>)}
              </div>
            </div>
            <div className="pt-3 border-t border-white/10 flex justify-end">
              <button type="button" onClick={() => openEdit(r)} className="px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/30 rounded-lg text-xs font-bold cursor-pointer">Editar Permisos</button>
            </div>
          </div>
        ))}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} isCentered scrollBehavior="inside" size="lg" motionPreset="scale">
        <ModalOverlay bg="blackAlpha.800" backdropFilter="blur(8px)" />
        <ModalContent borderRadius="24px" bg="#12151E" color="white" borderWidth="1px" borderColor="whiteAlpha.200">
          <ModalHeader fontSize="md" fontWeight="bold" pb={2} borderBottomWidth="1px" borderColor="whiteAlpha.100">
            {form.id ? `Editar Rol: ${form.nombre}` : 'Crear Nuevo Rol'}
          </ModalHeader>
          <ModalCloseButton color="slate.400" />
          <ModalBody py={5} className="text-xs">
            <form onSubmit={save} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block font-bold text-slate-300 mb-1">Código *</label><input type="text" required disabled={Boolean(form.id)} value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl font-mono text-white disabled:opacity-50" /></div>
                <div><label className="block font-bold text-slate-300 mb-1">Nombre *</label><input type="text" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              </div>
              <div><label className="block font-bold text-slate-300 mb-1">Descripción</label><input type="text" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} className="w-full p-2 bg-[#181B24] border border-white/10 rounded-xl text-white" /></div>
              <div>
                <label className="block font-bold text-slate-300 mb-1.5">Permisos Asignados ({form.permisos.length}):</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto p-3 bg-[#181B24] rounded-xl border border-white/10">
                  {catalogoPermisos.map(p => (
                    <label key={p.key} className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer hover:text-white">
                      <input type="checkbox" checked={form.permisos.includes(p.key)} onChange={() => togglePerm(p.key)} />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 pt-3 border-t border-white/10"><button type="button" onClick={() => setModalOpen(false)} className="flex-1 py-2 bg-white/10 rounded-xl font-bold text-slate-300 cursor-pointer">Cancelar</button><button type="submit" className="flex-1 py-2 bg-indigo-600 text-white rounded-xl font-bold cursor-pointer">Guardar Rol</button></div>
            </form>
          </ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}

export function AdminAuditView({ auditoria = [], modulo, onChangeModulo, onReload, adminUser }) {
  return (
    <div className="space-y-4 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl flex flex-wrap justify-between items-center gap-3 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <strong className="text-base font-bold text-white flex items-center gap-2 mr-2"><History className="w-5 h-5 text-emerald-400" /> Auditoría Inmutable</strong>
          <select value={modulo} onChange={(e) => onChangeModulo(e.target.value)} className="p-2 bg-[#181B24] border border-white/10 rounded-xl text-white">
            {['TODOS', 'AUTENTICACION', 'POS_VENTAS', 'RECETAS', 'CONTROLADOS', 'INVENTARIO', 'BODEGA_FEFO', 'COMPRAS', 'CATEGORIAS', 'CAJA_DIARIA', 'CONVENIOS', 'GESTION_USUARIOS', 'GESTION_ROLES', 'REPORTES'].map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onReload} className="px-3 py-2 bg-white/10 text-white font-bold rounded-xl cursor-pointer">🔄 Actualizar</button>
          <button type="button" onClick={() => exportPDF({ titulo: 'Auditoria Inmutable FarmaRed', generado_por: adminUser?.nombre, columnas: ['id', 'fecha_hora', 'nombre_usuario', 'rol', 'accion', 'modulo', 'detalles', 'ip_origen'], data: auditoria }, 'FarmaRed_Auditoria')} className="px-3 py-2 bg-rose-600 text-white font-bold rounded-xl cursor-pointer">📄 PDF</button>
          <button type="button" onClick={() => exportExcel({ titulo: 'Auditoria Inmutable FarmaRed', generado_por: adminUser?.nombre, data: auditoria }, 'FarmaRed_Auditoria')} className="px-3 py-2 bg-emerald-600 text-white font-bold rounded-xl cursor-pointer">📊 Excel</button>
        </div>
      </div>

      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10px]">
                <th className="py-2.5 px-2.5">ID</th><th className="py-2.5 px-2.5">Fecha</th><th className="py-2.5 px-2.5">Usuario / Rol</th><th className="py-2.5 px-2.5">Acción</th><th className="py-2.5 px-2.5">Módulo</th><th className="py-2.5 px-2.5">Detalle</th><th className="py-2.5 px-2.5">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              {auditoria.map(a => (
                <tr key={a.id} className="hover:bg-white/5 align-top">
                  <td className="py-2 px-2.5 font-mono text-slate-500 text-[11px]">#{a.id}</td>
                  <td className="py-2 px-2.5 font-mono text-[10.5px] whitespace-nowrap">{a.fecha_hora}</td>
                  <td className="py-2 px-2.5"><strong className="text-white text-[11px]">{a.nombre_usuario}</strong><div className="text-[9.5px] font-mono text-slate-400">{a.rol}</div></td>
                  <td className="py-2 px-2.5 font-mono font-bold text-indigo-300 text-[10px]">{a.accion}</td>
                  <td className="py-2 px-2.5 font-mono text-[10px]">{a.modulo}</td>
                  <td className="py-2 px-2.5 text-slate-300 max-w-[230px] break-words whitespace-normal text-[11px] leading-snug">{a.detalles}</td>
                  <td className="py-2 px-2.5 font-mono text-[10px] text-slate-500 whitespace-nowrap">{a.ip_origen}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminSchedulesView({ turnos = [], onReload, onToast }) {
  const marcar = async (action) => {
    try {
      const json = await apiFetch('../api/schedules/save.php', { method: 'POST', body: { action } });
      onToast(json.message, 'success');
      await onReload();
    } catch (err) { onToast(err.message, 'warning'); }
  };

  return (
    <div className="space-y-4 animate-slide-up">
      <div className="obsidian-card p-5 rounded-2xl flex flex-wrap justify-between items-center gap-3 text-xs">
        <h2 className="text-lg font-bold text-white flex items-center gap-2"><Calendar className="w-5 h-5 text-emerald-400" /> Horarios del Personal & Sincronización Calendarios</h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => marcar('clock_in')} className="px-3 py-2 bg-emerald-600 text-white font-bold rounded-xl cursor-pointer">✅ Entrada</button>
          <button type="button" onClick={() => marcar('clock_out')} className="px-3 py-2 bg-white/10 text-white font-bold rounded-xl cursor-pointer">🚪 Salida</button>
          <a href="../api/schedules/ical.php" target="_blank" rel="noreferrer" className="px-3 py-2 bg-indigo-600 text-white font-bold rounded-xl">🍏 Exportar .ics</a>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {turnos.map(t => {
          const startIso = String(t.fecha_inicio || '').replace(' ', 'T').replace(/[-:]/g, '');
          const endIso = String(t.fecha_fin || '').replace(' ', 'T').replace(/[-:]/g, '');
          const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(t.titulo)}&dates=${startIso}/${endIso}`;
          return (
            <div key={t.id} className="obsidian-card p-4 rounded-2xl space-y-2.5">
              <div className="flex justify-between items-center text-[10px]">
                <span className="font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">{t.trabajador_nombre}</span>
                <span className="font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">{t.estado_asistencia}</span>
              </div>
              <h4 className="font-bold text-sm text-white">{t.titulo}</h4>
              <p className="text-xs font-mono text-slate-400">{t.fecha_inicio}</p>
              <div className="flex gap-2 pt-2 border-t border-white/10 text-xs">
                <a href={gcal} target="_blank" rel="noreferrer" className="flex-1 py-1.5 text-center border border-white/15 rounded-lg font-bold text-slate-200 hover:bg-white/10">Google Cal</a>
                <a href={`../api/schedules/ical.php?turno_id=${t.id}`} target="_blank" rel="noreferrer" className="flex-1 py-1.5 text-center bg-emerald-600 text-white rounded-lg font-bold hover:bg-emerald-500">Apple .ics</a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
