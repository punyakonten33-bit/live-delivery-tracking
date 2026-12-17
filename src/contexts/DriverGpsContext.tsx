import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { listDriverAssignedOrders } from '@/services/deliveryService';
import {
  DEFAULT_GPS_CONFIG,
  startGpsWatcher,
  type GpsEngineState,
} from '@/services/gpsTrackingService';
import type { DeliveryOrder } from '@/types/database';

interface DriverGpsContextValue {
  driverId: string | null;
  activeOrder: DeliveryOrder | null;
  gpsState: GpsEngineState;
  startTracking: () => void;
  stopTracking: () => void;
  toggleTracking: () => void;
  refreshAssignment: () => Promise<void>;
}

const DriverGpsContext = createContext<DriverGpsContextValue | undefined>(
  undefined
);

export const DriverGpsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';
  const profileId = profile?.id ?? '';

  const stopWatcherRef = useRef<(() => void) | null>(null);
  const [driverId, setDriverId] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<DeliveryOrder | null>(null);
  const [gpsState, setGpsState] = useState<GpsEngineState>({
    isTracking: false,
    gpsStatus: 'offline',
    error: null,
    lastSample: null,
    queuedCount: 0,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  });

  const refreshAssignment = useCallback(async () => {
    if (!companyId || !profileId) return;
    try {
      const res = await listDriverAssignedOrders(companyId, profileId);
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
    } catch {
      // Ignore fetch errors
    }
  }, [companyId, profileId]);

  useEffect(() => {
    void refreshAssignment();
  }, [refreshAssignment]);

  const stopTracking = useCallback(() => {
    stopWatcherRef.current?.();
    stopWatcherRef.current = null;
    setGpsState((prev) => ({
      ...prev,
      isTracking: false,
      gpsStatus: 'offline',
    }));
  }, []);

  const startTracking = useCallback(() => {
    if (!driverId || stopWatcherRef.current) return;
    stopWatcherRef.current = startGpsWatcher({
      companyId,
      driverId,
      deliveryOrderId: activeOrder?.id ?? null,
      vehicleId: activeOrder?.active_assignment?.vehicle_id ?? null,
      config: DEFAULT_GPS_CONFIG,
      onStateChange: setGpsState,
    });
  }, [activeOrder, companyId, driverId]);

  const toggleTracking = useCallback(() => {
    if (gpsState.isTracking) {
      stopTracking();
    } else {
      startTracking();
    }
  }, [gpsState.isTracking, startTracking, stopTracking]);

  // Only stop GPS when the driver layout itself unmounts (e.g. logout)
  useEffect(() => {
    return () => {
      stopWatcherRef.current?.();
      stopWatcherRef.current = null;
    };
  }, []);

  return (
    <DriverGpsContext.Provider
      value={{
        driverId,
        activeOrder,
        gpsState,
        startTracking,
        stopTracking,
        toggleTracking,
        refreshAssignment,
      }}
    >
      {children}
    </DriverGpsContext.Provider>
  );
};

export function useDriverGps(): DriverGpsContextValue {
  const ctx = useContext(DriverGpsContext);
  if (!ctx) {
    throw new Error('useDriverGps must be used inside DriverGpsProvider');
  }
  return ctx;
}
