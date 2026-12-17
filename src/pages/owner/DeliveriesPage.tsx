import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Clock,
  Eye,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { MapLocationPickerModal } from '@/components/MapLocationPickerModal';
import {
  listCustomers,
  listDrivers,
  listVehicles,
} from '@/services/masterDataService';
import {
  assignDriverToOrder,
  createDeliveryOrder,
  DELIVERY_STATUS_META,
  getDeliveryTimeline,
  listDeliveryOrders,
  updateDeliveryStatus,
} from '@/services/deliveryService';
import type {
  Customer,
  DeliveryEvent,
  DeliveryOrder,
  DeliveryProof,
  DeliveryStatus,
  Driver,
  Vehicle,
} from '@/types/database';

export const DeliveriesPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';
  const actorId = profile?.id ?? '';

  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryStatus>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mapPickerTarget, setMapPickerTarget] = useState<
    'pickup' | 'destination' | null
  >(null);

  const [assignModalOrder, setAssignModalOrder] = useState<DeliveryOrder | null>(null);
  const [assignForm, setAssignForm] = useState({
    driver_id: '',
    vehicle_id: '',
    reason: '',
  });

  const [detailOrder, setDetailOrder] = useState<DeliveryOrder | null>(null);
  const [timeline, setTimeline] = useState<{
    events: DeliveryEvent[];
    proofs: DeliveryProof[];
  }>({ events: [], proofs: [] });

  const [form, setForm] = useState({
    customer_id: '',
    customer_name: '',
    customer_phone: '',
    pickup_address: 'Gudang Utama — Jl. Raya Bogor KM 24, Jakarta Timur',
    pickup_lat: '-6.3112',
    pickup_lng: '106.8665',
    destination_address: '',
    destination_lat: '-6.2246',
    destination_lng: '106.8095',
    item_name: '',
    item_quantity: '1',
    delivery_notes: '',
    driver_id: '',
    vehicle_id: '',
  });

  const loadAll = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ordData, drvData, vehData, custData] = await Promise.all([
        listDeliveryOrders(companyId),
        listDrivers(companyId),
        listVehicles(companyId),
        listCustomers(companyId),
      ]);
      setOrders(ordData);
      setDrivers(drvData);
      setVehicles(vehData);
      setCustomers(custData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat pengiriman');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSelectCustomer = (customerId: string) => {
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) {
      setForm((prev) => ({ ...prev, customer_id: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      customer_id: cust.id,
      customer_name: cust.name,
      customer_phone: cust.phone,
      destination_address: cust.address,
      destination_lat: cust.latitude != null ? String(cust.latitude) : prev.destination_lat,
      destination_lng: cust.longitude != null ? String(cust.longitude) : prev.destination_lng,
    }));
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await createDeliveryOrder(companyId, actorId, {
        customer_id: form.customer_id || null,
        customer_name: form.customer_name,
        customer_phone: form.customer_phone,
        pickup_address: form.pickup_address,
        pickup_lat: Number(form.pickup_lat),
        pickup_lng: Number(form.pickup_lng),
        destination_address: form.destination_address,
        destination_lat: Number(form.destination_lat),
        destination_lng: Number(form.destination_lng),
        item_name: form.item_name,
        item_quantity: Number(form.item_quantity) || 1,
        delivery_notes: form.delivery_notes,
        driver_id: form.driver_id || undefined,
        vehicle_id: form.vehicle_id || undefined,
      });
      setCreateOpen(false);
      setNoticeMsg(`Pengiriman ${created.order_number} berhasil dibuat.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat pengiriman');
    } finally {
      setSaving(false);
    }
  };

  const openAssignModal = (order: DeliveryOrder) => {
    setAssignModalOrder(order);
    setAssignForm({
      driver_id: order.active_assignment?.driver_id ?? drivers[0]?.id ?? '',
      vehicle_id: order.active_assignment?.vehicle_id ?? vehicles[0]?.id ?? '',
      reason: '',
    });
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalOrder) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await assignDriverToOrder(
        companyId,
        assignModalOrder.id,
        assignForm.driver_id,
        assignForm.vehicle_id,
        actorId,
        assignModalOrder.active_assignment ? assignForm.reason : undefined
      );
      setNoticeMsg(`Penugasan untuk ${assignModalOrder.order_number} diperbarui.`);
      setAssignModalOrder(null);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menugaskan driver');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelOrder = async (order: DeliveryOrder) => {
    if (!window.confirm(`Batalkan pengiriman ${order.order_number}?`)) return;
    try {
      await updateDeliveryStatus(
        companyId,
        order,
        'cancelled',
        actorId,
        'Dibatalkan oleh Owner/Admin'
      );
      setNoticeMsg(`Pengiriman ${order.order_number} dibatalkan.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membatalkan pengiriman');
    }
  };

  const openDetailModal = async (order: DeliveryOrder) => {
    setDetailOrder(order);
    try {
      const res = await getDeliveryTimeline(order.id);
      setTimeline(res);
    } catch {
      setTimeline({ events: [], proofs: [] });
    }
  };

  const filtered = orders.filter((o) => {
    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      o.order_number.toLowerCase().includes(q) ||
      o.customer_name.toLowerCase().includes(q) ||
      o.item_name.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const resolveDriverName = (order: DeliveryOrder) => {
    if (order.active_assignment?.driver?.profile?.full_name) {
      return order.active_assignment.driver.profile.full_name;
    }
    if (order.active_assignment?.driver_id) {
      const drv = drivers.find((d) => d.id === order.active_assignment?.driver_id);
      return drv?.profile?.full_name ?? drv?.driver_code ?? 'Driver Ditugaskan';
    }
    return null;
  };

  const resolveVehicleLabel = (order: DeliveryOrder) => {
    if (order.active_assignment?.vehicle) {
      return `${order.active_assignment.vehicle.name} (${order.active_assignment.vehicle.plate_number})`;
    }
    if (order.active_assignment?.vehicle_id) {
      const veh = vehicles.find((v) => v.id === order.active_assignment?.vehicle_id);
      return veh ? `${veh.name} (${veh.plate_number})` : null;
    }
    return null;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Manajemen Pengiriman
          </h1>
          <p className="text-xs text-slate-500">
            Buat order pengiriman, tugaskan driver & armada, dan pantau status perjalanan
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Buat Pengiriman
        </button>
      </div>

      {noticeMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <span>{noticeMsg}</span>
          <button type="button" onClick={() => setNoticeMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no. pengiriman, pelanggan, atau barang..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | DeliveryStatus)
          }
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
        >
          <option value="all">Semua Status</option>
          {Object.entries(DELIVERY_STATUS_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">No. Pengiriman</th>
                <th className="px-4 py-3">Pelanggan & Tujuan</th>
                <th className="px-4 py-3">Barang</th>
                <th className="px-4 py-3">Driver & Armada</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Memuat daftar pengiriman...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Belum ada data pengiriman. Klik &ldquo;Buat Pengiriman&rdquo; untuk memulai.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => {
                  const meta = DELIVERY_STATUS_META[ord.status];
                  const driverName = resolveDriverName(ord);
                  const vehLabel = resolveVehicleLabel(ord);
                  const canCancel = [
                    'pending_assignment',
                    'waiting_driver',
                    'assigned',
                    'heading_to_pickup',
                  ].includes(ord.status);
                  const canAssign = ![
                    'completed',
                    'failed',
                    'cancelled',
                  ].includes(ord.status);

                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-extrabold text-slate-900">
                        <div>{ord.order_number}</div>
                        <div className="text-[10.5px] font-normal text-slate-400">
                          {new Date(ord.created_at).toLocaleDateString('id-ID')}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <div className="font-bold text-slate-900">
                          {ord.customer_name}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {ord.destination_address}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                          <Package className="h-3.5 w-3.5 text-blue-600" />
                          {ord.item_name} ({ord.item_quantity})
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {driverName ? (
                          <div>
                            <div className="font-bold text-slate-900">
                              {driverName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {vehLabel}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-amber-600">
                            Belum ditugaskan
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetailModal(ord)}
                            title="Detail & Riwayat"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canAssign && (
                            <button
                              type="button"
                              onClick={() => openAssignModal(ord)}
                              title={
                                driverName ? 'Ganti Driver (Reassign)' : 'Tugaskan Driver'
                              }
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                            >
                              {driverName ? (
                                <RefreshCw className="h-4 w-4" />
                              ) : (
                                <UserPlus className="h-4 w-4" />
                              )}
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => handleCancelOrder(ord)}
                              title="Batalkan Pengiriman"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Delivery Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                Buat Pengiriman Baru
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Pilih dari Master Pelanggan (Opsional)
                </label>
                <select
                  value={form.customer_id}
                  onChange={(e) => handleSelectCustomer(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-blue-500"
                >
                  <option value="">-- Input Manual --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama Pelanggan *
                  </label>
                  <input
                    required
                    value={form.customer_name}
                    onChange={(e) =>
                      setForm({ ...form, customer_name: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    No. Telepon Pelanggan *
                  </label>
                  <input
                    required
                    value={form.customer_phone}
                    onChange={(e) =>
                      setForm({ ...form, customer_phone: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-800">Lokasi Pengambilan</div>
                  <button
                    type="button"
                    onClick={() => setMapPickerTarget('pickup')}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700"
                  >
                    <MapPin className="h-3 w-3" />
                    Pilih di Peta
                  </button>
                </div>
                <input
                  required
                  value={form.pickup_address}
                  onChange={(e) =>
                    setForm({ ...form, pickup_address: e.target.value })
                  }
                  placeholder="Alamat pengambilan"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-blue-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.pickup_lat}
                    onChange={(e) =>
                      setForm({ ...form, pickup_lat: e.target.value })
                    }
                    placeholder="Pickup Lat"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 outline-none"
                  />
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.pickup_lng}
                    onChange={(e) =>
                      setForm({ ...form, pickup_lng: e.target.value })
                    }
                    placeholder="Pickup Lng"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-800">Lokasi Tujuan</div>
                  <button
                    type="button"
                    onClick={() => setMapPickerTarget('destination')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                  >
                    <MapPin className="h-3 w-3" />
                    Pilih di Peta
                  </button>
                </div>
                <input
                  required
                  value={form.destination_address}
                  onChange={(e) =>
                    setForm({ ...form, destination_address: e.target.value })
                  }
                  placeholder="Alamat tujuan pengiriman"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-blue-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.destination_lat}
                    onChange={(e) =>
                      setForm({ ...form, destination_lat: e.target.value })
                    }
                    placeholder="Tujuan Lat"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 outline-none"
                  />
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.destination_lng}
                    onChange={(e) =>
                      setForm({ ...form, destination_lng: e.target.value })
                    }
                    placeholder="Tujuan Lng"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama Barang *
                  </label>
                  <input
                    required
                    value={form.item_name}
                    onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                    placeholder="Misal: Elektronik / Paket Koli"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jumlah *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.item_quantity}
                    onChange={(e) =>
                      setForm({ ...form, item_quantity: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tugaskan Driver (Opsional)
                  </label>
                  <select
                    value={form.driver_id}
                    onChange={(e) => setForm({ ...form, driver_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  >
                    <option value="">-- Tugaskan Nanti --</option>
                    {drivers
                      .filter((d) => d.account_status === 'active')
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.driver_code} — {d.profile?.full_name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Pilih Kendaraan
                  </label>
                  <select
                    value={form.vehicle_id}
                    onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  >
                    <option value="">-- Pilih Armada --</option>
                    {vehicles
                      .filter((v) => v.status !== 'inactive' && v.status !== 'maintenance')
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.plate_number})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Catatan Pengiriman
                </label>
                <input
                  value={form.delivery_notes}
                  onChange={(e) =>
                    setForm({ ...form, delivery_notes: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pengiriman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign / Reassign Driver Modal */}
      {assignModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                {assignModalOrder.active_assignment
                  ? `Ganti Driver (${assignModalOrder.order_number})`
                  : `Tugaskan Driver (${assignModalOrder.order_number})`}
              </h2>
              <button
                type="button"
                onClick={() => setAssignModalOrder(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Driver *
                </label>
                <select
                  required
                  value={assignForm.driver_id}
                  onChange={(e) =>
                    setAssignForm({ ...assignForm, driver_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                >
                  <option value="">-- Pilih Driver --</option>
                  {drivers
                    .filter((d) => d.account_status === 'active')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.driver_code} — {d.profile?.full_name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Kendaraan *
                </label>
                <select
                  required
                  value={assignForm.vehicle_id}
                  onChange={(e) =>
                    setAssignForm({ ...assignForm, vehicle_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                >
                  <option value="">-- Pilih Kendaraan --</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.plate_number})
                    </option>
                  ))}
                </select>
              </div>

              {assignModalOrder.active_assignment && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Alasan Pengalihan (Reassignment) *
                  </label>
                  <input
                    required
                    value={assignForm.reason}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, reason: e.target.value })
                    }
                    placeholder="Misal: Kendaraan mengalami kendala teknis"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOrder(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Penugasan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Timeline Modal */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {detailOrder.order_number}
                </h2>
                <p className="text-xs text-slate-500">{detailOrder.customer_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="rounded-xl bg-slate-50 p-3 space-y-1.5">
                <div>
                  <span className="font-semibold text-slate-500">Pengambilan:</span>{' '}
                  <span className="text-slate-800">{detailOrder.pickup_address}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Tujuan:</span>{' '}
                  <span className="text-slate-800">
                    {detailOrder.destination_address}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Barang:</span>{' '}
                  <span className="text-slate-800">
                    {detailOrder.item_name} ({detailOrder.item_quantity})
                  </span>
                </div>
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 font-bold text-slate-900">
                  <Clock className="h-4 w-4 text-blue-600" />
                  Timeline Status
                </h3>
                <div className="space-y-2 border-l-2 border-slate-200 pl-3">
                  {timeline.events.length === 0 ? (
                    <p className="text-slate-400">Belum ada catatan aktivitas.</p>
                  ) : (
                    timeline.events.map((ev) => (
                      <div key={ev.id} className="relative">
                        <div className="font-bold text-slate-800">
                          {ev.new_status
                            ? DELIVERY_STATUS_META[ev.new_status as DeliveryStatus]?.label ??
                              ev.new_status
                            : ev.event_type}
                        </div>
                        {ev.notes && (
                          <div className="text-[11px] text-slate-600">{ev.notes}</div>
                        )}
                        <div className="text-[10px] text-slate-400">
                          {new Date(ev.created_at).toLocaleString('id-ID')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {timeline.proofs.length > 0 && (
                <div>
                  <h3 className="mb-2 font-bold text-slate-900">
                    Bukti Pengiriman (POD)
                  </h3>
                  {timeline.proofs.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-slate-200 p-3 space-y-2"
                    >
                      <img
                        src={p.photo_url}
                        alt="Bukti pengiriman"
                        className="max-h-52 w-full rounded-lg object-cover"
                      />
                      <div className="text-[11px] text-slate-700">
                        Penerima: <strong>{p.recipient_name || '-'}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <MapLocationPickerModal
        open={mapPickerTarget !== null}
        title={
          mapPickerTarget === 'pickup'
            ? 'Pilih Titik Lokasi Pengambilan'
            : 'Pilih Titik Lokasi Tujuan'
        }
        initialLat={
          mapPickerTarget === 'pickup'
            ? Number(form.pickup_lat)
            : Number(form.destination_lat)
        }
        initialLng={
          mapPickerTarget === 'pickup'
            ? Number(form.pickup_lng)
            : Number(form.destination_lng)
        }
        initialAddress={
          mapPickerTarget === 'pickup'
            ? form.pickup_address
            : form.destination_address
        }
        onClose={() => setMapPickerTarget(null)}
        onSelect={({ address, lat, lng }) => {
          if (mapPickerTarget === 'pickup') {
            setForm((prev) => ({
              ...prev,
              pickup_address: address,
              pickup_lat: String(lat),
              pickup_lng: String(lng),
            }));
          } else if (mapPickerTarget === 'destination') {
            setForm((prev) => ({
              ...prev,
              destination_address: address,
              destination_lat: String(lat),
              destination_lng: String(lng),
            }));
          }
          setMapPickerTarget(null);
        }}
      />
    </div>
  );
};
