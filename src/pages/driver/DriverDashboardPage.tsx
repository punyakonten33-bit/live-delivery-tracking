import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MapPin, Navigation, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { listDriverAssignedOrders } from '@/services/deliveryService';
import type { DeliveryOrder } from '@/types/database';

export const DriverDashboardPage: React.FC = () => {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);

  useEffect(() => {
    if (!profile?.company_id || !profile?.id) return;
    listDriverAssignedOrders(profile.company_id, profile.id)
      .then((res) => setOrders(res.orders))
      .catch(() => {});
  }, [profile?.company_id, profile?.id]);

  const activeOrders = orders.filter(
    (o) => !['completed', 'failed', 'cancelled'].includes(o.status)
  );
  const completedOrders = orders.filter((o) => o.status === 'completed');

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-900 p-4 text-white shadow-md">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Selamat Bertugas
        </div>
        <div className="mt-0.5 text-base font-extrabold">
          {profile?.full_name}
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-800 px-3 py-2 text-xs">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span>Status Akun: Siap Menerima Tugas</span>
        </div>
      </div>

      {/* Transparency & GPS Policy Notice */}
      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <div>
            <div className="font-bold">Kebijakan Pelacakan GPS Transparan</div>
            <p className="mt-0.5 leading-relaxed text-blue-800">
              Lokasi GPS hanya dikirim saat Anda menekan{' '}
              <strong>Mulai Perjalanan</strong> /{' '}
              <strong>Mulai Pengiriman</strong> pada tugas aktif.
            </p>
          </div>
        </div>
      </div>

      {/* Today Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-semibold">Tugas Aktif</span>
            <Navigation className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900">
            {activeOrders.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-semibold">Selesai</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900">
            {completedOrders.length}
          </div>
        </div>
      </div>

      {/* Active Task Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs">
        <MapPin className="mx-auto mb-2 h-7 w-7 text-blue-600" />
        <div className="text-sm font-bold text-slate-800">
          {activeOrders.length > 0
            ? `Anda memiliki ${activeOrders.length} tugas pengiriman aktif`
            : 'Belum Ada Tugas Pengiriman Aktif'}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {activeOrders.length > 0
            ? 'Buka menu Tugas untuk memperbarui status perjalanan & unggah bukti.'
            : 'Tugas yang diberikan oleh Owner/Admin akan tampil di menu Tugas.'}
        </p>
        <Link
          to="/driver/tasks"
          className="mt-3 inline-block rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
        >
          Lihat Daftar Tugas
        </Link>
      </div>
    </div>
  );
};
