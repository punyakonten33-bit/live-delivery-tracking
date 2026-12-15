import type { DeliveryRouteInfo, GpsStatus, VehicleType } from '@/types/database';

/* ============================================================================
 * GOOGLE MAPS PLATFORM LOADER & REUSABLE GIS FUNCTIONS
 * ========================================================================== */

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as
  | string
  | undefined;

export const isGoogleMapsConfigured = Boolean(
  GOOGLE_MAPS_API_KEY &&
    !GOOGLE_MAPS_API_KEY.includes('your-google-maps')
);

let mapsLoadPromise: Promise<typeof google.maps> | null = null;

export function loadGoogleMaps(): Promise<typeof google.maps> {
  if (!isGoogleMapsConfigured || !GOOGLE_MAPS_API_KEY) {
    return Promise.reject(
      new Error('VITE_GOOGLE_MAPS_API_KEY belum dikonfigurasi pada .env')
    );
  }
  if (typeof window !== 'undefined' && window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }
  if (mapsLoadPromise) return mapsLoadPromise;

  mapsLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      GOOGLE_MAPS_API_KEY
    )}&libraries=geometry,places&language=id&region=ID`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.maps) {
        resolve(window.google.maps);
      } else {
        reject(new Error('Google Maps gagal dimuat'));
      }
    };
    script.onerror = () =>
      reject(new Error('Gagal memuat skrip Google Maps JavaScript API'));
    document.head.appendChild(script);
  });

  return mapsLoadPromise;
}

export function initializeMap(
  container: HTMLElement,
  options?: google.maps.MapOptions
): google.maps.Map {
  return new google.maps.Map(container, {
    center: { lat: -6.2088, lng: 106.8456 },
    zoom: 12,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    clickableIcons: false,
    ...options,
  });
}

export function calculateBearing(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

const VEHICLE_COLORS: Record<VehicleType, string> = {
  motorcycle: '#0f172a',
  car: '#2563eb',
  pickup: '#0284c7',
  van: '#4f46e5',
  truck: '#1e293b',
};

const GPS_RING_COLOR: Record<GpsStatus, string> = {
  active: '#10b981',
  weak: '#f59e0b',
  stale: '#f97316',
  offline: '#ef4444',
};

export function buildVehicleSvgDataUrl(
  vehicleType: VehicleType,
  heading: number,
  gpsStatus: GpsStatus
): string {
  const bodyColor = VEHICLE_COLORS[vehicleType] ?? '#2563eb';
  const ringColor = GPS_RING_COLOR[gpsStatus] ?? '#10b981';

  let shape = '';
  if (vehicleType === 'motorcycle') {
    shape = `
      <rect x="21" y="8" width="6" height="32" rx="3" fill="${bodyColor}" stroke="#fff" stroke-width="1.5"/>
      <rect x="14" y="14" width="20" height="3" rx="1.5" fill="#334155"/>
      <circle cx="24" cy="22" r="5" fill="#0f172a" stroke="#fff" stroke-width="1.2"/>
    `;
  } else if (vehicleType === 'truck') {
    shape = `
      <rect x="14" y="6" width="20" height="36" rx="4" fill="${bodyColor}" stroke="#fff" stroke-width="1.5"/>
      <rect x="16" y="8" width="16" height="9" rx="2" fill="#38bdf8"/>
      <line x1="14" y1="20" x2="34" y2="20" stroke="#94a3b8" stroke-width="1.5"/>
    `;
  } else if (vehicleType === 'pickup' || vehicleType === 'van') {
    shape = `
      <rect x="15" y="7" width="18" height="34" rx="5" fill="${bodyColor}" stroke="#fff" stroke-width="1.5"/>
      <rect x="17" y="10" width="14" height="8" rx="2" fill="#bae6fd"/>
      <rect x="17" y="22" width="14" height="15" rx="2" fill="#0f172a" opacity="0.25"/>
    `;
  } else {
    shape = `
      <rect x="16" y="8" width="16" height="32" rx="6" fill="${bodyColor}" stroke="#fff" stroke-width="1.5"/>
      <rect x="18" y="12" width="12" height="7" rx="2" fill="#bae6fd"/>
    `;
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
      <circle cx="24" cy="24" r="21" fill="${ringColor}" fill-opacity="0.16" stroke="${ringColor}" stroke-width="2"/>
      <g transform="rotate(${heading} 24 24)">
        ${shape}
      </g>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export interface VehicleMarkerInput {
  map: google.maps.Map;
  position: { lat: number; lng: number };
  vehicleType: VehicleType;
  heading: number;
  gpsStatus: GpsStatus;
  driverName: string;
  plateNumber: string;
  speedKmh: number;
  onClick?: () => void;
}

export function createVehicleMarker(
  input: VehicleMarkerInput
): google.maps.Marker {
  const marker = new google.maps.Marker({
    map: input.map,
    position: input.position,
    icon: {
      url: buildVehicleSvgDataUrl(
        input.vehicleType,
        input.heading,
        input.gpsStatus
      ),
      scaledSize: new google.maps.Size(44, 44),
      anchor: new google.maps.Point(22, 22),
      labelOrigin: new google.maps.Point(22, -6),
    },
    label: {
      text: `${input.driverName} · ${input.plateNumber} (${Math.round(
        input.speedKmh
      )} km/j)`,
      color: '#0f172a',
      fontSize: '11px',
      fontWeight: '700',
      className:
        'bg-white/95 px-2 py-0.5 rounded-md shadow border border-slate-200',
    },
    optimized: false,
  });

  if (input.onClick) {
    marker.addListener('click', input.onClick);
  }
  return marker;
}

export function updateVehiclePosition(
  marker: google.maps.Marker,
  position: { lat: number; lng: number },
  vehicleType: VehicleType,
  heading: number,
  gpsStatus: GpsStatus,
  driverName: string,
  plateNumber: string,
  speedKmh: number
): void {
  marker.setPosition(position);
  marker.setIcon({
    url: buildVehicleSvgDataUrl(vehicleType, heading, gpsStatus),
    scaledSize: new google.maps.Size(44, 44),
    anchor: new google.maps.Point(22, 22),
    labelOrigin: new google.maps.Point(22, -6),
  });
  const staleTag = gpsStatus === 'stale' ? ' [STALE]' : '';
  marker.setLabel({
    text: `${driverName} · ${plateNumber} (${Math.round(
      speedKmh
    )} km/j)${staleTag}`,
    color: gpsStatus === 'stale' ? '#c2410c' : '#0f172a',
    fontSize: '11px',
    fontWeight: '700',
  });
}

export function animateVehicleMovement(
  marker: google.maps.Marker,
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

  // Shortest-angle delta for smooth rotation
  const deltaAngle = ((to.heading - from.heading + 540) % 360) - 180;

  const step = (now: number) => {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / durationMs);
    // Ease out cubic
    const eased = 1 - Math.pow(1 - t, 3);

    const lat = from.lat + (to.lat - from.lat) * eased;
    const lng = from.lng + (to.lng - from.lng) * eased;
    const heading = (from.heading + deltaAngle * eased + 360) % 360;

    updateVehiclePosition(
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

export async function calculateRoute(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<DeliveryRouteInfo> {
  if (!isGoogleMapsConfigured || !GOOGLE_MAPS_API_KEY) {
    throw new Error('Google Maps API key belum tersedia');
  }

  // Google Routes API v2
  const res = await fetch(
    'https://routes.googleapis.com/directions/v2:computeRoutes',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask':
          'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({
        origin: {
          location: { latLng: { latitude: origin.lat, longitude: origin.lng } },
        },
        destination: {
          location: {
            latLng: { latitude: destination.lat, longitude: destination.lng },
          },
        },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
      }),
    }
  );

  if (!res.ok) {
    // Fallback to Maps JS DirectionsService if Routes API v2 is not enabled on key
    return calculateRouteViaDirectionsService(origin, destination);
  }

  const data = await res.json();
  const route = data?.routes?.[0];
  if (!route?.polyline?.encodedPolyline) {
    return calculateRouteViaDirectionsService(origin, destination);
  }

  const decoded = google.maps.geometry.encoding.decodePath(
    route.polyline.encodedPolyline
  );

  return {
    distanceMeters: route.distanceMeters ?? 0,
    durationSeconds: parseInt(String(route.duration ?? '0s').replace('s', ''), 10),
    polylinePath: decoded.map((p) => ({ lat: p.lat(), lng: p.lng() })),
  };
}

function calculateRouteViaDirectionsService(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<DeliveryRouteInfo> {
  return new Promise((resolve, reject) => {
    const service = new google.maps.DirectionsService();
    service.route(
      {
        origin,
        destination,
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status !== 'OK' || !result?.routes?.[0]) {
          reject(new Error(`Gagal menghitung rute: ${status}`));
          return;
        }
        const leg = result.routes[0].legs[0];
        const path = result.routes[0].overview_path.map((p) => ({
          lat: p.lat(),
          lng: p.lng(),
        }));
        resolve({
          distanceMeters: leg?.distance?.value ?? 0,
          durationSeconds: leg?.duration?.value ?? 0,
          polylinePath: path,
        });
      }
    );
  });
}

export function drawPlannedRoute(
  map: google.maps.Map,
  path: Array<{ lat: number; lng: number }>
): google.maps.Polyline {
  return new google.maps.Polyline({
    map,
    path,
    strokeColor: '#2563eb',
    strokeOpacity: 0.75,
    strokeWeight: 5,
    zIndex: 10,
  });
}

export function drawActualRoute(
  map: google.maps.Map,
  path: Array<{ lat: number; lng: number }>
): google.maps.Polyline {
  return new google.maps.Polyline({
    map,
    path,
    strokeColor: '#10b981',
    strokeOpacity: 0.95,
    strokeWeight: 4,
    zIndex: 20,
  });
}

export function focusVehicle(
  map: google.maps.Map,
  position: { lat: number; lng: number },
  zoom = 16
): void {
  map.panTo(position);
  if ((map.getZoom() ?? 0) < zoom) {
    map.setZoom(zoom);
  }
}

export function fitAllVehicles(
  map: google.maps.Map,
  positions: Array<{ lat: number; lng: number }>
): void {
  if (positions.length === 0) return;
  if (positions.length === 1) {
    focusVehicle(map, positions[0], 15);
    return;
  }
  const bounds = new google.maps.LatLngBounds();
  positions.forEach((p) => bounds.extend(p));
  map.fitBounds(bounds, 64);
}

export async function reverseGeocodeLocation(
  lat: number,
  lng: number
): Promise<string> {
  if (!isGoogleMapsConfigured) {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }
  try {
    const geocoder = new google.maps.Geocoder();
    const res = await geocoder.geocode({ location: { lat, lng } });
    return res.results?.[0]?.formatted_address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } catch {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }
}
