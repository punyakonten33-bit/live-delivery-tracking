import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fleettrack.delivery',
  appName: 'FleetTrack Pro',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
