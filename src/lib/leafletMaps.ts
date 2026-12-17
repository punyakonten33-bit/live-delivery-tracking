import L from 'leaflet';
import { buildVehicleSvgDataUrl } from '@/lib/googleMaps';
import type { DeliveryRouteInfo, GpsStatus, VehicleType } from '@/types/database';

/* ============================================================================
 * LEAFLET + OPENSTREETMAP + OSRM + NOMINATIM (FREE FALLBACK MAP ENGINE)
 * Digunakan otomatis apabila VITE_GOOGLE_MAPS_API_KEY belum dikonfigurasi.
 * ========================================================================== */

export function initializeLeafletMap(
  container: HTMLElement,
  center: { lat: number; lng: number } = { lat: -6.2088, lng: 106.8456 },
  zoom = 12
): L.Map {
  const map = L.map(container, {
    center: [center.lat, center.lng],
    zoom,
    zoomControl: false,
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  // OpenStreetMap standard tiles (100% gratis, tanpa API key)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);

  return map;
}

function buildLeafletVehicleDivIcon(
  vehicleType: VehicleType,
  heading: number,
  gpsStatus: GpsStatus,
  driverName: string,
  plateNumber: string,
  speedKmh: number
): L.DivIcon {
  const svgUrl = buildVehicleSvgDataUrl(vehicleType, heading, gpsStatus);
  const staleTag = gpsStatus === 'stale' ? ' [STALE]' : '';
  const labelColor = gpsStatus === 'stale' ? '#c2410c' : '#0f172a';

  return L.divIcon({
    className: '',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);pointer-events:auto;">
        <div style="
          background:rgba(255,255,255,0.95);
          color:${labelColor};
          font-size:10.5px;
          font-weight:700;
          padding:2px 7px;
          border-radius:6px;
          border:1px solid #cbd5e1;
          box-shadow:0 2px 6px rgba(0,0,0,0.18);
          white-space:nowrap;
          margin-bottom:2px;
        ">
          ${driverName} · ${plateNumber} (${Math.round(speedKmh)} km/j)${staleTag}
        </div>
        <img src="${svgUrl}" width="42" height="42" style="display:block;" alt="vehicle" />
      </div>
    `,
  });
}

export function createLeafletVehicleMarker(params: {
  map: L.Map;
  position: { lat: number; lng: number };
  vehicleType: VehicleType;
  heading: number;
  gpsStatus: GpsStatus;
  driverName: string;
  plateNumber: string;
  speedKmh: number;
  onClick?: () => void;
}): L.Marker {
  const marker = L.marker([params.position.lat, params.position.lng], {
    icon: buildLeafletVehicleDivIcon(
      params.vehicleType,
      params.heading,
      params.gpsStatus,
      params.driverName,
      params.plateNumber,
      params.speedKmh
    ),
  }).addTo(params.map);

  if (params.onClick) {
    marker.on('click', params.onClick);
  }
  return marker;
}

export function updateLeafletVehiclePosition(
  marker: L.Marker,
  position: { lat: number; lng: number },
  vehicleType: VehicleType,
  heading: number,
  gpsStatus: GpsStatus,
  driverName: string,
  plateNumber: string,
  speedKmh: number
): void {
  marker.setLatLng([position.lat, position.lng]);
  marker.setIcon(
    buildLeafletVehicleDivIcon(
      vehicleType,
      heading,
      gpsStatus,
      driverName,
      plateNumber,
      speedKmh
    )
  );
}

export function animateLeafletVehicleMovement(
  marker: L.Marker,
  from: { lat: number; lng: number; heading: number },
  to: { lat: number; lng: number; heading: number },
  vehicleType: VehicleType,
  gpsStatus: GpsStatus,
  driverName: string,
  plateNumber: string,
  speedKmh: number,
  durationMs = 1200,
  onFrame?: (pos: { lat: number; lng: number }) => void
): () => void {
  let rafId = 0;
  const startTime = performance.now();
  const deltaAngle = ((to.heading - from.heading + 540) % 360) - 180;

  const step = (now: number) => {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);

    const lat = from.lat + (to.lat - from.lat) * eased;
    const lng = from.lng + (to.lng - from.lng) * eased;
    const heading = (from.heading + deltaAngle * eased + 360) % 360;

    updateLeafletVehiclePosition(
      marker,
      { lat, lng },
      vehicleType,
      heading,
      gpsStatus,
      driverName,
      plateNumber,
      speedKmh
    );

    onFrame?.({ lat, lng });

    if (t < 1) {
      rafId = requestAnimationFrame(step);
    }
  };

  rafId = requestAnimationFrame(step);
  return () => cancelAnimationFrame(rafId);
}

export async function calculateOsmRoute(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<DeliveryRouteInfo> {
  const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Gagal menghitung rute melalui OSRM');
  }
  const data = await res.json();
  const route = data?.routes?.[0];
  if (!route?.geometry?.coordinates) {
    throw new Error('Rute OSRM tidak ditemukan');
  }

  const polylinePath = (route.geometry.coordinates as Array<[number, number]>).map(
    ([lng, lat]) => ({ lat, lng })
  );

  return {
    distanceMeters: Math.round(route.distance ?? 0),
    durationSeconds: Math.round(route.duration ?? 0),
    polylinePath,
  };
}

export async function reverseGeocodeOsm(
  lat: number,
  lng: number
): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`
    );
    if (!res.ok) return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const data = await res.json();
    return data?.display_name ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } catch {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }
}

export interface GeocodedPlace {
  displayName: string;
  lat: number;
  lng: number;
}

export async function searchOsmLocations(
  query: string
): Promise<GeocodedPlace[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        q
      )}&countrycodes=id&limit=6`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
    }>;
    return data
      .map((item) => ({
        displayName: item.display_name,
        lat: Number(item.lat),
        lng: Number(item.lon),
      }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  } catch {
    return [];
  }
}

/**
 * Mengekstrak koordinat dari input manual ("-6.2088, 106.8456")
 * atau link Google Maps (".../@-6.2088,106.8456,17z" / "?q=-6.2088,106.8456").
 */
export function parseCoordinatesOrMapsUrl(
  raw: string
): { lat: number; lng: number } | null {
  const text = raw.trim();
  if (!text) return null;

  // Match @lat,lng or q=lat,lng or ll=lat,lng or direct "lat, lng"
  const match = text.match(
    /(?:@|[?&](?:q|ll|query|center)=|^\s*)(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/
  );
  if (!match) return null;

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    return { lat, lng };
  }
  return null;
}

export function drawLeafletPlannedRoute(
  map: L.Map,
  path: Array<{ lat: number; lng: number }>
): L.Polyline {
  return L.polyline(
    path.map((p): L.LatLngTuple => [p.lat, p.lng]),
    { color: '#2563eb', opacity: 0.75, weight: 5 }
  ).addTo(map);
}

export function drawLeafletActualRoute(
  map: L.Map,
  path: Array<{ lat: number; lng: number }>
): L.Polyline {
  return L.polyline(
    path.map((p): L.LatLngTuple => [p.lat, p.lng]),
    { color: '#10b981', opacity: 0.95, weight: 4 }
  ).addTo(map);
}

export function focusLeafletVehicle(
  map: L.Map,
  position: { lat: number; lng: number },
  zoom = 16
): void {
  map.setView([position.lat, position.lng], Math.max(map.getZoom(), zoom), {
    animate: true,
  });
}

export function fitLeafletAllVehicles(
  map: L.Map,
  positions: Array<{ lat: number; lng: number }>
): void {
  if (positions.length === 0) return;
  if (positions.length === 1) {
    focusLeafletVehicle(map, positions[0], 15);
    return;
  }
  const bounds = L.latLngBounds(positions.map((p) => [p.lat, p.lng]));
  map.fitBounds(bounds, { padding: [50, 50] });
}
