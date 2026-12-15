import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { GpsLocation } from '@/types/database';

const PREVIEW_HISTORY_KEY = 'ldts_preview_gps_history';

export interface StopPoint {
  latitude: number;
  longitude: number;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
}

export interface TripAnalytics {
  totalDistanceKm: number;
  durationMinutes: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  stops: StopPoint[];
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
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

export function analyzeTripLocations(points: GpsLocation[]): TripAnalytics {
  if (points.length === 0) {
    return {
      totalDistanceKm: 0,
      durationMinutes: 0,
      avgSpeedKmh: 0,
      maxSpeedKmh: 0,
      stops: [],
    };
  }

  let totalDistanceKm = 0;
  let maxSpeedKmh = 0;
  let speedSum = 0;
  let speedCount = 0;

  const stops: StopPoint[] = [];
  let stopStartIdx: number | null = null;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const spd = p.speed ?? 0;
    if (spd > maxSpeedKmh) maxSpeedKmh = spd;
    speedSum += spd;
    speedCount++;

    if (i > 0) {
      const prev = points[i - 1];
      const segKm = haversineKm(
        prev.latitude,
        prev.longitude,
        p.latitude,
        p.longitude
      );
      totalDistanceKm += segKm;

      // Stop detection: speed < 2 km/h and distance < 25m
      const isStopped = spd < 2 && segKm * 1000 < 25;
      if (isStopped) {
        if (stopStartIdx === null) stopStartIdx = i - 1;
      } else if (stopStartIdx !== null) {
        const startPt = points[stopStartIdx];
        const endPt = points[i - 1];
        const durMin =
          (new Date(endPt.recorded_at).getTime() -
            new Date(startPt.recorded_at).getTime()) /
          60000;
        if (durMin >= 2) {
          stops.push({
            latitude: startPt.latitude,
            longitude: startPt.longitude,
            startedAt: startPt.recorded_at,
            endedAt: endPt.recorded_at,
            durationMinutes: Math.round(durMin),
          });
        }
        stopStartIdx = null;
      }
    }
  }

  if (stopStartIdx !== null) {
    const startPt = points[stopStartIdx];
    const endPt = points[points.length - 1];
    const durMin =
      (new Date(endPt.recorded_at).getTime() -
        new Date(startPt.recorded_at).getTime()) /
      60000;
    if (durMin >= 2) {
      stops.push({
        latitude: startPt.latitude,
        longitude: startPt.longitude,
        startedAt: startPt.recorded_at,
        endedAt: endPt.recorded_at,
        durationMinutes: Math.round(durMin),
      });
    }
  }

  const firstMs = new Date(points[0].recorded_at).getTime();
  const lastMs = new Date(points[points.length - 1].recorded_at).getTime();
  const durationMinutes = Math.max(0, Math.round((lastMs - firstMs) / 60000));

  return {
    totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
    durationMinutes,
    avgSpeedKmh:
      speedCount > 0 ? Math.round((speedSum / speedCount) * 10) / 10 : 0,
    maxSpeedKmh: Math.round(maxSpeedKmh * 10) / 10,
    stops,
  };
}

export interface GpsHistoryQuery {
  companyId: string;
  driverId?: string;
  deliveryOrderId?: string;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
  page?: number;
  pageSize?: number;
}

export async function fetchGpsHistory(
  query: GpsHistoryQuery
): Promise<{ points: GpsLocation[]; total: number }> {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 200;

  if (!isSupabaseConfigured || !supabase) {
    try {
      const raw = localStorage.getItem(PREVIEW_HISTORY_KEY);
      let all: GpsLocation[] = raw ? JSON.parse(raw) : [];
      if (query.driverId) {
        all = all.filter((p) => p.driver_id === query.driverId);
      }
      if (query.deliveryOrderId) {
        all = all.filter((p) => p.delivery_order_id === query.deliveryOrderId);
      }
      if (query.dateFrom) {
        all = all.filter((p) => p.recorded_at.slice(0, 10) >= query.dateFrom!);
      }
      if (query.dateTo) {
        all = all.filter((p) => p.recorded_at.slice(0, 10) <= query.dateTo!);
      }
      all.sort(
        (a, b) =>
          new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
      );
      const start = (page - 1) * pageSize;
      return {
        points: all.slice(start, start + pageSize),
        total: all.length,
      };
    } catch {
      return { points: [], total: 0 };
    }
  }

  let builder = supabase
    .from('gps_locations')
    .select('*', { count: 'exact' })
    .eq('company_id', query.companyId)
    .order('recorded_at', { ascending: true });

  if (query.driverId) {
    builder = builder.eq('driver_id', query.driverId);
  }
  if (query.deliveryOrderId) {
    builder = builder.eq('delivery_order_id', query.deliveryOrderId);
  }
  if (query.dateFrom) {
    builder = builder.gte('recorded_at', `${query.dateFrom}T00:00:00.000Z`);
  }
  if (query.dateTo) {
    builder = builder.lte('recorded_at', `${query.dateTo}T23:59:59.999Z`);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, count, error } = await builder.range(from, to);

  if (error) throw new Error(error.message);

  return {
    points: (data ?? []) as GpsLocation[],
    total: count ?? 0,
  };
}
