import React from 'react';
import { Building2, Mail, Phone, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export const DriverProfilePage: React.FC = () => {
  const { profile, signOut } = useAuth();

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-base font-extrabold text-white">
            {profile?.full_name?.slice(0, 2).toUpperCase() ?? 'DR'}
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-900">
              {profile?.full_name}
            </h1>
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
              Akun Driver Aktif
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-700">
          <div className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 text-slate-400" />
            <span>{profile?.email}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Phone className="h-4 w-4 text-slate-400" />
            <span>{profile?.phone || 'Nomor telepon belum diisi'}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-slate-400" />
            <span>{profile?.company?.name ?? 'Perusahaan Logistik'}</span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <div>
            <div className="font-bold">Transparansi Data Lokasi</div>
            <p className="mt-0.5 leading-relaxed text-blue-800">
              Sistem hanya merekam koordinat GPS selama tugas pengiriman aktif berlangsung. Anda selalu melihat indikator GPS aktif pada bagian atas layar.
            </p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => signOut()}
        className="w-full rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
      >
        Keluar dari Akun
      </button>
    </div>
  );
};
