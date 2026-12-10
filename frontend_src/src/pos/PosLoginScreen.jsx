import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Lock, Mail, Sparkles, ArrowRight, X } from 'lucide-react';
import { apiFetch } from '../shared/utils';

export default function PosLoginScreen({ flashMessage, onLoginSuccess, onToast }) {
  const [email, setEmail] = useState('vendedor@farmacia.cl');
  const [password, setPassword] = useState('inacap2026');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showRecover, setShowRecover] = useState(false);
  const [recEmail, setRecEmail] = useState('');
  const [recStep, setRecStep] = useState(1);
  const [recToken, setRecToken] = useState('');
  const [recPass, setRecPass] = useState('');

  const submitLogin = async (targetEmail = email, targetPass = password) => {
    setErrorMsg('');
    setLoading(true);
    try {
      const json = await apiFetch('api/auth/login.php', {
        method: 'POST',
        body: { email: targetEmail, password: targetPass }
      });
      onLoginSuccess(json.user);
      onToast?.(`Bienvenido(a) ${json.user.nombre} (${json.user.rol_nombre})`, 'success');
    } catch (err) {
      setErrorMsg(err.message || 'Credenciales inválidas.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoClick = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('inacap2026');
    submitLogin(demoEmail, 'inacap2026');
  };

  const requestRecover = async () => {
    try {
      const json = await apiFetch('api/auth/recover.php', {
        method: 'POST',
        body: { action: 'request', email: recEmail }
      });
      setRecStep(2);
      onToast?.(json.message, 'success');
    } catch (err) {
      onToast?.(err.message, 'warning');
    }
  };

  const resetRecover = async () => {
    try {
      const json = await apiFetch('api/auth/recover.php', {
        method: 'POST',
        body: { action: 'reset_with_token', email: recEmail, token: recToken, nueva_password: recPass }
      });
      onToast?.(json.message, 'success');
      setShowRecover(false);
      setRecStep(1);
    } catch (err) {
      onToast?.(err.message, 'warning');
    }
  };

  const demoAccounts = [
    { email: 'admin@farmacia.cl', label: 'Administrador', tag: 'Total', cls: 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100' },
    { email: 'qf@farmacia.cl', label: 'Químico Farmacéutico', tag: 'ISP / Recetas', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100' },
    { email: 'tecnico@farmacia.cl', label: 'Técnico Farmacia', tag: 'Dispensación', cls: 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100' },
    { email: 'vendedor@farmacia.cl', label: 'Vendedor POS', tag: 'Caja / DTE', cls: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100' },
    { email: 'bodega@farmacia.cl', label: 'Bodega FEFO', tag: 'Lotes / OC', cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' }
  ];

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 min-h-screen"
      style={{ background: 'radial-gradient(ellipse at 50% 15%, #0e333a 0%, #07191e 50%, #030709 100%)' }}
    >
      <div className="bg-white rounded-3xl max-w-md w-full p-7 sm:p-9 shadow-2xl border border-slate-200/90 text-slate-800 relative animate-slide-up">
        <div className="text-center mb-6">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center text-2xl font-black mb-3 shadow-lg shadow-emerald-600/25">
            ✚
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">FarmaRed Chile</h1>
          <p className="text-xs text-slate-500 font-medium mt-1">Sistema Clínico & Comercial de Farmacia Privada</p>
        </div>

        <div
          className={`mb-5 p-2.5 px-4 rounded-xl text-xs font-semibold text-center flex items-center justify-center gap-2 border ${
            errorMsg
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-sky-50 text-sky-800 border-sky-200'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${errorMsg ? 'bg-rose-500' : 'bg-sky-500 animate-pulse'}`} />
          <span>{errorMsg || flashMessage || 'Inicie sesión con su cuenta institucional verificada.'}</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitLogin();
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">Correo Institucional o Usuario:</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vendedor@farmacia.cl"
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-800 outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="font-bold text-slate-700">Contraseña:</label>
              <button
                type="button"
                onClick={() => setShowRecover(true)}
                className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                ¿Olvidó su clave?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold rounded-xl text-xs tracking-wide shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{loading ? 'Verificando credenciales...' : 'Iniciar Sesión Verificada (PHP / bcrypt)'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Demo Quick Access Matrix */}
        <div className="mt-5 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] text-slate-600 space-y-2.5">
          <div className="flex items-center justify-between font-bold text-slate-800 pb-1.5 border-b border-slate-200">
            <span className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-emerald-700" /> Acceso Rápido por Rol RBAC:
            </span>
            <span className="text-[10px] font-mono text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded font-bold flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Real bcrypt
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {demoAccounts.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => handleDemoClick(acc.email)}
                className={`px-2.5 py-2 border rounded-xl text-left font-bold cursor-pointer transition-all flex items-center justify-between gap-1.5 ${acc.cls}`}
              >
                <span className="text-[10.5px] leading-tight">{acc.label}</span>
                <span className="text-[9px] opacity-75 font-mono shrink-0">{acc.tag}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Password Recovery Modal */}
      {showRecover && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-slate-900">Recuperar Contraseña</h3>
              <button type="button" onClick={() => setShowRecover(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {recStep === 1 ? (
              <div className="space-y-3">
                <p className="text-slate-600">Ingrese su correo institucional para recibir un token de restablecimiento (válido 30 min).</p>
                <input
                  type="email"
                  value={recEmail}
                  onChange={(e) => setRecEmail(e.target.value)}
                  placeholder="usuario@farmacia.cl"
                  className="w-full p-2.5 border border-slate-300 rounded-xl"
                />
                <button type="button" onClick={requestRecover} className="w-full py-2.5 bg-emerald-600 text-white font-bold rounded-xl cursor-pointer">
                  Enviar Instrucciones
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-emerald-800 bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl">
                  Token emitido. Ingréselo junto a su nueva contraseña (mín. 8 caracteres).
                </p>
                <input
                  type="text"
                  value={recToken}
                  onChange={(e) => setRecToken(e.target.value)}
                  placeholder="Token recibido por correo"
                  className="w-full p-2.5 border border-slate-300 rounded-xl font-mono"
                />
                <input
                  type="password"
                  value={recPass}
                  onChange={(e) => setRecPass(e.target.value)}
                  placeholder="Nueva contraseña (mín. 8 caracteres)"
                  className="w-full p-2.5 border border-slate-300 rounded-xl"
                />
                <button type="button" onClick={resetRecover} className="w-full py-2.5 bg-emerald-600 text-white font-bold rounded-xl cursor-pointer">
                  Restablecer Contraseña
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
