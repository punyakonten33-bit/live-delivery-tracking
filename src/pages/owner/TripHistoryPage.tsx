import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Clock,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Route,
  StopCircle,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  calculateBearing,
  createVehicleMarker,
  drawActualRoute,
  fitAllVehicles,
  initializeMap,
  isGoogleMapsConfigured,
  loadGoogleMaps,
  updateVehiclePosition,
} from '@/lib/googleMaps';
import {
  createLeafletVehicleMarker,
  drawLeafletActualRoute,
  fitLeafletAllVehicles,
  initializeLeafletMap,
  updateLeafletVehiclePosition,
} from '@/lib/leafletMaps';
import {
  analyzeTripLocations,
  fetchGpsHistory,
} from '@/services/gpsHistoryService';
import { listDrivers } from '@/services/masterDataService';
import { listDeliveryOrders } from '@/services/deliveryService';
import type { DeliveryOrder, Driver, GpsLocation } from '@/types/database';

export const TripHistoryPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';
  const useGoogle = isGoogleMapsConfigured;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  // Google Maps refs
  const gMapRef = useRef<google.maps.Map | null>(null);
  const gRouteRef = useRef<google.maps.Polyline | null>(null);
  const gMarkerRef = useRef<google.maps.Marker | null>(null);
  const gStopsRef = useRef<google.maps.Marker[]>([]);

  // Leaflet OSM refs
  const lMapRef = useRef<L.Map | null>(null);
  const lRouteRef = useRef<L.Polyline | null>(null);
  const lMarkerRef = useRef<L.Marker | null>(null);
  const lStopsRef = useRef<L.Marker[]>([]);

  const [mapReady, setMapReady] = useState(false);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);

  const [driverId, setDriverId] = useState('');
  const [orderId, setOrderId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [points, setPoints] = useState<GpsLocation[]>([]);
  const [totalPoints, setTotalPoints] = useState(0);
  const [loading, setLoading] = useState(false);

  const [playIdx, setPlayIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 5 | 10>(1);

  useEffect(() => {
    if (!companyId) return;
    Promise.all([listDrivers(companyId), listDeliveryOrders(companyId)])
      .then(([drv, ord]) => {
        setDrivers(drv);
        setOrders(ord);
        if (drv[0]) setDriverId(drv[0].id);
      })
      .catch(() => {});
  }, [companyId]);

  useEffect(() => {
    let mounted = true;
    if (useGoogle) {
      loadGoogleMaps()
        .then(() => {
          if (!mounted || !mapContainerRef.current) return;
          gMapRef.current = initializeMap(mapContainerRef.current);
          setMapReady(true);
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }

    if (mapContainerRef.current && !lMapRef.current) {
      lMapRef.current = initializeLeafletMap(mapContainerRef.current);
      setMapReady(true);
    }

    return () => {
      mounted = false;
      if (lMapRef.current) {
        lMapRef.current.remove();
        lMapRef.current = null;
      }
    };
  }, [useGoogle]);

  const loadHistory = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setIsPlaying(false);
    setPlayIdx(0);
    try {
      const res = await fetchGpsHistory({
        companyId,
        driverId: driverId || undefined,
        deliveryOrderId: orderId || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page,
        pageSize: 200,
      });
      setPoints(res.points);
      setTotalPoints(res.total);
    } finally {
      setLoading(false);
    }
  }, [companyId, driverId, orderId, dateFrom, dateTo, page]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const analytics = useMemo(() => analyzeTripLocations(points), [points]);

  // Draw route & stop points
  useEffect(() => {
    if (!mapReady) return;

    gRouteRef.current?.setMap(null);
    gRouteRef.current = null;
    gMarkerRef.current?.setMap(null);
    gMarkerRef.current = null;
    gStopsRef.current.forEach((m) => m.setMap(null));
    gStopsRef.current = [];

    lRouteRef.current?.remove();
    lRouteRef.current = null;
    lMarkerRef.current?.remove();
    lMarkerRef.current = null;
    lStopsRef.current.forEach((m) => m.remove());
    lStopsRef.current = [];

    if (points.length === 0) return;

    const path = points.map((p) => ({ lat: p.latitude, lng: p.longitude }));
    const first = points[0];

    if (useGoogle && gMapRef.current) {
      const map = gMapRef.current;
      gRouteRef.current = drawActualRoute(map, path);
      fitAllVehicles(map, path);

      gStopsRef.current = analytics.stops.map(
        (s) =>
          new google.maps.Marker({
            map,
            position: { lat: s.latitude, lng: s.longitude },
            label: { text: 'P', color: '#fff', fontWeight: '700' },
            title: `Berhenti ${s.durationMinutes} mnt (${new Date(
              s.startedAt
            ).toLocaleTimeString('id-ID')})`,
          })
      );

      gMarkerRef.current = createVehicleMarker({
        map,
        position: { lat: first.latitude, lng: first.longitude },
        vehicleType: 'van',
        heading: first.heading ?? 0,
        gpsStatus: 'active',
        driverName: 'Playback',
        plateNumber: 'HIST',
        speedKmh: first.speed ?? 0,
      });
    } else if (!useGoogle && lMapRef.current) {
      const map = lMapRef.current;
      lRouteRef.current = drawLeafletActualRoute(map, path);
      fitLeafletAllVehicles(map, path);

      lStopsRef.current = analytics.stops.map((s) =>
        L.marker([s.latitude, s.longitude], {
          icon: L.divIcon({
            className: '',
            iconSize: [22, 22],
            iconAnchor: [11, 11],
            html: `<div title="Berhenti ${s.durationMinutes} mnt" style="width:22px;height:22px;border-radius:9999px;background:#f59e0b;color:#fff;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.3);">P</div>`,
          }),
        }).addTo(map)
      );

      lMarkerRef.current = createLeafletVehicleMarker({
        map,
        position: { lat: first.latitude, lng: first.longitude },
        vehicleType: 'van',
        heading: first.heading ?? 0,
        gpsStatus: 'active',
        driverName: 'Playback',
        plateNumber: 'HIST',
        speedKmh: first.speed ?? 0,
      });
    }
  }, [points, analytics.stops, mapReady, useGoogle]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || points.length < 2) return;
    const intervalMs = Math.max(80, Math.round(700 / playbackSpeed));
    const timer = setInterval(() => {
      setPlayIdx((prev) => {
        if (prev >= points.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isPlaying, playbackSpeed, points.length]);

  // Move playback marker when playIdx changes
  useEffect(() => {
    const current = points[playIdx];
    if (!current) return;

    const prev = points[Math.max(0, playIdx - 1)];
    const heading =
      current.heading ??
      calculateBearing(
        { lat: prev.latitude, lng: prev.longitude },
        { lat: current.latitude, lng: current.longitude }
      );

    if (useGoogle && gMarkerRef.current && gMapRef.current) {
      updateVehiclePosition(
        gMarkerRef.current,
        { lat: current.latitude, lng: current.longitude },
        'van',
        heading,
        'active',
        'Playback',
        'HIST',
        current.speed ?? 0
      );
      gMapRef.current.panTo({ lat: current.latitude, lng: current.longitude });
    } else if (!useGoogle && lMarkerRef.current && lMapRef.current) {
      updateLeafletVehiclePosition(
        lMarkerRef.current,
        { lat: current.latitude, lng: current.longitude },
        'van',
        heading,
        'active',
        'Playback',
        'HIST',
        current.speed ?? 0
      );
      lMapRef.current.panTo([current.latitude, current.longitude]);
    }
  }, [playIdx, points, useGoogle]);

  const currentPoint = points[playIdx] ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Riwayat Perjalanan & Playback GPS
          </h1>
          <p className="text-xs text-slate-500">
            Analisis jarak tempuh, durasi, titik berhenti, dan putar ulang rute aktual
          </p>
        </div>
        <span className="self-start rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">
          {useGoogle ? 'Google Maps' : 'OpenStreetMap (Gratis)'}
        </span>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4 text-xs">
        <div>
          <label className="mb-1 block font-semibold text-slate-600">Driver</label>
          <select
            value={driverId}
            onChange={(e) => {
              setDriverId(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-blue-500"
          >
            <option value="">Semua Driver</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.driver_code} — {d.profile?.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block font-semibold text-slate-600">
            Pengiriman (Opsional)
          </label>
          <select
            value={orderId}
            onChange={(e) => {
              setOrderId(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-blue-500"
          >
            <option value="">Semua Pengiriman</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} ({o.customer_name})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block font-semibold text-slate-600">
            Dari Tanggal
          </label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-1 block font-semibold text-slate-600">
            Sampai Tanggal
          </label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Trip Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Total Jarak</span>
            <Route className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-slate-900">
            {analytics.totalDistanceKm} km
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Durasi</span>
            <Clock className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-slate-900">
            {analytics.durationMinutes} mnt
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Rata-rata</span>
            <Gauge className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-slate-900">
            {analytics.avgSpeedKmh} km/j
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Maksimum</span>
            <Gauge className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-slate-900">
            {analytics.maxSpeedKmh} km/j
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Titik Berhenti</span>
            <StopCircle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1.5 text-lg font-extrabold text-slate-900">
            {analytics.stops.length} titik
          </div>
        </div>
      </div>

      {/* Playback Map + Controls */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="h-80 w-full bg-slate-100">
          <div ref={mapContainerRef} className="h-full w-full z-0" />
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={points.length < 2}
              onClick={() => setIsPlaying((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4" /> Jeda
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Putar Ulang
                </>
              )}
            </button>
            <button
              type="button"
              disabled={points.length === 0}
              onClick={() => {
                setIsPlaying(false);
                setPlayIdx(0);
              }}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1 ml-2">
              {([1, 2, 5, 10] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                    playbackSpeed === spd
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-1 items-center gap-3">
            <input
              type="range"
              min={0}
              max={Math.max(0, points.length - 1)}
              value={playIdx}
              onChange={(e) => {
                setIsPlaying(false);
                setPlayIdx(Number(e.target.value));
              }}
              className="flex-1 accent-blue-600"
            />
            <span className="shrink-0 font-bold text-slate-700 tabular-nums">
              {points.length > 0 ? `${playIdx + 1} / ${points.length}` : '0 / 0'}
            </span>
          </div>
        </div>

        {currentPoint && (
          <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-600 flex flex-wrap gap-4">
            <span>
              Waktu:{' '}
              <strong>
                {new Date(currentPoint.recorded_at).toLocaleString('id-ID')}
              </strong>
            </span>
            <span>
              Kecepatan: <strong>{currentPoint.speed ?? 0} km/j</strong>
            </span>
            <span>
              Koordinat:{' '}
              <strong>
                {currentPoint.latitude.toFixed(5)},{' '}
                {currentPoint.longitude.toFixed(5)}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Paginated GPS Coordinates Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 text-xs">
          <span className="font-bold text-slate-900">
            Log Koordinat GPS ({totalPoints} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <span>Hal. {page}</span>
            <button
              type="button"
              disabled={page * 200 >= totalPoints}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-64">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2">Waktu</th>
                <th className="px-4 py-2">Latitude</th>
                <th className="px-4 py-2">Longitude</th>
                <th className="px-4 py-2">Kecepatan</th>
                <th className="px-4 py-2">Akurasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    Memuat histori GPS...
                  </td>
                </tr>
              ) : points.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    Belum ada rekaman GPS untuk filter ini.
                  </td>
                </tr>
              ) : (
                points.slice(0, 50).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2">
                      {new Date(p.recorded_at).toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-2 tabular-nums">
                      {p.latitude.toFixed(6)}
                    </td>
                    <td className="px-4 py-2 tabular-nums">
                      {p.longitude.toFixed(6)}
                    </td>
                    <td className="px-4 py-2 font-semibold text-blue-600">
                      {p.speed ?? 0} km/j
                    </td>
                    <td className="px-4 py-2">
                      {p.accuracy ? `${Math.round(p.accuracy)} m` : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
