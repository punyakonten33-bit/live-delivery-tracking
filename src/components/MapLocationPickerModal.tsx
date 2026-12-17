import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import {
  isGoogleMapsConfigured,
  loadGoogleMaps,
  reverseGeocodeLocation,
} from '@/lib/googleMaps';
import {
  initializeLeafletMap,
  parseCoordinatesOrMapsUrl,
  reverseGeocodeOsm,
  searchOsmLocations,
  type GeocodedPlace,
} from '@/lib/leafletMaps';

interface MapLocationPickerModalProps {
  open: boolean;
  title: string;
  initialLat?: number;
  initialLng?: number;
  initialAddress?: string;
  onClose: () => void;
  onSelect: (result: { address: string; lat: number; lng: number }) => void;
}

export const MapLocationPickerModal: React.FC<MapLocationPickerModalProps> = ({
  open,
  title,
  initialLat,
  initialLng,
  initialAddress,
  onClose,
  onSelect,
}) => {
  const useGoogle = isGoogleMapsConfigured;
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const lMapRef = useRef<L.Map | null>(null);
  const lMarkerRef = useRef<L.Marker | null>(null);
  const gMapRef = useRef<google.maps.Map | null>(null);
  const gMarkerRef = useRef<google.maps.Marker | null>(null);

  const defaultLat =
    typeof initialLat === 'number' && Number.isFinite(initialLat)
      ? initialLat
      : -6.2088;
  const defaultLng =
    typeof initialLng === 'number' && Number.isFinite(initialLng)
      ? initialLng
      : 106.8456;

  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: defaultLat,
    lng: defaultLng,
  });
  const [address, setAddress] = useState<string>(initialAddress ?? '');
  const [resolving, setResolving] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GeocodedPlace[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  const resolveAddress = async (lat: number, lng: number) => {
    setResolving(true);
    try {
      const addr = useGoogle
        ? await reverseGeocodeLocation(lat, lng)
        : await reverseGeocodeOsm(lat, lng);
      setAddress(addr);
    } catch {
      // Keep existing or fallback
    } finally {
      setResolving(false);
    }
  };

  const moveMapTo = (lat: number, lng: number, customAddress?: string) => {
    setCoords({ lat, lng });
    if (useGoogle && gMapRef.current && gMarkerRef.current) {
      gMapRef.current.panTo({ lat, lng });
      gMapRef.current.setZoom(16);
      gMarkerRef.current.setPosition({ lat, lng });
    } else if (lMapRef.current && lMarkerRef.current) {
      lMapRef.current.setView([lat, lng], 16);
      lMarkerRef.current.setLatLng([lat, lng]);
    }

    if (customAddress) {
      setAddress(customAddress);
    } else {
      void resolveAddress(lat, lng);
    }
  };

  useEffect(() => {
    if (!open) return;
    setCoords({ lat: defaultLat, lng: defaultLng });
    setAddress(initialAddress ?? '');
    setSearchQuery('');
    setSearchResults([]);
    setSearchError(null);

    let mounted = true;

    if (useGoogle) {
      loadGoogleMaps()
        .then(() => {
          if (!mounted || !mapContainerRef.current) return;
          const map = new google.maps.Map(mapContainerRef.current, {
            center: { lat: defaultLat, lng: defaultLng },
            zoom: 15,
            mapTypeControl: false,
            streetViewControl: false,
          });
          gMapRef.current = map;

          const marker = new google.maps.Marker({
            map,
            position: { lat: defaultLat, lng: defaultLng },
            draggable: true,
          });
          gMarkerRef.current = marker;

          const updatePos = (lat: number, lng: number) => {
            setCoords({ lat, lng });
            marker.setPosition({ lat, lng });
            void resolveAddress(lat, lng);
          };

          map.addListener('click', (e: google.maps.MapMouseEvent) => {
            if (!e.latLng) return;
            updatePos(e.latLng.lat(), e.latLng.lng());
          });

          marker.addListener('dragend', () => {
            const pos = marker.getPosition();
            if (!pos) return;
            updatePos(pos.lat(), pos.lng());
          });
        })
        .catch(() => {});

      return () => {
        mounted = false;
        gMapRef.current = null;
        gMarkerRef.current = null;
      };
    }

    if (mapContainerRef.current && !lMapRef.current) {
      const map = initializeLeafletMap(
        mapContainerRef.current,
        { lat: defaultLat, lng: defaultLng },
        15
      );
      lMapRef.current = map;

      const pinIcon = L.divIcon({
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 28],
        html: `<div style="width:28px;height:28px;border-radius:9999px 9999px 9999px 0;background:#2563eb;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,0.35);"></div>`,
      });

      const marker = L.marker([defaultLat, defaultLng], {
        draggable: true,
        icon: pinIcon,
      }).addTo(map);
      lMarkerRef.current = marker;

      const updatePos = (lat: number, lng: number) => {
        setCoords({ lat, lng });
        marker.setLatLng([lat, lng]);
        void resolveAddress(lat, lng);
      };

      map.on('click', (e: L.LeafletMouseEvent) => {
        updatePos(e.latlng.lat, e.latlng.lng);
      });

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        updatePos(pos.lat, pos.lng);
      });

      setTimeout(() => {
        map.invalidateSize();
      }, 150);
    }

    return () => {
      mounted = false;
      if (lMapRef.current) {
        lMapRef.current.remove();
        lMapRef.current = null;
      }
      lMarkerRef.current = null;
    };
  }, [open, defaultLat, defaultLng, initialAddress, useGoogle]);

  const handleSearchLocation = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    setSearchError(null);
    setSearchResults([]);

    // 1. Cek apakah user menempel link Google Maps atau koordinat langsung
    const parsedCoords = parseCoordinatesOrMapsUrl(query);
    if (parsedCoords) {
      moveMapTo(parsedCoords.lat, parsedCoords.lng);
      return;
    }

    // 2. Cari nama tempat / alamat melalui Geocoder
    setSearching(true);
    try {
      const results = await searchOsmLocations(query);
      if (results.length === 0) {
        setSearchError(
          'Lokasi tidak ditemukan. Coba kata kunci lain (misal: nama jalan + kota) atau tempel link Google Maps.'
        );
      } else {
        setSearchResults(results);
        if (results.length === 1) {
          moveMapTo(results[0].lat, results[0].lng, results[0].displayName);
          setSearchResults([]);
        }
      }
    } finally {
      setSearching(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        moveMapTo(pos.coords.latitude, pos.coords.longitude);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-3 sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search Address / Paste Google Maps Link */}
        <div className="relative border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSearchLocation();
                  }
                }}
                placeholder="Cari alamat/tempat (misal: Cikarang) atau tempel link Google Maps..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleSearchLocation()}
              disabled={searching}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              Cari
            </button>
          </div>

          {searchError && (
            <div className="mt-1.5 text-[11px] font-medium text-rose-600">
              {searchError}
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="absolute left-4 right-4 top-full z-[500] mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
              {searchResults.map((place, idx) => (
                <button
                  key={`${place.lat}-${place.lng}-${idx}`}
                  type="button"
                  onClick={() => {
                    moveMapTo(place.lat, place.lng, place.displayName);
                    setSearchResults([]);
                  }}
                  className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-xs hover:bg-blue-50"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <span className="line-clamp-2 text-slate-700">
                    {place.displayName}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Map Canvas */}
        <div className="relative h-64 sm:h-80 w-full bg-slate-100">
          <div ref={mapContainerRef} className="h-full w-full z-0" />
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            className="absolute bottom-3 right-3 z-[400] inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-2 text-xs font-bold text-slate-800 shadow-md hover:bg-white"
          >
            <Crosshair className="h-3.5 w-3.5 text-blue-600" />
            Lokasi Saya
          </button>
        </div>

        {/* Selected Info & Actions */}
        <div className="space-y-3 border-t border-slate-200 p-4 text-xs">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5">
            <div>
              <span className="text-slate-400">Latitude:</span>{' '}
              <strong className="text-slate-900">{coords.lat.toFixed(6)}</strong>
            </div>
            <div>
              <span className="text-slate-400">Longitude:</span>{' '}
              <strong className="text-slate-900">{coords.lng.toFixed(6)}</strong>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Alamat Terdeteksi {resolving && '(Membaca alamat...)'}
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Cari di atas atau klik peta untuk mengisi alamat otomatis..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() =>
                onSelect({
                  address:
                    address.trim() ||
                    `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`,
                  lat: Number(coords.lat.toFixed(6)),
                  lng: Number(coords.lng.toFixed(6)),
                })
              }
              className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700"
            >
              Gunakan Titik Ini
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
