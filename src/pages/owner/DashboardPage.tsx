import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  PauseCircle,
  Truck,
  Users,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { listDrivers } from '@/services/masterDataService';
import { listDeliveryOrders } from '@/services/deliveryService';
import { fetchLiveLocations } from '@/services/gpsTrackingService';
import type {
  DeliveryOrder,
  Driver,
  DriverLiveLocation,
} from '@/types/database';

export const DashboardPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [liveLocs, setLiveLocs] = useState<DriverLiveLocation[]>([]);

  useEffect(() => {
    if (!companyId) return;
    Promise.all([
      listDrivers(companyId),
      listDeliveryOrders(companyId),
      fetchLiveLocations(companyId),
    ])
      .then(([d, o, l]) => {
        setDrivers(d);
        setOrders(o);
        setLiveLocs(l);
      })
      .catch(() => {});
  }, [companyId]);

  const stats = useMemo(() => {
    const now = Date.now();
    const onlineLocs = liveLocs.filter(
      (l) => now - new Date(l.recorded_at).getTime() <= 60_000
    );
    const moving = onlineLocs.filter((l) => l.is_moving).length;
    const stopped = onlineLocs.filter((l) => !l.is_moving).length;
    const offline = Math.max(0, drivers.length - onlineLocs.length);

    const activeDeliveries = orders.filter((o) =>
      [
        'assigned',
        'heading_to_pickup',
        'picked_up',
        'in_transit',
        'arrived',
      ].includes(o.status)
    ).length;
    const completedDeliveries = orders.filter(
      (o) => o.status === 'completed'
    ).length;
    const delayedOrFailed = orders.filter(
      (o) =>
        o.status === 'failed' ||
        (o.estimated_arrival_at &&
          o.status !== 'completed' &&
          new Date(o.estimated_arrival_at).getTime() < now)
    ).length;

    return {
      totalDrivers: drivers.length,
      online: onlineLocs.length,
      moving,
      stopped,
      offline,
      activeDeliveries,
      completedDeliveries,
      delayedOrFailed,
    };
  }, [drivers, orders, liveLocs]);

  const summaryCards = [
    { label: 'Total Driver', value: stats.totalDrivers, icon: Users, tone: 'text-slate-700 bg-slate-100' },
    { label: 'Driver Online', value: stats.online, icon: Activity, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Driver Moving', value: stats.moving, icon: Navigation, tone: 'text-blue-700 bg-blue-50' },
    { label: 'Driver Stopped', value: stats.stopped, icon: PauseCircle, tone: 'text-amber-700 bg-amber-50' },
    { label: 'Driver Offline', value: stats.offline, icon: WifiOff, tone: 'text-rose-700 bg-rose-50' },
    { label: 'Delivery Active', value: stats.activeDeliveries, icon: Truck, tone: 'text-blue-700 bg-blue-50' },
    { label: 'Delivery Completed', value: stats.completedDeliveries, icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Delivery Delayed', value: stats.delayedOrFailed, icon: Clock, tone: 'text-rose-700 bg-rose-50' },
  ];

  // Daily delivery chart (last 7 days)
  const dailyBars = useMemo(() => {
    const days: Array<{ label: string; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const count = orders.filter((o) => o.created_at.slice(0, 10) === iso).length;
      days.push({
        label: d.toLocaleDateString('id-ID', { weekday: 'short' }),
        count,
      });
    }
    return days;
  }, [orders]);

  const maxBar = Math.max(1, ...dailyBars.map((b) => b.count));

  const hasGoogleMapsKey = Boolean(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY &&
      !String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY).includes('your-google-maps')
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Dashboard Operasional
          </h1>
          <p className="text-xs text-slate-500">
            Ringkasan armada, status driver real-time, dan performa pengiriman
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              isSupabaseConfigured
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isSupabaseConfigured ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {isSupabaseConfigured ? 'Supabase Terhubung' : 'Mode Preview Dev'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              hasGoogleMapsKey
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            {hasGoogleMapsKey ? 'Google Maps Siap' : 'Peta: OpenStreetMap (Gratis)'}
          </span>
        </div>
      </div>

      {/* 8 Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  {card.label}
                </span>
                <div className={`rounded-xl p-2 ${card.tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums">
                {card.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts & Active Drivers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Statistik Pengiriman Harian (7 Hari Terakhir)
              </h2>
              <p className="text-xs text-slate-500">
                Total {orders.length} order tercatat pada sistem
              </p>
            </div>
            <Link
              to="/owner/live-tracking"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
            >
              <MapPin className="h-3.5 w-3.5" />
              Buka Live Map
            </Link>
          </div>

          <div className="flex h-48 items-end gap-3 pt-4">
            {dailyBars.map((bar) => (
              <div
                key={bar.label}
                className="flex flex-1 flex-col items-center gap-2"
              >
                <span className="text-[11px] font-bold text-slate-700">
                  {bar.count}
                </span>
                <div className="w-full flex-1 flex items-end">
                  <div
                    className="w-full rounded-t-xl bg-blue-600/90 transition-all"
                    style={{
                      height: `${Math.max(8, Math.round((bar.count / maxBar) * 100))}%`,
                    }}
                  />
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {bar.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Daftar Driver Terdaftar
            </h2>
            <Link
              to="/owner/drivers"
              className="text-xs font-bold text-blue-600 hover:underline"
            >
              Kelola
            </Link>
          </div>

          {drivers.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center rounded-xl bg-slate-50 p-4 text-center">
              <p className="text-xs font-medium text-slate-600">
                Belum ada driver terdaftar.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-52 overflow-y-auto">
              {drivers.map((d) => {
                const live = liveLocs.find((l) => l.driver_id === d.id);
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">
                        {d.profile?.full_name ?? d.driver_code}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        {d.driver_code}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        live
                          ? live.is_moving
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {live ? (live.is_moving ? 'Moving' : 'Stopped') : 'Offline'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
