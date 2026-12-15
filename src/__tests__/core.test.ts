import { describe, expect, it } from 'vitest';
import { calculateBearing } from '@/lib/googleMaps';
import { validateStatusTransition } from '@/services/deliveryService';
import { analyzeTripLocations } from '@/services/gpsHistoryService';
import { isValidCoordinate } from '@/services/gpsTrackingService';
import type { GpsLocation } from '@/types/database';

describe('GPS Coordinate Validation', () => {
  it('accepts valid Jakarta coordinates and timestamp', () => {
    expect(isValidCoordinate(-6.2088, 106.8456, Date.now())).toBe(true);
  });

  it('rejects out-of-range, NaN, (0,0), and invalid timestamp', () => {
    expect(isValidCoordinate(95, 106.8, Date.now())).toBe(false);
    expect(isValidCoordinate(-6.2, 200, Date.now())).toBe(false);
    expect(isValidCoordinate(Number.NaN, 106.8, Date.now())).toBe(false);
    expect(isValidCoordinate(0, 0, Date.now())).toBe(false);
    expect(isValidCoordinate(-6.2, 106.8, 0)).toBe(false);
  });
});

describe('Bearing Calculation', () => {
  it('computes cardinal bearings accurately', () => {
    const north = calculateBearing({ lat: -6.2, lng: 106.8 }, { lat: -6.1, lng: 106.8 });
    expect(Math.round(north)).toBe(0);

    const east = calculateBearing({ lat: -6.2, lng: 106.8 }, { lat: -6.2, lng: 106.9 });
    expect(Math.round(east)).toBe(90);

    const south = calculateBearing({ lat: -6.2, lng: 106.8 }, { lat: -6.3, lng: 106.8 });
    expect(Math.round(south)).toBe(180);
  });
});

describe('Delivery Status Transition Validation', () => {
  it('allows valid sequential delivery transitions', () => {
    expect(() => validateStatusTransition('assigned', 'heading_to_pickup')).not.toThrow();
    expect(() => validateStatusTransition('heading_to_pickup', 'picked_up')).not.toThrow();
    expect(() => validateStatusTransition('picked_up', 'in_transit')).not.toThrow();
    expect(() => validateStatusTransition('in_transit', 'arrived')).not.toThrow();
    expect(() => validateStatusTransition('arrived', 'completed')).not.toThrow();
  });

  it('rejects skipped or terminal transitions', () => {
    expect(() => validateStatusTransition('assigned', 'completed')).toThrow();
    expect(() => validateStatusTransition('completed', 'in_transit')).toThrow();
    expect(() => validateStatusTransition('cancelled', 'assigned')).toThrow();
  });
});

describe('Trip Analytics & Stop Detection', () => {
  it('calculates distance, speed, duration, and detects stops >= 2 minutes', () => {
    const base = new Date('2026-12-07T08:00:00.000Z').getTime();
    const points: GpsLocation[] = [
      {
        id: '1',
        company_id: 'c1',
        driver_id: 'd1',
        delivery_order_id: 'o1',
        latitude: -6.2,
        longitude: 106.8,
        accuracy: 10,
        speed: 40,
        heading: 0,
        recorded_at: new Date(base).toISOString(),
      },
      {
        id: '2',
        company_id: 'c1',
        driver_id: 'd1',
        delivery_order_id: 'o1',
        latitude: -6.19,
        longitude: 106.8,
        accuracy: 10,
        speed: 0,
        heading: 0,
        recorded_at: new Date(base + 2 * 60_000).toISOString(),
      },
      {
        id: '3',
        company_id: 'c1',
        driver_id: 'd1',
        delivery_order_id: 'o1',
        latitude: -6.19,
        longitude: 106.8,
        accuracy: 10,
        speed: 0,
        heading: 0,
        recorded_at: new Date(base + 5 * 60_000).toISOString(),
      },
    ];

    const res = analyzeTripLocations(points);
    expect(res.totalDistanceKm).toBeGreaterThan(1);
    expect(res.durationMinutes).toBe(5);
    expect(res.maxSpeedKmh).toBe(40);
    expect(res.stops).toHaveLength(1);
    expect(res.stops[0].durationMinutes).toBe(3);
  });
});
