import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Lock, Mail, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { UserRole } from '@/types/database';

export const LoginPage: React.FC = () => {
  const { profile, signIn, signInPreview } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (profile) {
      navigate(profile.role === 'driver' ? '/driver/dashboard' : '/owner/dashboard', {
        replace: true,
      });
    }
  }, [profile, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    const { error } = await signIn(email.trim(), password);
    setSubmitting(false);
    if (error) {
      setErrorMsg(error);
    }
  };

  const handlePreviewLogin = (role: UserRole) => {
    signInPreview(role);
  };

  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-slate-900 px-4 pt-[calc(2rem+var(--safe-top))] pb-[calc(2rem+var(--safe-bottom))]">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        {/* Brand */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
            <MapPin className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Live Delivery Tracking System
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Masuk sebagai Owner, Admin/Dispatcher, atau Driver
          </p>
        </div>

        {/* Supabase Config Notice */}
        {!isSupabaseConfigured && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <div className="font-bold">Konfigurasi Supabase Belum Diisi</div>
                <p className="mt-0.5 leading-relaxed text-amber-800">
                  Isi <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_URL</code> dan{' '}
                  <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_ANON_KEY</code> pada file{' '}
                  <code className="rounded bg-amber-100 px-1">.env</code> untuk autentikasi produksi.
                </p>
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Standard Auth Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@perusahaan.co.id"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white shadow transition hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? 'Memproses...' : 'Masuk ke Sistem'}
          </button>
        </form>

        {/* Development Preview Role Switcher (only when Supabase is unconfigured) */}
        {!isSupabaseConfigured && (
          <div className="mt-6 border-t border-slate-200 pt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Mode Preview Development (Phase 1)
              </span>
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handlePreviewLogin('owner')}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold text-slate-800 transition hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700"
              >
                Owner
              </button>
              <button
                type="button"
                onClick={() => handlePreviewLogin('admin')}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold text-slate-800 transition hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => handlePreviewLogin('driver')}
                className="flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
              >
                <Truck className="h-3.5 w-3.5" />
                Driver
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
