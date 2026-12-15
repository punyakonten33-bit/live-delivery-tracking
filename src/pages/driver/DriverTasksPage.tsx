import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  MapPin,
  Navigation,
  Package,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  completeDeliveryWithProof,
  DELIVERY_STATUS_META,
  listDriverAssignedOrders,
  updateDeliveryStatus,
} from '@/services/deliveryService';
import type { DeliveryOrder, DeliveryStatus } from '@/types/database';

const NEXT_ACTION: Partial<
  Record<DeliveryStatus, { next: DeliveryStatus; label: string; color: string }>
> = {
  waiting_driver: {
    next: 'assigned',
    label: 'TERIMA TUGAS',
    color: 'bg-blue-600 hover:bg-blue-700',
  },
  assigned: {
    next: 'heading_to_pickup',
    label: 'MULAI MENUJU LOKASI PENGAMBILAN',
    color: 'bg-indigo-600 hover:bg-indigo-700',
  },
  heading_to_pickup: {
    next: 'picked_up',
    label: 'BARANG TELAH DIAMBIL',
    color: 'bg-cyan-600 hover:bg-cyan-700',
  },
  picked_up: {
    next: 'in_transit',
    label: 'MULAI PENGIRIMAN',
    color: 'bg-blue-600 hover:bg-blue-700',
  },
  in_transit: {
    next: 'arrived',
    label: 'TIBA DI LOKASI TUJUAN',
    color: 'bg-emerald-600 hover:bg-emerald-700',
  },
};

export const DriverTasksPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';
  const profileId = profile?.id ?? '';

  const [driverId, setDriverId] = useState<string | null>(null);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [podOrder, setPodOrder] = useState<DeliveryOrder | null>(null);
  const [podFile, setPodFile] = useState<File | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [podNotes, setPodNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!companyId || !profileId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await listDriverAssignedOrders(companyId, profileId);
      setDriverId(res.driverId);
      setOrders(res.orders);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat tugas');
    } finally {
      setLoading(false);
    }
  }, [companyId, profileId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleAdvanceStatus = async (order: DeliveryOrder, next: DeliveryStatus) => {
    setErrorMsg(null);
    try {
      await updateDeliveryStatus(companyId, order, next, profileId);
      setNoticeMsg(
        `Status ${order.order_number} diperbarui: ${DELIVERY_STATUS_META[next].label}`
      );
      await loadTasks();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status');
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podOrder || !podFile || !driverId) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await completeDeliveryWithProof(
        companyId,
        podOrder,
        driverId,
        profileId,
        podFile,
        recipientName,
        podNotes
      );
      setNoticeMsg(`Pengiriman ${podOrder.order_number} selesai & bukti tersimpan!`);
      setPodOrder(null);
      setPodFile(null);
      setRecipientName('');
      setPodNotes('');
      await loadTasks();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyelesaikan tugas');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-base font-extrabold text-slate-900">
          Daftar Tugas Pengiriman
        </h1>
        <p className="text-[11px] text-slate-500">
          Hanya menampilkan pengiriman yang ditugaskan kepada Anda
        </p>
      </div>

      {noticeMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <span>{noticeMsg}</span>
          <button type="button" onClick={() => setNoticeMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
          Memuat daftar tugas...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Truck className="mx-auto mb-2 h-7 w-7 text-slate-400" />
          <div className="text-sm font-bold text-slate-800">Belum Ada Tugas</div>
          <p className="mt-1 text-xs text-slate-500">
            Tugas baru dari Owner/Admin akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((ord) => {
            const meta = DELIVERY_STATUS_META[ord.status];
            const action = NEXT_ACTION[ord.status];

            return (
              <div
                key={ord.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      {ord.order_number}
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {ord.customer_name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ord.customer_phone}
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${meta.badge}`}
                  >
                    {meta.label}
                  </span>
                </div>

                <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-[11px]">
                  <div className="flex items-start gap-2">
                    <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <div>
                      <span className="font-semibold text-slate-500">Ambil:</span>{' '}
                      <span className="text-slate-800">{ord.pickup_address}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <div>
                      <span className="font-semibold text-slate-500">Tujuan:</span>{' '}
                      <span className="text-slate-800">
                        {ord.destination_address}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Package className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span className="font-semibold text-slate-800">
                      {ord.item_name} ({ord.item_quantity})
                    </span>
                  </div>
                  {ord.delivery_notes && (
                    <div className="text-slate-600 italic">
                      Catatan: {ord.delivery_notes}
                    </div>
                  )}
                </div>

                {action && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceStatus(ord, action.next)}
                    className={`w-full rounded-xl py-2.5 text-xs font-extrabold text-white shadow-sm transition ${action.color}`}
                  >
                    {action.label}
                  </button>
                )}

                {ord.status === 'arrived' && (
                  <button
                    type="button"
                    onClick={() => setPodOrder(ord)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    SELESAIKAN PENGIRIMAN (UPLOAD BUKTI)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Proof of Delivery Modal */}
      {podOrder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 sm:items-center p-3">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Bukti Pengiriman ({podOrder.order_number})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Unggah foto bukti penerimaan barang untuk menyelesaikan tugas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPodOrder(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCompleteSubmit} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Foto Bukti Pengiriman *
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center hover:border-blue-500">
                  <Camera className="mb-1 h-6 w-6 text-blue-600" />
                  <span className="font-semibold text-slate-700">
                    {podFile ? podFile.name : 'Pilih atau Ambil Foto'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    required
                    onChange={(e) => setPodFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nama Penerima *
                </label>
                <input
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Nama penerima di lokasi tujuan"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Catatan Tambahan
                </label>
                <input
                  value={podNotes}
                  onChange={(e) => setPodNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPodOrder(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || !podFile}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? 'Mengunggah...' : 'Selesaikan Pengiriman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
