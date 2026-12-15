import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { listDeliveryOrders, DELIVERY_STATUS_META } from '@/services/deliveryService';
import { listDrivers, listVehicles } from '@/services/masterDataService';
import {
  buildDriverPerformance,
  exportOrdersToCsv,
  filterOrdersForReport,
} from '@/services/reportsService';
import type { DeliveryOrder, Driver, Vehicle } from '@/types/database';

export const ReportsPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';

  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [tab, setTab] = useState<'deliveries' | 'performance'>('deliveries');

  const [filter, setFilter] = useState({
    dateFrom: '',
    dateTo: '',
    driverId: '',
    vehicleId: '',
    status: 'all',
  });

  useEffect(() => {
    if (!companyId) return;
    Promise.all([
      listDeliveryOrders(companyId),
      listDrivers(companyId),
      listVehicles(companyId),
    ])
      .then(([o, d, v]) => {
        setOrders(o);
        setDrivers(d);
        setVehicles(v);
      })
      .catch(() => {});
  }, [companyId]);

  const filteredOrders = useMemo(
    () => filterOrdersForReport(orders, filter),
    [orders, filter]
  );

  const performanceRows = useMemo(
    () => buildDriverPerformance(filteredOrders, drivers),
    [filteredOrders, drivers]
  );

  const completedCount = filteredOrders.filter(
    (o) => o.status === 'completed'
  ).length;
  const failedCount = filteredOrders.filter((o) => o.status === 'failed').length;
  const completionRate =
    filteredOrders.length > 0
      ? Math.round((completedCount / filteredOrders.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Laporan Operasional
          </h1>
          <p className="text-xs text-slate-500">
            Laporan pengiriman harian, bulanan, performa driver, serta export Excel & PDF
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => exportOrdersToCsv(filteredOrders, drivers, vehicles)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel (CSV)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5 text-xs print:hidden">
        <div>
          <label className="mb-1 block font-semibold text-slate-600">
            Dari Tanggal
          </label>
          <input
            type="date"
            value={filter.dateFrom}
            onChange={(e) => setFilter({ ...filter, dateFrom: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block font-semibold text-slate-600">
            Sampai Tanggal
          </label>
          <input
            type="date"
            value={filter.dateTo}
            onChange={(e) => setFilter({ ...filter, dateTo: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block font-semibold text-slate-600">Driver</label>
          <select
            value={filter.driverId}
            onChange={(e) => setFilter({ ...filter, driverId: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none"
          >
            <option value="">Semua Driver</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.profile?.full_name ?? d.driver_code}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block font-semibold text-slate-600">
            Kendaraan
          </label>
          <select
            value={filter.vehicleId}
            onChange={(e) => setFilter({ ...filter, vehicleId: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none"
          >
            <option value="">Semua Armada</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.plate_number})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block font-semibold text-slate-600">Status</label>
          <select
            value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none"
          >
            <option value="all">Semua Status</option>
            {Object.entries(DELIVERY_STATUS_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Pengiriman</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {filteredOrders.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Selesai</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-600">
            {completedCount}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Gagal</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-600">
            {failedCount}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Tingkat Penyelesaian</div>
          <div className="mt-1 text-2xl font-extrabold text-blue-600">
            {completionRate}%
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 print:hidden">
        <button
          type="button"
          onClick={() => setTab('deliveries')}
          className={`rounded-xl px-4 py-2 text-xs font-bold ${
            tab === 'deliveries'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          Laporan Pengiriman
        </button>
        <button
          type="button"
          onClick={() => setTab('performance')}
          className={`rounded-xl px-4 py-2 text-xs font-bold ${
            tab === 'performance'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          Performa Driver
        </button>
      </div>

      {/* Report Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          {tab === 'deliveries' ? (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                <tr>
                  <th className="px-4 py-3">No. Pengiriman</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">Barang</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Tidak ada data pengiriman pada rentang filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {o.order_number}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {o.created_at.slice(0, 10)}
                      </td>
                      <td className="px-4 py-3">{o.customer_name}</td>
                      <td className="px-4 py-3">
                        {o.item_name} ({o.item_quantity})
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            DELIVERY_STATUS_META[o.status].badge
                          }`}
                        >
                          {DELIVERY_STATUS_META[o.status].label}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Driver</th>
                  <th className="px-4 py-3">Total Tugas</th>
                  <th className="px-4 py-3">Selesai</th>
                  <th className="px-4 py-3">Gagal</th>
                  <th className="px-4 py-3">Rata-rata Durasi</th>
                  <th className="px-4 py-3">Completion Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {performanceRows.map((row) => (
                  <tr key={row.driverId}>
                    <td className="px-4 py-3 font-bold">{row.driverCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {row.driverName}
                    </td>
                    <td className="px-4 py-3">{row.totalOrders}</td>
                    <td className="px-4 py-3 font-bold text-emerald-600">
                      {row.completedOrders}
                    </td>
                    <td className="px-4 py-3 font-bold text-rose-600">
                      {row.failedOrders}
                    </td>
                    <td className="px-4 py-3">{row.avgDurationMin} mnt</td>
                    <td className="px-4 py-3 font-extrabold text-blue-600">
                      {row.completionRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
