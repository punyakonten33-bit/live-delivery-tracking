import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Eye,
  EyeOff,
  Maximize2,
  Navigation,
  Phone,
  Route,
  Search,
  Truck,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  animateVehicleMovement,
  calculateBearing,
  calculateRoute,
  createVehicleMarker,
  drawActualRoute,
  drawPlannedRoute,
  fitAllVehicles,
  focusVehicle,
  initializeMap,
  isGoogleMapsConfigured,
  loadGoogleMaps,
  reverseGeocodeLocation,
  updateVehiclePosition,
} from '@/lib/googleMaps';
import {
  animateLeafletVehicleMovement,
  calculateOsmRoute,
  createLeafletVehicleMarker,
  drawLeafletActualRoute,
  drawLeafletPlannedRoute,
  fitLeafletAllVehicles,
  focusLeafletVehicle,
  initializeLeafletMap,
  reverseGeocodeOsm,
  updateLeafletVehiclePosition,
} from '@/lib/leafletMaps';
import {
  fetchLiveLocations,
  fetchOrderActualRoute,
  subscribeToLiveLocations,
} from '@/services/gpsTrackingService';
import { listDrivers, listVehicles } from '@/services/masterDataService';
import { listDeliveryOrders } from '@/services/deliveryService';
import type {
  DeliveryOrder,
  Driver,
  DriverLiveLocation,
  GpsStatus,
  Vehicle,
} from '@/types/database';

const STALE_THRESHOLD_MS = 30_000;

function computeEffectiveStatus(loc: DriverLiveLocation): GpsStatus {
  const ageMs = Date.now() - new Date(loc.recorded_at).getTime();
  if (ageMs > STALE_THRESHOLD_MS) return 'stale';
  return loc.gps_status;
}

export const LiveTrackingPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';
  const useGoogle = isGoogleMapsConfigured;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  // Google Maps refs
  const gMapRef = useRef<google.maps.Map | null>(null);
  const gMarkersRef = useRef<Map<string, google.maps.Marker>>(new Map());
  const gPlannedRef = useRef<google.maps.Polyline | null>(null);
  const gActualRef = useRef<google.maps.Polyline | null>(null);
  const gEndpointsRef = useRef<google.maps.Marker[]>([]);

  // Leaflet OSM refs
  const lMapRef = useRef<L.Map | null>(null);
  const lMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const lPlannedRef = useRef<L.Polyline | null>(null);
  const lActualRef = useRef<L.Polyline | null>(null);
  const lEndpointsRef = useRef<L.Marker[]>([]);

  const prevPosRef = useRef<
    Map<string, { lat: number; lng: number; heading: number }>
  >(new Map());
  const cancelAnimRef = useRef<Map<string, () => void>>(new Map());

  const [mapReady, setMapReady] = useState(false);
  const [liveMap, setLiveMap] = useState<Record<string, DriverLiveLocation>>({});
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);

  const [panelOpen, setPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'moving' | 'stopped' | 'stale'
  >('all');
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [followSelected, setFollowSelected] = useState(false);
  const [showRoutes, setShowRoutes] = useState(true);
  const [resolvedAddress, setResolvedAddress] = useState<string>('-');
  const [routeStats, setRouteStats] = useState<{
    distanceKm: number;
    etaMinutes: number;
  } | null>(null);
  const [, setTick] = useState(0);

  // Load metadata + initial live locations + Realtime subscription
  useEffect(() => {
    if (!companyId) return;

    Promise.all([
      listDrivers(companyId),
      listVehicles(companyId),
      listDeliveryOrders(companyId),
      fetchLiveLocations(companyId),
    ])
      .then(([drv, veh, ord, lives]) => {
        setDrivers(drv);
        setVehicles(veh);
        setOrders(ord);
        const dict: Record<string, DriverLiveLocation> = {};
        lives.forEach((l) => {
          dict[l.driver_id] = l;
        });
        setLiveMap(dict);
      })
      .catch(() => {});

    const unsub = subscribeToLiveLocations(companyId, (updated) => {
      setLiveMap((prev) => ({
        ...prev,
        [updated.driver_id]: updated,
      }));
    });

    const staleTimer = setInterval(() => setTick((t) => t + 1), 10_000);

    // Polling fallback every 5s so live map remains responsive even if Realtime publication is off
    const livePollTimer = setInterval(() => {
      fetchLiveLocations(companyId)
        .then((lives) => {
          setLiveMap((prev) => {
            const next = { ...prev };
            lives.forEach((l) => {
              next[l.driver_id] = l;
            });
            return next;
          });
        })
        .catch(() => {});
    }, 5_000);

    return () => {
      unsub();
      clearInterval(staleTimer);
      clearInterval(livePollTimer);
    };
  }, [companyId]);

  // Initialize Map (Google Maps OR Leaflet/OSM)
  useEffect(() => {
    let mounted = true;
    const cancelAllAnims = () => {
      cancelAnimRef.current.forEach((cancel) => cancel());
      cancelAnimRef.current.clear();
    };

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
        cancelAllAnims();
      };
    }

    if (mapContainerRef.current && !lMapRef.current) {
      lMapRef.current = initializeLeafletMap(mapContainerRef.current);
      setMapReady(true);
    }

    return () => {
      mounted = false;
      cancelAllAnims();
      if (lMapRef.current) {
        lMapRef.current.remove();
        lMapRef.current = null;
      }
      lMarkersRef.current.clear();
    };
  }, [useGoogle]);

  const enrichedLocations = useMemo(() => {
    return Object.values(liveMap).map((loc) => {
      const driver =
        loc.driver ?? drivers.find((d) => d.id === loc.driver_id);
      const vehicle =
        loc.vehicle ?? vehicles.find((v) => v.id === loc.vehicle_id);
      const order =
        loc.delivery_order ??
        orders.find((o) => o.id === loc.delivery_order_id);
      const effectiveStatus = computeEffectiveStatus(loc);
      return {
        ...loc,
        driver,
        vehicle,
        delivery_order: order,
        effectiveStatus,
      };
    });
  }, [liveMap, drivers, vehicles, orders]);

  // Sync & animate vehicle markers whenever liveMap updates
  useEffect(() => {
    if (!mapReady) return;

    enrichedLocations.forEach((loc) => {
      const driverName =
        loc.driver?.profile?.full_name ?? loc.driver?.driver_code ?? 'Driver';
      const plateNumber = loc.vehicle?.plate_number ?? 'ARMADA';
      const vehicleType = loc.vehicle?.vehicle_type ?? 'van';

      const prev = prevPosRef.current.get(loc.driver_id);
      const nextPos = { lat: loc.latitude, lng: loc.longitude };
      const computedHeading =
        prev && (prev.lat !== nextPos.lat || prev.lng !== nextPos.lng)
          ? loc.heading || calculateBearing(prev, nextPos)
          : loc.heading;

      if (useGoogle && gMapRef.current) {
        const map = gMapRef.current;
        const existing = gMarkersRef.current.get(loc.driver_id);

        if (!existing) {
          const marker = createVehicleMarker({
            map,
            position: nextPos,
            vehicleType,
            heading: computedHeading,
            gpsStatus: loc.effectiveStatus,
            driverName,
            plateNumber,
            speedKmh: loc.speed,
            onClick: () => {
              setSelectedDriverId(loc.driver_id);
              focusVehicle(map, nextPos, 16);
            },
          });
          gMarkersRef.current.set(loc.driver_id, marker);
          prevPosRef.current.set(loc.driver_id, {
            ...nextPos,
            heading: computedHeading,
          });
        } else if (
          prev &&
          (prev.lat !== nextPos.lat || prev.lng !== nextPos.lng)
        ) {
          cancelAnimRef.current.get(loc.driver_id)?.();
          const cancel = animateVehicleMovement(
            existing,
            prev,
            { ...nextPos, heading: computedHeading },
            vehicleType,
            loc.effectiveStatus,
            driverName,
            plateNumber,
            loc.speed,
            1000,
            (framePos) => {
              if (followSelected && selectedDriverId === loc.driver_id) {
                map.panTo(framePos);
              }
            }
          );
          cancelAnimRef.current.set(loc.driver_id, cancel);
          prevPosRef.current.set(loc.driver_id, {
            ...nextPos,
            heading: computedHeading,
          });
        } else {
          updateVehiclePosition(
            existing,
            nextPos,
            vehicleType,
            computedHeading,
            loc.effectiveStatus,
            driverName,
            plateNumber,
            loc.speed
          );
          prevPosRef.current.set(loc.driver_id, {
            ...nextPos,
            heading: computedHeading,
          });
        }
      } else if (!useGoogle && lMapRef.current) {
        const map = lMapRef.current;
        const existing = lMarkersRef.current.get(loc.driver_id);

        if (!existing) {
          const marker = createLeafletVehicleMarker({
            map,
            position: nextPos,
            vehicleType,
            heading: computedHeading,
            gpsStatus: loc.effectiveStatus,
            driverName,
            plateNumber,
            speedKmh: loc.speed,
            onClick: () => {
              setSelectedDriverId(loc.driver_id);
              focusLeafletVehicle(map, nextPos, 16);
            },
          });
          lMarkersRef.current.set(loc.driver_id, marker);
          prevPosRef.current.set(loc.driver_id, {
            ...nextPos,
            heading: computedHeading,
          });
        } else if (
          prev &&
          (prev.lat !== nextPos.lat || prev.lng !== nextPos.lng)
        ) {
          cancelAnimRef.current.get(loc.driver_id)?.();
          const cancel = animateLeafletVehicleMovement(
            existing,
            prev,
            { ...nextPos, heading: computedHeading },
            vehicleType,
            loc.effectiveStatus,
            driverName,
            plateNumber,
            loc.speed,
            1000,
            (framePos) => {
              if (followSelected && selectedDriverId === loc.driver_id) {
                map.panTo([framePos.lat, framePos.lng]);
              }
            }
          );
          cancelAnimRef.current.set(loc.driver_id, cancel);
          prevPosRef.current.set(loc.driver_id, {
            ...nextPos,
            heading: computedHeading,
          });
        } else {
          updateLeafletVehiclePosition(
            existing,
            nextPos,
            vehicleType,
            computedHeading,
            loc.effectiveStatus,
            driverName,
            plateNumber,
            loc.speed
          );
          prevPosRef.current.set(loc.driver_id, {
            ...nextPos,
            heading: computedHeading,
          });
        }
      }
    });
  }, [enrichedLocations, mapReady, useGoogle, followSelected, selectedDriverId]);

  const selectedDriver = useMemo(
    () =>
      enrichedLocations.find((l) => l.driver_id === selectedDriverId) ?? null,
    [enrichedLocations, selectedDriverId]
  );

  const clearRouteOverlays = useCallback(() => {
    gPlannedRef.current?.setMap(null);
    gPlannedRef.current = null;
    gActualRef.current?.setMap(null);
    gActualRef.current = null;
    gEndpointsRef.current.forEach((m) => m.setMap(null));
    gEndpointsRef.current = [];

    lPlannedRef.current?.remove();
    lPlannedRef.current = null;
    lActualRef.current?.remove();
    lActualRef.current = null;
    lEndpointsRef.current.forEach((m) => m.remove());
    lEndpointsRef.current = [];
  }, []);

  useEffect(() => {
    clearRouteOverlays();
    setRouteStats(null);

    if (!selectedDriver || !mapReady) return;

    if (useGoogle) {
      reverseGeocodeLocation(
        selectedDriver.latitude,
        selectedDriver.longitude
      ).then(setResolvedAddress);
    } else {
      reverseGeocodeOsm(
        selectedDriver.latitude,
        selectedDriver.longitude
      ).then(setResolvedAddress);
    }

    if (!showRoutes || !selectedDriver.delivery_order) return;
    const order = selectedDriver.delivery_order;

    if (useGoogle && gMapRef.current) {
      const map = gMapRef.current;
      gEndpointsRef.current = [
        new google.maps.Marker({
          map,
          position: { lat: order.pickup_lat, lng: order.pickup_lng },
          label: { text: 'A', color: '#fff', fontWeight: '700' },
          title: `Pengambilan: ${order.pickup_address}`,
        }),
        new google.maps.Marker({
          map,
          position: { lat: order.destination_lat, lng: order.destination_lng },
          label: { text: 'B', color: '#fff', fontWeight: '700' },
          title: `Tujuan: ${order.destination_address}`,
        }),
      ];

      calculateRoute(
        { lat: selectedDriver.latitude, lng: selectedDriver.longitude },
        { lat: order.destination_lat, lng: order.destination_lng }
      )
        .then((info) => {
          if (!gMapRef.current) return;
          gPlannedRef.current = drawPlannedRoute(
            gMapRef.current,
            info.polylinePath
          );
          setRouteStats({
            distanceKm: Math.round((info.distanceMeters / 1000) * 10) / 10,
            etaMinutes: Math.max(1, Math.round(info.durationSeconds / 60)),
          });
        })
        .catch(() => {});

      fetchOrderActualRoute(order.id).then((actualPath) => {
        if (!gMapRef.current || actualPath.length < 2) return;
        gActualRef.current = drawActualRoute(gMapRef.current, actualPath);
      });
    } else if (!useGoogle && lMapRef.current) {
      const map = lMapRef.current;
      const makePin = (txt: string, bg: string) =>
        L.divIcon({
          className: '',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${txt}</div>`,
        });

      lEndpointsRef.current = [
        L.marker([order.pickup_lat, order.pickup_lng], {
          icon: makePin('A', '#2563eb'),
        }).addTo(map),
        L.marker([order.destination_lat, order.destination_lng], {
          icon: makePin('B', '#10b981'),
        }).addTo(map),
      ];

      calculateOsmRoute(
        { lat: selectedDriver.latitude, lng: selectedDriver.longitude },
        { lat: order.destination_lat, lng: order.destination_lng }
      )
        .then((info) => {
          if (!lMapRef.current) return;
          lPlannedRef.current = drawLeafletPlannedRoute(
            lMapRef.current,
            info.polylinePath
          );
          setRouteStats({
            distanceKm: Math.round((info.distanceMeters / 1000) * 10) / 10,
            etaMinutes: Math.max(1, Math.round(info.durationSeconds / 60)),
          });
        })
        .catch(() => {});

      fetchOrderActualRoute(order.id).then((actualPath) => {
        if (!lMapRef.current || actualPath.length < 2) return;
        lActualRef.current = drawLeafletActualRoute(
          lMapRef.current,
          actualPath
        );
      });
    }
  }, [selectedDriver, showRoutes, mapReady, useGoogle, clearRouteOverlays]);

  const filteredList = enrichedLocations.filter((l) => {
    const name = (
      l.driver?.profile?.full_name ??
      l.driver?.driver_code ??
      ''
    ).toLowerCase();
    const plate = (l.vehicle?.plate_number ?? '').toLowerCase();
    const matchesSearch =
      name.includes(search.toLowerCase()) ||
      plate.includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (statusFilter === 'moving')
      return l.is_moving && l.effectiveStatus !== 'stale';
    if (statusFilter === 'stopped')
      return !l.is_moving && l.effectiveStatus !== 'stale';
    if (statusFilter === 'stale') return l.effectiveStatus === 'stale';
    return true;
  });

  const handleFitAll = () => {
    setFollowSelected(false);
    const positions = enrichedLocations.map((l) => ({
      lat: l.latitude,
      lng: l.longitude,
    }));
    if (useGoogle && gMapRef.current) {
      fitAllVehicles(gMapRef.current, positions);
    } else if (!useGoogle && lMapRef.current) {
      fitLeafletAllVehicles(lMapRef.current, positions);
    }
  };

  const handleFocus = (lat: number, lng: number) => {
    if (useGoogle && gMapRef.current) {
      focusVehicle(gMapRef.current, { lat, lng }, 16);
    } else if (!useGoogle && lMapRef.current) {
      focusLeafletVehicle(lMapRef.current, { lat, lng }, 16);
    }
  };

  return (
    <div className="relative flex h-[calc(100dvh-6.25rem-var(--safe-top)-var(--safe-bottom))] min-h-[380px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-xs">
      {/* Main Interactive Map Canvas */}
      <div className="relative flex-1 h-full min-w-0">
        <div ref={mapContainerRef} className="h-full w-full z-0" />

        {/* Top-Left Map Controls */}
        <div className="absolute top-2.5 left-2.5 right-28 sm:right-auto sm:top-3 sm:left-3 z-[400] flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleFitAll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-bold text-slate-800 shadow-md backdrop-blur hover:bg-white"
          >
            <Maximize2 className="h-3.5 w-3.5 text-blue-600" />
            Semua ({enrichedLocations.length})
          </button>

          <button
            type="button"
            onClick={() => setShowRoutes((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-bold shadow-md backdrop-blur ${
              showRoutes
                ? 'bg-blue-600 text-white'
                : 'bg-white/95 text-slate-700'
            }`}
          >
            {showRoutes ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            Rute {showRoutes ? 'Aktif' : 'Tersembunyi'}
          </button>

          <span className="hidden sm:inline-block rounded-xl bg-slate-900/85 px-3 py-2 text-[11px] font-semibold text-white shadow-md backdrop-blur">
            {useGoogle ? 'Google Maps' : 'OpenStreetMap (Gratis)'}
          </span>
        </div>

        {/* Toggle Side Panel Button */}
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-[460] inline-flex items-center gap-1 rounded-xl bg-slate-900/90 px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-bold text-white shadow-md"
        >
          {panelOpen ? (
            <>
              Tutup Panel <ChevronRight className="h-4 w-4" />
            </>
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" /> Daftar Driver
            </>
          )}
        </button>

        {/* Selected Driver Detail Floating Card */}
        {selectedDriver && (
          <div className="absolute bottom-3 left-3 right-3 z-[400] max-w-md rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    {selectedDriver.driver?.profile?.full_name ??
                      selectedDriver.driver?.driver_code ??
                      'Driver'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      selectedDriver.effectiveStatus === 'stale'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {selectedDriver.effectiveStatus === 'stale'
                      ? 'STALE LOCATION'
                      : selectedDriver.is_moving
                      ? 'Bergerak'
                      : 'Berhenti'}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-3 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <Truck className="h-3 w-3" />
                    {selectedDriver.vehicle?.name ?? 'Kendaraan'} (
                    {selectedDriver.vehicle?.plate_number ?? '-'})
                  </span>
                  {selectedDriver.driver?.profile?.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="h-3 w-3" />
                      {selectedDriver.driver.profile.phone}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFollowSelected((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                  followSelected
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                {followSelected ? 'Mengikuti' : 'Ikuti'}
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px]">
              <div>
                <div className="text-slate-400">Kecepatan</div>
                <div className="font-extrabold text-blue-600">
                  {Math.round(selectedDriver.speed)} km/j
                </div>
              </div>
              <div>
                <div className="text-slate-400">Jarak Sisa</div>
                <div className="font-extrabold text-slate-900">
                  {routeStats ? `${routeStats.distanceKm} km` : '-'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Estimasi Tiba</div>
                <div className="font-extrabold text-emerald-600">
                  {routeStats ? `${routeStats.etaMinutes} mnt` : '-'}
                </div>
              </div>
            </div>

            <div className="mt-2.5 space-y-1 text-[11px] text-slate-600">
              <div className="flex items-start gap-1.5">
                <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                <span className="line-clamp-1">{resolvedAddress}</span>
              </div>
              {selectedDriver.delivery_order && (
                <div className="flex items-start gap-1.5">
                  <Route className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="line-clamp-1">
                    Tujuan: {selectedDriver.delivery_order.destination_address}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                <Clock className="h-3 w-3" />
                Pembaruan GPS:{' '}
                {new Date(selectedDriver.recorded_at).toLocaleTimeString('id-ID')}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Driver Side Panel */}
      {panelOpen && (
        <aside className="absolute inset-y-0 right-0 z-[450] flex w-72 max-w-[85vw] shrink-0 flex-col border-l border-slate-200 bg-white shadow-2xl lg:static lg:w-80 lg:shadow-none">
          <div className="border-b border-slate-100 p-3.5 space-y-2.5">
            <div className="text-xs font-extrabold text-slate-900">
              Driver Terpantau ({filteredList.length})
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari driver atau nopol..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex gap-1">
              {(['all', 'moving', 'stopped', 'stale'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`flex-1 rounded-md py-1 text-[10px] font-bold capitalize ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {st === 'all' ? 'Semua' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {filteredList.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Belum ada sinyal GPS aktif dari driver.
              </div>
            ) : (
              filteredList.map((item) => {
                const isSelected = item.driver_id === selectedDriverId;
                return (
                  <button
                    key={item.driver_id}
                    type="button"
                    onClick={() => {
                      setSelectedDriverId(item.driver_id);
                      handleFocus(item.latitude, item.longitude);
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50/60'
                        : 'border-slate-100 bg-slate-50/70 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        {item.driver?.profile?.full_name ??
                          item.driver?.driver_code ??
                          'Driver'}
                      </span>
                      <span className="text-[11px] font-extrabold text-blue-600">
                        {Math.round(item.speed)} km/j
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10.5px] text-slate-500">
                      <span>{item.vehicle?.plate_number ?? 'Armada'}</span>
                      <span
                        className={`font-bold ${
                          item.effectiveStatus === 'stale'
                            ? 'text-amber-600'
                            : item.is_moving
                            ? 'text-emerald-600'
                            : 'text-slate-500'
                        }`}
                      >
                        {item.effectiveStatus === 'stale'
                          ? 'STALE LOCATION'
                          : item.is_moving
                          ? 'Bergerak'
                          : 'Berhenti'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
