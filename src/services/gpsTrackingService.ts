import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { nativeBackgroundAdapter } from '@/services/nativeLocationAdapter';
import type { DriverLiveLocation, GpsLocation, GpsStatus } from '@/types/database';

const OFFLINE_QUEUE_KEY = 'ldts_offline_gps_queue';
const PREVIEW_LIVE_KEY = 'ldts_preview_live_locations';
const PREVIEW_HISTORY_KEY = 'ldts_preview_gps_history';
const LIVE_CHANNEL_NAME = 'ldts_live_gps';

export interface GpsTrackingConfig {
  movingIntervalMs: number;
  stoppedIntervalMs: number;
  maxAcceptableAccuracyMeters: number;
}

export const DEFAULT_GPS_CONFIG: GpsTrackingConfig = {
  movingIntervalMs: 5000,
  stoppedIntervalMs: 15000,
  maxAcceptableAccuracyMeters: 150,
};

export interface GpsEngineState {
  isTracking: boolean;
  gpsStatus: GpsStatus;
  error: string | null;
  lastSample: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    speedKmh: number;
    heading: number;
    recordedAt: string;
  } | null;
  queuedCount: number;
  isOnline: boolean;
}

interface QueuedGpsPayload {
  company_id: string;
  driver_id: string;
  delivery_order_id: string | null;
  vehicle_id: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number;
  heading: number;
  gps_status: GpsStatus;
  is_moving: boolean;
  recorded_at: string;
}

export function isValidCoordinate(
  lat: number,
  lng: number,
  timestamp: number
): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
  return true;
}

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function readQueue(): QueuedGpsPayload[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedGpsPayload[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedGpsPayload[]): void {
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(-500)));
}

async function sendPayloadToBackend(payload: QueuedGpsPayload): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    // Preview mode: persist to localStorage & notify Owner Live Tracking tabs via BroadcastChannel
    const currentRaw = localStorage.getItem(PREVIEW_LIVE_KEY);
    const currentMap: Record<string, DriverLiveLocation> = currentRaw
      ? JSON.parse(currentRaw)
      : {};

    const liveRecord: DriverLiveLocation = {
      driver_id: payload.driver_id,
      company_id: payload.company_id,
      delivery_order_id: payload.delivery_order_id,
      vehicle_id: payload.vehicle_id,
      latitude: payload.latitude,
      longitude: payload.longitude,
      accuracy: payload.accuracy,
      speed: payload.speed,
      heading: payload.heading,
      gps_status: payload.gps_status,
      is_moving: payload.is_moving,
      recorded_at: payload.recorded_at,
      updated_at: new Date().toISOString(),
    };

    currentMap[payload.driver_id] = liveRecord;
    localStorage.setItem(PREVIEW_LIVE_KEY, JSON.stringify(currentMap));

    if (payload.delivery_order_id) {
      const histRaw = localStorage.getItem(PREVIEW_HISTORY_KEY);
      const histList: GpsLocation[] = histRaw ? JSON.parse(histRaw) : [];
      histList.push({
        id: `gps-${Date.now()}`,
        company_id: payload.company_id,
        driver_id: payload.driver_id,
        delivery_order_id: payload.delivery_order_id,
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracy: payload.accuracy,
        speed: payload.speed,
        heading: payload.heading,
        recorded_at: payload.recorded_at,
      });
      localStorage.setItem(PREVIEW_HISTORY_KEY, JSON.stringify(histList.slice(-2000)));
    }

    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(LIVE_CHANNEL_NAME);
      ch.postMessage(liveRecord);
      ch.close();
    }
    return;
  }

  // Production: upsert live position first so Owner map always updates immediately,
  // then record historical telemetry point
  const { error: liveErr } = await supabase
    .from('driver_live_locations')
    .upsert(
      {
        driver_id: payload.driver_id,
        company_id: payload.company_id,
        delivery_order_id: payload.delivery_order_id,
        vehicle_id: payload.vehicle_id,
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracy: payload.accuracy,
        speed: payload.speed,
        heading: payload.heading,
        gps_status: payload.gps_status,
        is_moving: payload.is_moving,
        recorded_at: payload.recorded_at,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'driver_id' }
    );
  if (liveErr) throw new Error(liveErr.message);

  const { error: histErr } = await supabase.from('gps_locations').insert({
    company_id: payload.company_id,
    driver_id: payload.driver_id,
    delivery_order_id: payload.delivery_order_id,
    latitude: payload.latitude,
    longitude: payload.longitude,
    accuracy: payload.accuracy,
    speed: payload.speed,
    heading: payload.heading,
    recorded_at: payload.recorded_at,
  });
  if (histErr) throw new Error(histErr.message);
}

export async function flushOfflineGpsQueue(): Promise<number> {
  const queue = readQueue();
  if (queue.length === 0 || !navigator.onLine) return queue.length;

  const remaining: QueuedGpsPayload[] = [];
  for (let i = 0; i < queue.length; i++) {
    try {
      await sendPayloadToBackend(queue[i]);
    } catch {
      remaining.push(...queue.slice(i));
      break;
    }
  }
  writeQueue(remaining);
  return remaining.length;
}

export function startGpsWatcher(params: {
  companyId: string;
  driverId: string;
  deliveryOrderId: string | null;
  vehicleId: string | null;
  config?: GpsTrackingConfig;
  onStateChange: (state: GpsEngineState) => void;
}): () => void {
  const cfg = params.config ?? DEFAULT_GPS_CONFIG;

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    params.onStateChange({
      isTracking: false,
      gpsStatus: 'offline',
      error: 'Perangkat/browser ini tidak mendukung Geolocation API.',
      lastSample: null,
      queuedCount: readQueue().length,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    });
    return () => {};
  }

  let lastSentAt = 0;
  let lastCoords: { lat: number; lng: number } | null = null;
  let latestState: GpsEngineState = {
    isTracking: true,
    gpsStatus: 'active',
    error: null,
    lastSample: null,
    queuedCount: readQueue().length,
    isOnline: navigator.onLine,
  };
  params.onStateChange(latestState);

  const handleOnline = async () => {
    const remaining = await flushOfflineGpsQueue();
    latestState = {
      ...latestState,
      isOnline: true,
      queuedCount: remaining,
    };
    params.onStateChange(latestState);
  };

  const handleOffline = () => {
    latestState = { ...latestState, isOnline: false };
    params.onStateChange(latestState);
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  const handleSample = async (
    latitude: number,
    longitude: number,
    accuracy: number | null,
    speed: number | null,
    heading: number | null,
    ts: number
  ) => {
    if (!isValidCoordinate(latitude, longitude, ts)) {
      return;
    }

    const movedMeters = lastCoords
      ? haversineMeters(lastCoords.lat, lastCoords.lng, latitude, longitude)
      : 999;

    const speedKmh =
      speed != null && Number.isFinite(speed) && speed >= 0 ? speed * 3.6 : 0;
    const isMoving = speedKmh > 1.5 || movedMeters > 4;
    const requiredInterval = isMoving
      ? cfg.movingIntervalMs
      : cfg.stoppedIntervalMs;

    if (Date.now() - lastSentAt < requiredInterval && movedMeters < 4) {
      return;
    }

    const safeAccuracy =
      accuracy != null && Number.isFinite(accuracy) && accuracy >= 0
        ? accuracy
        : null;

    const gpsStatus: GpsStatus =
      safeAccuracy != null && safeAccuracy > cfg.maxAcceptableAccuracyMeters
        ? 'weak'
        : 'active';

    const recordedAt = new Date(ts).toISOString();
    const safeHeading =
      heading != null && Number.isFinite(heading)
        ? ((heading % 360) + 360) % 360
        : 0;

    const payload: QueuedGpsPayload = {
      company_id: params.companyId,
      driver_id: params.driverId,
      delivery_order_id: params.deliveryOrderId,
      vehicle_id: params.vehicleId,
      latitude,
      longitude,
      accuracy: safeAccuracy,
      speed: Math.max(0, Math.round(speedKmh * 10) / 10),
      heading: safeHeading,
      gps_status: gpsStatus,
      is_moving: isMoving,
      recorded_at: recordedAt,
    };

    lastSentAt = Date.now();
    lastCoords = { lat: latitude, lng: longitude };

    if (!navigator.onLine) {
      const q = [...readQueue(), payload];
      writeQueue(q);
      latestState = {
        isTracking: true,
        gpsStatus,
        error: 'Koneksi terputus — koordinat disimpan ke antrian offline.',
        lastSample: {
          latitude,
          longitude,
          accuracy: accuracy ?? null,
          speedKmh: payload.speed,
          heading: safeHeading,
          recordedAt,
        },
        queuedCount: q.length,
        isOnline: false,
      };
      params.onStateChange(latestState);
      return;
    }

    try {
      await sendPayloadToBackend(payload);
      const remaining = await flushOfflineGpsQueue();
      latestState = {
        isTracking: true,
        gpsStatus,
        error:
          gpsStatus === 'weak'
            ? `Akurasi GPS rendah (${Math.round(accuracy ?? 0)} m)`
            : null,
        lastSample: {
          latitude,
          longitude,
          accuracy: accuracy ?? null,
          speedKmh: payload.speed,
          heading: safeHeading,
          recordedAt,
        },
        queuedCount: remaining,
        isOnline: true,
      };
      params.onStateChange(latestState);
    } catch (err) {
      const q = [...readQueue(), payload];
      writeQueue(q);
      latestState = {
        ...latestState,
        queuedCount: q.length,
        error:
          err instanceof Error
            ? err.message
            : 'Gagal mengirim GPS, disimpan ke antrian.',
      };
      params.onStateChange(latestState);
    }
  };

  if (nativeBackgroundAdapter.isNativeSupported()) {
    let nativeWatcherId: string | null = null;
    let stopped = false;

    nativeBackgroundAdapter
      .startForegroundService(
        (sample) => {
          if (!stopped) {
            void handleSample(
              sample.latitude,
              sample.longitude,
              sample.accuracy,
              sample.speed,
              sample.heading,
              sample.timestamp
            );
          }
        },
        (msg) => {
          latestState = {
            ...latestState,
            gpsStatus: 'offline',
            error: msg,
          };
          params.onStateChange(latestState);
        }
      )
      .then((id) => {
        if (stopped && id) {
          void nativeBackgroundAdapter.stopForegroundService(id);
        } else {
          nativeWatcherId = id;
        }
      });

    return () => {
      stopped = true;
      void nativeBackgroundAdapter.stopForegroundService(nativeWatcherId);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }

  const watchId = navigator.geolocation.watchPosition(
    async (pos) => {
      const { latitude, longitude, accuracy, speed, heading } = pos.coords;
      const ts = pos.timestamp || Date.now();
      await handleSample(latitude, longitude, accuracy, speed, heading, ts);
    },
    (geoErr) => {
      let msg = 'GPS tidak tersedia.';
      if (geoErr.code === geoErr.PERMISSION_DENIED) {
        msg = 'Izin akses lokasi (GPS) ditolak. Aktifkan izin lokasi di browser/HP.';
      } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
        msg = 'Sinyal GPS tidak aktif atau tidak ditemukan.';
      } else if (geoErr.code === geoErr.TIMEOUT) {
        msg = 'Waktu tunggu sinyal GPS habis (timeout).';
      }
      latestState = {
        ...latestState,
        gpsStatus: 'offline',
        error: msg,
      };
      params.onStateChange(latestState);
    },
    {
      enableHighAccuracy: true,
      maximumAge: 2000,
      timeout: 15000,
    }
  );

  // Fallback active polling on web/PWA so movement updates reliably every 5s
  const pollTimer = window.setInterval(() => {
    if (Date.now() - lastSentAt < cfg.movingIntervalMs) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy, speed, heading } = pos.coords;
        const ts = pos.timestamp || Date.now();
        void handleSample(latitude, longitude, accuracy, speed, heading, ts);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
  }, cfg.movingIntervalMs);

  return () => {
    navigator.geolocation.clearWatch(watchId);
    window.clearInterval(pollTimer);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

/* ============================================================================
 * OWNER LIVE TRACKING QUERIES & REALTIME SUBSCRIPTION
 * ========================================================================== */

export async function fetchLiveLocations(
  companyId: string
): Promise<DriverLiveLocation[]> {
  if (!isSupabaseConfigured || !supabase) {
    try {
      const raw = localStorage.getItem(PREVIEW_LIVE_KEY);
      if (!raw) return [];
      const map = JSON.parse(raw) as Record<string, DriverLiveLocation>;
      return Object.values(map);
    } catch {
      return [];
    }
  }

  const { data, error } = await supabase
    .from('driver_live_locations')
    .select(
      `
      *,
      driver:drivers(*, profile:profiles(*)),
      vehicle:vehicles(*),
      delivery_order:delivery_orders(*)
    `
    )
    .eq('company_id', companyId);

  if (error) throw new Error(error.message);
  return (data ?? []) as DriverLiveLocation[];
}

export function subscribeToLiveLocations(
  companyId: string,
  onLocationUpdate: (loc: DriverLiveLocation) => void
): () => void {
  if (!isSupabaseConfigured || !supabase) {
    if (typeof BroadcastChannel === 'undefined') return () => {};
    const ch = new BroadcastChannel(LIVE_CHANNEL_NAME);
    ch.onmessage = (ev) => {
      if (ev.data) {
        onLocationUpdate(ev.data as DriverLiveLocation);
      }
    };
    return () => ch.close();
  }

  const client = supabase;
  const channel = client
    .channel(`live-locations-${companyId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'driver_live_locations',
        filter: `company_id=eq.${companyId}`,
      },
      (payload) => {
        if (payload.new) {
          onLocationUpdate(payload.new as DriverLiveLocation);
        }
      }
    )
    .subscribe();

  return () => {
    client.removeChannel(channel);
  };
}

export async function fetchOrderActualRoute(
  deliveryOrderId: string
): Promise<Array<{ lat: number; lng: number }>> {
  if (!isSupabaseConfigured || !supabase) {
    try {
      const raw = localStorage.getItem(PREVIEW_HISTORY_KEY);
      const all: GpsLocation[] = raw ? JSON.parse(raw) : [];
      return all
        .filter((g) => g.delivery_order_id === deliveryOrderId)
        .map((g) => ({ lat: g.latitude, lng: g.longitude }));
    } catch {
      return [];
    }
  }

  const { data, error } = await supabase
    .from('gps_locations')
    .select('latitude, longitude')
    .eq('delivery_order_id', deliveryOrderId)
    .order('recorded_at', { ascending: true });

  if (error) return [];
  return (data ?? []).map((p) => ({ lat: p.latitude, lng: p.longitude }));
}
