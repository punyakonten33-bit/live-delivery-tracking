import React, { useState } from 'react';
import { CheckCircle2, Lock, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export const SettingsPage: React.FC = () => {
  const { profile } = useAuth();
  const isOwner = profile?.role === 'owner';
  const company = profile?.company;

  const [form, setForm] = useState({
    name: company?.name ?? '',
    phone: company?.phone ?? '',
    email: company?.email ?? '',
    address: company?.address ?? '',
    timezone: company?.timezone ?? 'Asia/Jakarta',
    gps_moving_interval_sec: company?.gps_moving_interval_sec ?? 5,
    gps_stopped_interval_sec: company?.gps_stopped_interval_sec ?? 15,
    gps_retention_days: company?.gps_retention_days ?? 90,
  });

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !company?.id) return;
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    try {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase
          .from('companies')
          .update({
            name: form.name,
            phone: form.phone || null,
            email: form.email || null,
            address: form.address || null,
            timezone: form.timezone,
            gps_moving_interval_sec: Number(form.gps_moving_interval_sec),
            gps_stopped_interval_sec: Number(form.gps_stopped_interval_sec),
            gps_retention_days: Number(form.gps_retention_days),
          })
          .eq('id', company.id);

        if (error) throw new Error(error.message);

        await supabase.from('audit_logs').insert({
          company_id: company.id,
          actor_id: profile.id,
          action: 'UPDATE_COMPANY_SETTINGS',
          entity_type: 'company',
          entity_id: company.id,
          metadata: {
            gps_moving_interval_sec: form.gps_moving_interval_sec,
            gps_stopped_interval_sec: form.gps_stopped_interval_sec,
            gps_retention_days: form.gps_retention_days,
          },
        });
      }
      setSavedMsg('Pengaturan sistem berhasil disimpan.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Pengaturan Sistem
        </h1>
        <p className="text-xs text-slate-500">
          Profil perusahaan, interval pengiriman GPS, zona waktu, dan retensi data histori
        </p>
      </div>

      {!isOwner && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <div className="font-bold">Akses Terbatas (Owner Only)</div>
            <p className="mt-0.5 text-amber-800">
              Sesuai kebijakan RBAC, Admin / Dispatcher tidak diperbolehkan mengubah konfigurasi utama perusahaan.
            </p>
          </div>
        </div>
      )}

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs text-xs"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Nama Perusahaan
            </label>
            <input
              required
              disabled={!isOwner}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Zona Waktu
            </label>
            <select
              disabled={!isOwner}
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-slate-100"
            >
              <option value="Asia/Jakarta">WIB — Asia/Jakarta</option>
              <option value="Asia/Makassar">WITA — Asia/Makassar</option>
              <option value="Asia/Jayapura">WIT — Asia/Jayapura</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Telepon Perusahaan
            </label>
            <input
              disabled={!isOwner}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Email Operasional
            </label>
            <input
              type="email"
              disabled={!isOwner}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block font-semibold text-slate-700">
            Alamat Kantor / Pool
          </label>
          <input
            disabled={!isOwner}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-slate-100"
          />
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="mb-3 flex items-center gap-2 font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            Konfigurasi GPS & Retensi Data
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Interval Bergerak (detik)
              </label>
              <input
                type="number"
                min={3}
                max={60}
                disabled={!isOwner}
                value={form.gps_moving_interval_sec}
                onChange={(e) =>
                  setForm({
                    ...form,
                    gps_moving_interval_sec: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Interval Berhenti (detik)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                disabled={!isOwner}
                value={form.gps_stopped_interval_sec}
                onChange={(e) =>
                  setForm({
                    ...form,
                    gps_stopped_interval_sec: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Retensi Histori GPS (hari)
              </label>
              <input
                type="number"
                min={7}
                max={3650}
                disabled={!isOwner}
                value={form.gps_retention_days}
                onChange={(e) =>
                  setForm({
                    ...form,
                    gps_retention_days: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-slate-100"
              />
            </div>
          </div>
        </div>

        {isOwner && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
