import React, { useEffect, useState } from 'react';
import { CheckCircle2, History, MapPin } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  DELIVERY_STATUS_META,
  listDriverAssignedOrders,
} from '@/services/deliveryService';
import type { DeliveryOrder } from '@/types/database';

export const DriverHistoryPage: React.FC = () => {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.company_id || !profile?.id) return;
    listDriverAssignedOrders(profile.company_id, profile.id)
      .then((res) => {
        setOrders(
          res.orders.filter((o) =>
            ['completed', 'failed', 'cancelled'].includes(o.status)
          )
        );
      })
      .finally(() => setLoading(false));
  }, [profile?.company_id, profile?.id]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-base font-extrabold text-slate-900">
          Riwayat Pengiriman
        </h1>
        <p className="text-[11px] text-slate-500">
          Daftar pengiriman yang telah Anda selesaikan
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
          Memuat riwayat...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <History className="mx-auto mb-2 h-7 w-7 text-slate-400" />
          <div className="text-sm font-bold text-slate-800">
            Belum Ada Riwayat
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Pengiriman yang telah selesai akan tampil di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {orders.map((ord) => {
            const meta = DELIVERY_STATUS_META[ord.status];
            return (
              <div
                key={ord.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">
                    {ord.order_number}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}
                  >
                    {meta.label}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-800">
                  {ord.customer_name}
                </div>
                <div className="flex items-start gap-1.5 text-[11px] text-slate-500">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{ord.destination_address}</span>
                </div>
                {ord.completed_at && (
                  <div className="flex items-center gap-1 text-[10.5px] text-emerald-700 font-semibold pt-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Selesai:{' '}
                    {new Date(ord.completed_at).toLocaleString('id-ID')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
