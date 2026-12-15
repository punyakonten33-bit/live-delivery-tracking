/**
 * Native Android Foreground Location Service Adapter (Capacitor-Ready)
 *
 * CATATAN PENTING:
 * Browser Geolocation API (`navigator.geolocation.watchPosition`) hanya dijamin
 * berjalan saat aplikasi web/PWA aktif di foreground. Ketika aplikasi masuk ke
 * background atau layar HP terkunci, OS mobile dapat menjeda eksekusi JS.
 *
 * Adapter ini menyediakan kontrak standar agar ketika proyek dibungkus dengan
 * Capacitor + `@capacitor-community/background-geolocation`, tracking background
 * dapat diaktifkan melalui Android Foreground Location Service tanpa mengubah
 * arsitektur `gpsTrackingService.ts`.
 */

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

export const webForegroundAdapter: NativeLocationAdapter = {
  isNativeSupported: () => {
    const win = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
    return Boolean(win.Capacitor?.isNativePlatform?.());
  },
  startForegroundService: async () => {
    // Web/PWA fallback relies on navigator.geolocation.watchPosition in gpsTrackingService.ts
    return null;
  },
  stopForegroundService: async () => {
    // No-op on web
  },
};
