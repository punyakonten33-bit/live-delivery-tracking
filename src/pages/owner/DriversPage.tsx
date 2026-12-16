import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  createDriverAccount,
  deleteDriver,
  listDrivers,
  sendDriverPasswordReset,
  updateDriver,
} from '@/services/masterDataService';
import type { Driver, DriverAccountStatus } from '@/types/database';

const STATUS_BADGE: Record<DriverAccountStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  suspended: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const DriversPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DriverAccountStatus>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
    driver_code: '',
    address: '',
    license_number: '',
    account_status: 'active' as DriverAccountStatus,
  });

  const loadData = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await listDrivers(companyId);
      setDrivers(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data driver');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingDriver(null);
    setModalError(null);
    setForm({
      full_name: '',
      email: '',
      password: '',
      phone: '',
      driver_code: `DRV-${String(drivers.length + 1).padStart(3, '0')}`,
      address: '',
      license_number: '',
      account_status: 'active',
    });
    setModalOpen(true);
  };

  const openEditModal = (d: Driver) => {
    setEditingDriver(d);
    setModalError(null);
    setForm({
      full_name: d.profile?.full_name ?? '',
      email: d.profile?.email ?? '',
      password: '',
      phone: d.profile?.phone ?? '',
      driver_code: d.driver_code,
      address: d.address ?? '',
      license_number: d.license_number ?? '',
      account_status: d.account_status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setModalError(null);
    try {
      if (editingDriver) {
        await updateDriver(editingDriver.id, editingDriver.profile_id, {
          full_name: form.full_name,
          phone: form.phone,
          driver_code: form.driver_code,
          address: form.address,
          license_number: form.license_number,
          account_status: form.account_status,
        });
        setNoticeMsg(`Data driver ${form.full_name} berhasil diperbarui.`);
      } else {
        await createDriverAccount(companyId, {
          full_name: form.full_name,
          email: form.email,
          password: form.password,
          phone: form.phone,
          driver_code: form.driver_code,
          address: form.address,
          license_number: form.license_number,
        });
        setNoticeMsg(`Akun driver ${form.full_name} berhasil dibuat.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan driver';
      setModalError(msg);
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (email?: string) => {
    if (!email) return;
    try {
      await sendDriverPasswordReset(email);
      setNoticeMsg(`Email reset password dikirim ke ${email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim reset password');
    }
  };

  const handleToggleActive = async (d: Driver) => {
    const nextStatus: DriverAccountStatus =
      d.account_status === 'active' ? 'inactive' : 'active';
    try {
      await updateDriver(d.id, d.profile_id, {
        full_name: d.profile?.full_name ?? '',
        phone: d.profile?.phone ?? '',
        driver_code: d.driver_code,
        address: d.address ?? '',
        license_number: d.license_number ?? '',
        account_status: nextStatus,
      });
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status driver');
    }
  };

  const handleDeleteDriver = async (d: Driver) => {
    const name = d.profile?.full_name ?? d.driver_code;
    if (!window.confirm(`Hapus permanen driver ${name}?`)) return;
    setErrorMsg(null);
    try {
      await deleteDriver(d.id);
      setNoticeMsg(`Driver ${name} berhasil dihapus.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus driver');
    }
  };

  const filtered = drivers.filter((d) => {
    const matchesStatus = statusFilter === 'all' || d.account_status === statusFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      d.driver_code.toLowerCase().includes(q) ||
      (d.profile?.full_name ?? '').toLowerCase().includes(q) ||
      (d.profile?.phone ?? '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Master Data Driver</h1>
          <p className="text-xs text-slate-500">
            Kelola akun driver, nomor SIM, status aktif, dan reset akses
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Driver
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

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode, nama, atau nomor HP..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
          />
        </div>
        <div className="flex items-center gap-2">
          {(['all', 'active', 'inactive', 'suspended'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'all' ? 'Semua' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Kontak</th>
                <th className="px-4 py-3">No. SIM</th>
                <th className="px-4 py-3">Bergabung</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Memuat data driver...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Tidak ada driver yang sesuai.
                  </td>
                </tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {d.driver_code}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">
                        {d.profile?.full_name ?? '-'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {d.address || 'Alamat belum diisi'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{d.profile?.phone || '-'}</div>
                      <div className="text-[11px] text-slate-500">
                        {d.profile?.email}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {d.license_number || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{d.joined_at}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold capitalize ${
                          STATUS_BADGE[d.account_status]
                        }`}
                      >
                        {d.account_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(d)}
                          title="Edit Driver"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetPassword(d.profile?.email)}
                          title="Kirim Reset Password"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                        >
                          <KeyRound className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(d)}
                          title={
                            d.account_status === 'active'
                              ? 'Nonaktifkan Driver'
                              : 'Aktifkan Driver'
                          }
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                        >
                          {d.account_status === 'active' ? (
                            <UserX className="h-4 w-4 text-rose-500" />
                          ) : (
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDriver(d)}
                          title="Hapus Driver"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingDriver ? 'Edit Data Driver' : 'Tambah Akun Driver Baru'}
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
                    Kode Driver *
                  </label>
                  <input
                    required
                    value={form.driver_code}
                    onChange={(e) => setForm({ ...form, driver_code: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama Lengkap *
                  </label>
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {!editingDriver && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Email Login *
                    </label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Password Awal *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nomor Telepon
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nomor SIM
                  </label>
                  <input
                    value={form.license_number}
                    onChange={(e) => setForm({ ...form, license_number: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Alamat</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>

              {editingDriver && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status Akun
                  </label>
                  <select
                    value={form.account_status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        account_status: e.target.value as DriverAccountStatus,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              )}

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
