import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Truck, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  createVehicle,
  deleteVehicle,
  listVehicles,
  updateVehicle,
} from '@/services/masterDataService';
import type { Vehicle, VehicleStatus, VehicleType } from '@/types/database';

const VEHICLE_TYPE_LABEL: Record<VehicleType, string> = {
  motorcycle: 'Motor',
  car: 'Mobil',
  pickup: 'Pickup',
  van: 'Van',
  truck: 'Truk',
};

const VEHICLE_STATUS_BADGE: Record<VehicleStatus, string> = {
  available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  in_use: 'bg-blue-50 text-blue-700 border-blue-200',
  maintenance: 'bg-amber-50 text-amber-800 border-amber-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const VehiclesPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | VehicleType>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    vehicle_type: 'van' as VehicleType,
    plate_number: '',
    brand: '',
    model: '',
    color: '',
    year: String(new Date().getFullYear()),
    status: 'available' as VehicleStatus,
  });

  const loadData = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await listVehicles(companyId);
      setVehicles(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat kendaraan');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setModalError(null);
    setForm({
      name: '',
      vehicle_type: 'van',
      plate_number: '',
      brand: '',
      model: '',
      color: '',
      year: String(new Date().getFullYear()),
      status: 'available',
    });
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setModalError(null);
    setForm({
      name: v.name,
      vehicle_type: v.vehicle_type,
      plate_number: v.plate_number,
      brand: v.brand ?? '',
      model: v.model ?? '',
      color: v.color ?? '',
      year: v.year ? String(v.year) : '',
      status: v.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setModalError(null);
    const payload = {
      name: form.name,
      vehicle_type: form.vehicle_type,
      plate_number: form.plate_number,
      brand: form.brand,
      model: form.model,
      color: form.color,
      year: form.year.trim() ? Number(form.year) : null,
      status: form.status,
    };

    try {
      if (editing) {
        await updateVehicle(editing.id, payload);
      } else {
        await createVehicle(companyId, payload);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan kendaraan';
      setModalError(msg);
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (v: Vehicle) => {
    if (!window.confirm(`Hapus kendaraan ${v.name} (${v.plate_number})?`)) return;
    try {
      await deleteVehicle(v.id);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus kendaraan');
    }
  };

  const filtered = vehicles.filter((v) => {
    const matchesType = typeFilter === 'all' || v.vehicle_type === typeFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      v.name.toLowerCase().includes(q) ||
      v.plate_number.toLowerCase().includes(q) ||
      (v.brand ?? '').toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Master Data Kendaraan
          </h1>
          <p className="text-xs text-slate-500">
            Kelola armada motor, mobil, pickup, van, dan truk perusahaan
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Kendaraan
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, nomor polisi, atau merek..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'motorcycle', 'car', 'pickup', 'van', 'truck'] as const).map(
            (tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setTypeFilter(tp)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  typeFilter === tp
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tp === 'all' ? 'Semua' : VEHICLE_TYPE_LABEL[tp]}
              </button>
            )
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
            Memuat data kendaraan...
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
            Belum ada kendaraan yang sesuai.
          </div>
        ) : (
          filtered.map((v) => (
            <div
              key={v.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                      <Truck className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {v.name}
                      </div>
                      <div className="text-xs font-bold text-blue-600">
                        {v.plate_number}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      VEHICLE_STATUS_BADGE[v.status]
                    }`}
                  >
                    {v.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-[11px]">
                  <div>
                    <span className="text-slate-400">Jenis:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {VEHICLE_TYPE_LABEL[v.vehicle_type]}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Merek:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {v.brand || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Model:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {v.model || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Tahun/Warna:</span>{' '}
                    <span className="font-semibold text-slate-800">
                      {v.year || '-'} / {v.color || '-'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex justify-end gap-1 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => openEdit(v)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-600"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(v)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                {editing ? 'Edit Kendaraan' : 'Tambah Kendaraan Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama Kendaraan *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Misal: Gran Max Box 01"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nomor Polisi *
                  </label>
                  <input
                    required
                    value={form.plate_number}
                    onChange={(e) =>
                      setForm({ ...form, plate_number: e.target.value })
                    }
                    placeholder="B 1234 XYZ"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 uppercase outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jenis Kendaraan *
                  </label>
                  <select
                    value={form.vehicle_type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        vehicle_type: e.target.value as VehicleType,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  >
                    {Object.entries(VEHICLE_TYPE_LABEL).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status *
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as VehicleStatus })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  >
                    <option value="available">Available</option>
                    <option value="in_use">In Use</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Merek</label>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Model</label>
                  <input
                    value={form.model}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Warna</label>
                  <input
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Tahun</label>
                  <input
                    type="number"
                    min={1980}
                    max={2100}
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
