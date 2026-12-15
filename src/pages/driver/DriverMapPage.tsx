import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { AlertTriangle, Navigation, Radio, WifiOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  calculateRoute,
  drawActualRoute,
  drawPlannedRoute,
  initializeMap,
  isGoogleMapsConfigured,
  loadGoogleMaps,
} from '@/lib/googleMaps';
import {
  calculateOsmRoute,
  drawLeafletActualRoute,
  drawLeafletPlannedRoute,
  initializeLeafletMap,
} from '@/lib/leafletMaps';
import { listDriverAssignedOrders } from '@/services/deliveryService';
import {
  DEFAULT_GPS_CONFIG,
  startGpsWatcher,
  type GpsEngineState,
} from '@/services/gpsTrackingService';
import type { DeliveryOrder } from '@/types/database';

export const DriverMapPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';
  const profileId = profile?.id ?? '';
  const useGoogle = isGoogleMapsConfigured;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const gMapRef = useRef<google.maps.Map | null>(null);
  const gMarkerRef = useRef<google.maps.Marker | null>(null);
  const gActualRef = useRef<google.maps.Polyline | null>(null);

  const lMapRef = useRef<L.Map | null>(null);
  const lMarkerRef = useRef<L.CircleMarker | null>(null);
  const lActualRef = useRef<L.Polyline | null>(null);

  const actualPathRef = useRef<Array<{ lat: number; lng: number }>>([]);
  const stopWatcherRef = useRef<(() => void) | null>(null);

  const [driverId, setDriverId] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<DeliveryOrder | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [gpsState, setGpsState] = useState<GpsEngineState>({
    isTracking: false,
    gpsStatus: 'offline',
    error: null,
    lastSample: null,
    queuedCount: 0,
    isOnline: navigator.onLine,
  });

  useEffect(() => {
    if (!companyId || !profileId) return;
    listDriverAssignedOrders(companyId, profileId)
      .then((res) => {
        setDriverId(res.driverId);
        const ongoing = res.orders.find((o) =>
          [
            'assigned',
            'heading_to_pickup',
            'picked_up',
            'in_transit',
            'arrived',
          ].includes(o.status)
        );
        setActiveOrder(ongoing ?? null);
      })
      .catch(() => {});
  }, [companyId, profileId]);

  useEffect(() => {
    let mounted = true;
    if (useGoogle) {
      loadGoogleMaps()
        .then(() => {
          if (!mounted || !mapContainerRef.current) return;
          gMapRef.current = initializeMap(mapContainerRef.current, { zoom: 15 });
          setMapReady(true);
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }

    if (mapContainerRef.current && !lMapRef.current) {
      lMapRef.current = initializeLeafletMap(
        mapContainerRef.current,
        { lat: -6.2088, lng: 106.8456 },
        14
      );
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

  // Draw planned route when activeOrder & map are ready
  useEffect(() => {
    if (!mapReady || !activeOrder) return;

    if (useGoogle && gMapRef.current) {
      const map = gMapRef.current;
      new google.maps.Marker({
        map,
        position: { lat: activeOrder.pickup_lat, lng: activeOrder.pickup_lng },
        label: 'A',
        title: 'Pengambilan',
      });
      new google.maps.Marker({
        map,
        position: {
          lat: activeOrder.destination_lat,
          lng: activeOrder.destination_lng,
        },
        label: 'B',
        title: 'Tujuan',
      });
      calculateRoute(
        { lat: activeOrder.pickup_lat, lng: activeOrder.pickup_lng },
        { lat: activeOrder.destination_lat, lng: activeOrder.destination_lng }
      )
        .then((info) => {
          if (gMapRef.current) {
            drawPlannedRoute(gMapRef.current, info.polylinePath);
          }
        })
        .catch(() => {});
    } else if (!useGoogle && lMapRef.current) {
      const map = lMapRef.current;
      const makePin = (txt: string, bg: string) =>
        L.divIcon({
          className: '',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${txt}</div>`,
        });

      L.marker([activeOrder.pickup_lat, activeOrder.pickup_lng], {
        icon: makePin('A', '#2563eb'),
      }).addTo(map);
      L.marker([activeOrder.destination_lat, activeOrder.destination_lng], {
        icon: makePin('B', '#10b981'),
      }).addTo(map);

      calculateOsmRoute(
        { lat: activeOrder.pickup_lat, lng: activeOrder.pickup_lng },
        { lat: activeOrder.destination_lat, lng: activeOrder.destination_lng }
      )
        .then((info) => {
          if (lMapRef.current) {
            drawLeafletPlannedRoute(lMapRef.current, info.polylinePath);
          }
        })
        .catch(() => {});
    }
  }, [activeOrder, mapReady, useGoogle]);

  // Update driver's own marker & actual route when GPS sample arrives
  useEffect(() => {
    if (!mapReady || !gpsState.lastSample) return;
    const pos = {
      lat: gpsState.lastSample.latitude,
      lng: gpsState.lastSample.longitude,
    };

    actualPathRef.current.push(pos);

    if (useGoogle && gMapRef.current) {
      const map = gMapRef.current;
      if (!gMarkerRef.current) {
        gMarkerRef.current = new google.maps.Marker({
          map,
          position: pos,
          title: 'Posisi Anda',
        });
      } else {
        gMarkerRef.current.setPosition(pos);
      }
      map.panTo(pos);
      gActualRef.current?.setMap(null);
      if (actualPathRef.current.length >= 2) {
        gActualRef.current = drawActualRoute(map, actualPathRef.current);
      }
    } else if (!useGoogle && lMapRef.current) {
      const map = lMapRef.current;
      if (!lMarkerRef.current) {
        lMarkerRef.current = L.circleMarker([pos.lat, pos.lng], {
          radius: 9,
          color: '#ffffff',
          weight: 3,
          fillColor: '#2563eb',
          fillOpacity: 1,
        }).addTo(map);
      } else {
        lMarkerRef.current.setLatLng([pos.lat, pos.lng]);
      }
      map.panTo([pos.lat, pos.lng]);
      lActualRef.current?.remove();
      if (actualPathRef.current.length >= 2) {
        lActualRef.current = drawLeafletActualRoute(
          map,
          actualPathRef.current
        );
      }
    }
  }, [gpsState.lastSample, mapReady, useGoogle]);

  useEffect(() => {
    return () => {
      stopWatcherRef.current?.();
    };
  }, []);

  const handleToggleTracking = () => {
    if (gpsState.isTracking) {
      stopWatcherRef.current?.();
      stopWatcherRef.current = null;
      setGpsState((prev) => ({
        ...prev,
        isTracking: false,
        gpsStatus: 'offline',
      }));
      return;
    }

    if (!driverId) return;
    stopWatcherRef.current = startGpsWatcher({
      companyId,
      driverId,
      deliveryOrderId: activeOrder?.id ?? null,
      vehicleId: activeOrder?.active_assignment?.vehicle_id ?? null,
      config: DEFAULT_GPS_CONFIG,
      onStateChange: setGpsState,
    });
  };

  return (
    <div className="flex h-full flex-col gap-3">
      {/* GPS Status Banner */}
      <div
        className={`rounded-2xl border p-3 text-xs ${
          gpsState.isTracking
            ? gpsState.gpsStatus === 'weak'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border-slate-200 bg-white text-slate-700'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold">
            <Radio
              className={`h-4 w-4 ${
                gpsState.isTracking
                  ? 'text-emerald-600 animate-pulse'
                  : 'text-slate-400'
              }`}
            />
            <span>
              {gpsState.isTracking
                ? gpsState.gpsStatus === 'weak'
                  ? 'GPS Aktif (Sinyal Lemah)'
                  : 'GPS Aktif — Mengirim Koordinat'
                : 'GPS Tracking Nonaktif'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggleTracking}
            disabled={!driverId}
            className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs disabled:opacity-50 ${
              gpsState.isTracking
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {gpsState.isTracking ? 'Hentikan GPS' : 'Aktifkan GPS'}
          </button>
        </div>

        {!gpsState.isOnline && (
          <div className="mt-2 flex items-center gap-1.5 font-semibold text-amber-800">
            <WifiOff className="h-3.5 w-3.5" />
            Offline — {gpsState.queuedCount} koordinat tersimpan di antrian
          </div>
        )}

        {gpsState.error && (
          <div className="mt-2 flex items-start gap-1.5 text-[11px] font-medium text-rose-700">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{gpsState.error}</span>
          </div>
        )}

        {gpsState.lastSample && (
          <div className="mt-2 grid grid-cols-3 gap-2 rounded-xl bg-white/80 p-2 text-[10.5px]">
            <div>
              <span className="text-slate-400">Kecepatan:</span>{' '}
              <strong>{gpsState.lastSample.speedKmh} km/j</strong>
            </div>
            <div>
              <span className="text-slate-400">Akurasi:</span>{' '}
              <strong>
                {gpsState.lastSample.accuracy
                  ? `${Math.round(gpsState.lastSample.accuracy)} m`
                  : '-'}
              </strong>
            </div>
            <div>
              <span className="text-slate-400">Update:</span>{' '}
              <strong>
                {new Date(gpsState.lastSample.recordedAt).toLocaleTimeString(
                  'id-ID'
                )}
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* Map Container */}
      <div className="relative flex-1 min-h-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
        <div ref={mapContainerRef} className="h-full w-full z-0" />
        <span className="absolute top-2 right-2 z-[400] rounded-lg bg-slate-900/80 px-2 py-1 text-[10px] font-semibold text-white">
          {useGoogle ? 'Google Maps' : 'OpenStreetMap'}
        </span>
      </div>

      {activeOrder && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            <Navigation className="h-3.5 w-3.5 text-blue-600" />
            {activeOrder.order_number} — {activeOrder.customer_name}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-slate-500">
            Tujuan: {activeOrder.destination_address}
          </div>
        </div>
      )}
    </div>
  );
};
