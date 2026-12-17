import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>(
  'BackgroundGeolocation'
);

export interface NativeLocationSample {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number | null; // m/s
  heading: number | null;
  timestamp: number;
}

export interface NativeLocationAdapter {
  isNativeSupported: () => boolean;
  startForegroundService: (
    onSample: (sample: NativeLocationSample) => void,
    onError: (message: string) => void
  ) => Promise<string | null>;
  stopForegroundService: (watcherId: string | null) => Promise<void>;
}

export const nativeBackgroundAdapter: NativeLocationAdapter = {
  isNativeSupported: () => Capacitor.isNativePlatform(),

  startForegroundService: async (onSample, onError) => {
    try {
      const watcherId = await BackgroundGeolocation.addWatcher(
        {
          backgroundMessage:
            'Pelacakan GPS aktif untuk pengiriman. Jangan tutup paksa aplikasi.',
          backgroundTitle: 'FleetTrack Pro — GPS Aktif',
          requestPermissions: true,
          stale: false,
          distanceFilter: 5,
        },
        (location, error) => {
          if (error) {
            if (error.code === 'NOT_AUTHORIZED') {
              onError(
                'Izin lokasi latar belakang ditolak. Aktifkan izin lokasi "Selalu Izinkan" di Pengaturan HP.'
              );
            } else {
              onError(error.message || 'Gagal membaca GPS latar belakang.');
            }
            return;
          }
          if (!location) return;
          onSample({
            latitude: location.latitude,
            longitude: location.longitude,
            accuracy: location.accuracy ?? null,
            speed: location.speed ?? null,
            heading: location.bearing ?? null,
            timestamp: location.time ?? Date.now(),
          });
        }
      );
      return watcherId;
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'Gagal memulai layanan GPS latar belakang.'
      );
      return null;
    }
  },

  stopForegroundService: async (watcherId) => {
    if (!watcherId) return;
    try {
      await BackgroundGeolocation.removeWatcher({ id: watcherId });
    } catch {
      // Ignore cleanup errors
    }
  },
};

export const webForegroundAdapter = nativeBackgroundAdapter;
