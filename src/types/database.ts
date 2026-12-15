export type UserRole = 'owner' | 'admin' | 'driver';

export type DeliveryStatus =
  | 'pending_assignment'
  | 'waiting_driver'
  | 'assigned'
  | 'heading_to_pickup'
  | 'picked_up'
  | 'in_transit'
  | 'arrived'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type VehicleType = 'motorcycle' | 'car' | 'pickup' | 'van' | 'truck';

export type GpsStatus = 'active' | 'weak' | 'stale' | 'offline';

export interface Company {
  id: string;
  name: string;
  code: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  timezone: string;
  gps_moving_interval_sec: number;
  gps_stopped_interval_sec: number;
  gps_retention_days: number;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  company_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  company?: Company;
}

export type DriverAccountStatus = 'active' | 'inactive' | 'suspended';

export interface Driver {
  id: string;
  company_id: string;
  profile_id: string;
  driver_code: string;
  address: string | null;
  license_number: string | null;
  account_status: DriverAccountStatus;
  joined_at: string;
  created_at: string;
  updated_at: string;
  profile?: Profile;
}

export type VehicleStatus = 'available' | 'in_use' | 'maintenance' | 'inactive';

export interface Vehicle {
  id: string;
  company_id: string;
  name: string;
  vehicle_type: VehicleType;
  plate_number: string;
  brand: string | null;
  model: string | null;
  color: string | null;
  year: number | null;
  photo_url: string | null;
  status: VehicleStatus;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  company_id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeliveryOrder {
  id: string;
  company_id: string;
  order_number: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string;
  pickup_address: string;
  pickup_lat: number;
  pickup_lng: number;
  destination_address: string;
  destination_lat: number;
  destination_lng: number;
  item_name: string;
  item_quantity: number;
  delivery_notes: string | null;
  scheduled_at: string | null;
  estimated_arrival_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  status: DeliveryStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  active_assignment?: DeliveryAssignment | null;
}

export interface DeliveryAssignment {
  id: string;
  company_id: string;
  delivery_order_id: string;
  driver_id: string;
  vehicle_id: string;
  assigned_by: string | null;
  is_active: boolean;
  assigned_at: string;
  unassigned_at: string | null;
  reassignment_reason: string | null;
  driver?: Driver;
  vehicle?: Vehicle;
}

export interface DeliveryEvent {
  id: string;
  company_id: string;
  delivery_order_id: string;
  actor_id: string | null;
  event_type: string;
  previous_status: string | null;
  new_status: string | null;
  notes: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

export interface DeliveryProof {
  id: string;
  company_id: string;
  delivery_order_id: string;
  driver_id: string;
  photo_url: string;
  recipient_name: string | null;
  notes: string | null;
  captured_at: string;
}

export interface GpsLocation {
  id: string;
  company_id: string;
  driver_id: string;
  delivery_order_id: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  recorded_at: string;
  received_at?: string;
}

export interface DriverLiveLocation {
  driver_id: string;
  company_id: string;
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
  updated_at: string;
  driver?: Driver;
  vehicle?: Vehicle;
  delivery_order?: DeliveryOrder;
}

export interface DeliveryRouteInfo {
  distanceMeters: number;
  durationSeconds: number;
  polylinePath: Array<{ lat: number; lng: number }>;
}

export interface Notification {
  id: string;
  company_id: string;
  recipient_profile_id: string | null;
  delivery_order_id: string | null;
  driver_id: string | null;
  type: string;
  title: string;
  message: string;
  dedup_key: string | null;
  is_read: boolean;
  created_at: string;
}
