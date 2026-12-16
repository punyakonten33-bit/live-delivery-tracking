import {
  createIsolatedSupabaseClient,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import type {
  Customer,
  Driver,
  DriverAccountStatus,
  Vehicle,
  VehicleStatus,
  VehicleType,
} from '@/types/database';

const PREVIEW_DRIVERS_KEY = 'ldts_preview_drivers';
const PREVIEW_VEHICLES_KEY = 'ldts_preview_vehicles';
const PREVIEW_CUSTOMERS_KEY = 'ldts_preview_customers';

function readPreview<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function writePreview<T>(key: string, items: T[]): void {
  localStorage.setItem(key, JSON.stringify(items));
}

const DEFAULT_PREVIEW_DRIVERS: Driver[] = [
  {
    id: 'drv-prev-1',
    company_id: 'preview-company-001',
    profile_id: 'preview-driver',
    driver_code: 'DRV-001',
    address: 'Jl. Tebet Raya No. 14, Jakarta Selatan',
    license_number: 'SIM-B1-901234',
    account_status: 'active',
    joined_at: '2026-01-15',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    profile: {
      id: 'preview-driver',
      company_id: 'preview-company-001',
      full_name: 'Agus Pratama',
      email: 'agus.driver@ekspedisi-nusantara.id',
      phone: '0812-3456-7890',
      avatar_url: null,
      role: 'driver',
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  },
];

const DEFAULT_PREVIEW_VEHICLES: Vehicle[] = [
  {
    id: 'veh-prev-1',
    company_id: 'preview-company-001',
    name: 'Gran Max Box 01',
    vehicle_type: 'van',
    plate_number: 'B 9124 KXA',
    brand: 'Daihatsu',
    model: 'Gran Max Blind Van',
    color: 'Putih',
    year: 2023,
    photo_url: null,
    status: 'available',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const DEFAULT_PREVIEW_CUSTOMERS: Customer[] = [
  {
    id: 'cust-prev-1',
    company_id: 'preview-company-001',
    name: 'Toko Makmur Sentosa',
    phone: '0813-9988-7766',
    email: 'purchasing@makmursentosa.co.id',
    address: 'Jl. Jend. Sudirman Kav. 52, Jakarta Selatan',
    latitude: -6.2246,
    longitude: 106.8095,
    notes: 'Bongkar muat melalui loading dock belakang.',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

/* ============================================================================
 * DRIVERS CRUD
 * ========================================================================== */
export interface CreateDriverInput {
  full_name: string;
  email: string;
  password: string;
  phone: string;
  driver_code: string;
  address: string;
  license_number: string;
}

export async function listDrivers(companyId: string): Promise<Driver[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readPreview(PREVIEW_DRIVERS_KEY, DEFAULT_PREVIEW_DRIVERS);
  }
  const { data, error } = await supabase
    .from('drivers')
    .select('*, profile:profiles(*)')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as Driver[];
}

export async function createDriverAccount(
  companyId: string,
  input: CreateDriverInput
): Promise<Driver> {
  if (!isSupabaseConfigured || !supabase) {
    const now = new Date().toISOString();
    const id = `drv-${Date.now()}`;
    const newDriver: Driver = {
      id,
      company_id: companyId,
      profile_id: `prof-${Date.now()}`,
      driver_code: input.driver_code,
      address: input.address || null,
      license_number: input.license_number || null,
      account_status: 'active',
      joined_at: now.slice(0, 10),
      created_at: now,
      updated_at: now,
      profile: {
        id: `prof-${Date.now()}`,
        company_id: companyId,
        full_name: input.full_name,
        email: input.email,
        phone: input.phone || null,
        avatar_url: null,
        role: 'driver',
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    };
    const current = readPreview(PREVIEW_DRIVERS_KEY, DEFAULT_PREVIEW_DRIVERS);
    writePreview(PREVIEW_DRIVERS_KEY, [newDriver, ...current]);
    return newDriver;
  }

  if (!companyId) {
    throw new Error(
      'Data perusahaan (company_id) tidak ditemukan pada akun Anda. Silakan muat ulang atau login kembali.'
    );
  }

  // Jalur 1: Coba Edge Function create-driver (jika sudah di-deploy)
  const { data, error } = await supabase.functions.invoke('create-driver', {
    body: input,
  });

  if (!error && !data?.error && data?.driver) {
    return data.driver as Driver;
  }

  // Jika Edge Function mengembalikan pesan validasi bisnis (400/403), tampilkan langsung
  if (data?.error && typeof data.error === 'string') {
    throw new Error(data.error);
  }

  // Jalur 2 (Fallback): Edge Function belum di-deploy -> daftar via isolated signUp + RPC
  const isolatedClient = createIsolatedSupabaseClient();
  if (!isolatedClient) {
    throw new Error(
      error?.message ?? 'Konfigurasi Supabase tidak tersedia untuk membuat akun driver.'
    );
  }

  const { data: signUpData, error: signUpError } = await isolatedClient.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: {
        full_name: input.full_name.trim(),
        role: 'driver',
      },
    },
  });

  if (signUpError || !signUpData.user) {
    throw new Error(
      signUpError?.message ??
        error?.message ??
        'Gagal membuat akun autentikasi driver.'
    );
  }

  const { data: driverId, error: rpcError } = await supabase.rpc(
    'register_driver_profile',
    {
      p_user_id: signUpData.user.id,
      p_full_name: input.full_name.trim(),
      p_email: input.email.trim(),
      p_phone: input.phone || null,
      p_driver_code: input.driver_code.trim(),
      p_address: input.address || null,
      p_license_number: input.license_number || null,
    }
  );

  if (rpcError) {
    if (
      rpcError.message.includes('register_driver_profile') &&
      rpcError.message.includes('Could not find the function')
    ) {
      throw new Error(
        'Edge Function create-driver belum di-deploy dan SQL migrasi 005_driver_rpc_and_rls_fix.sql belum dijalankan di Supabase.'
      );
    }
    throw new Error(rpcError.message);
  }

  const { data: createdDriver, error: fetchErr } = await supabase
    .from('drivers')
    .select('*, profile:profiles(*)')
    .eq('id', driverId)
    .single();

  if (fetchErr || !createdDriver) {
    throw new Error(
      fetchErr?.message ?? 'Driver tersimpan tetapi gagal memuat ulang data.'
    );
  }

  return createdDriver as Driver;
}

export async function updateDriver(
  driverId: string,
  profileId: string,
  updates: {
    full_name: string;
    phone: string;
    driver_code: string;
    address: string;
    license_number: string;
    account_status: DriverAccountStatus;
  }
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreview(PREVIEW_DRIVERS_KEY, DEFAULT_PREVIEW_DRIVERS);
    const updated = current.map((d) =>
      d.id === driverId
        ? {
            ...d,
            driver_code: updates.driver_code,
            address: updates.address || null,
            license_number: updates.license_number || null,
            account_status: updates.account_status,
            updated_at: new Date().toISOString(),
            profile: d.profile
              ? {
                  ...d.profile,
                  full_name: updates.full_name,
                  phone: updates.phone || null,
                  is_active: updates.account_status === 'active',
                }
              : undefined,
          }
        : d
    );
    writePreview(PREVIEW_DRIVERS_KEY, updated);
    return;
  }

  const { error: profErr } = await supabase
    .from('profiles')
    .update({
      full_name: updates.full_name,
      phone: updates.phone || null,
      is_active: updates.account_status === 'active',
    })
    .eq('id', profileId);
  if (profErr) throw new Error(profErr.message);

  const { error: drvErr } = await supabase
    .from('drivers')
    .update({
      driver_code: updates.driver_code,
      address: updates.address || null,
      license_number: updates.license_number || null,
      account_status: updates.account_status,
    })
    .eq('id', driverId);
  if (drvErr) throw new Error(drvErr.message);
}

export async function sendDriverPasswordReset(email: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    return;
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) throw new Error(error.message);
}

export async function deleteDriver(driverId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreview(PREVIEW_DRIVERS_KEY, DEFAULT_PREVIEW_DRIVERS);
    writePreview(
      PREVIEW_DRIVERS_KEY,
      current.filter((d) => d.id !== driverId)
    );
    return;
  }

  const { error } = await supabase.from('drivers').delete().eq('id', driverId);
  if (error) {
    if (error.message.includes('violates foreign key constraint')) {
      throw new Error(
        'Driver tidak dapat dihapus karena sudah memiliki riwayat pengiriman atau GPS. Silakan nonaktifkan akun driver sebagai gantinya.'
      );
    }
    throw new Error(error.message);
  }
}

/* ============================================================================
 * VEHICLES CRUD
 * ========================================================================== */
export interface VehicleInput {
  name: string;
  vehicle_type: VehicleType;
  plate_number: string;
  brand: string;
  model: string;
  color: string;
  year: number | null;
  status: VehicleStatus;
}

export async function listVehicles(companyId: string): Promise<Vehicle[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readPreview(PREVIEW_VEHICLES_KEY, DEFAULT_PREVIEW_VEHICLES);
  }
  const { data, error } = await supabase
    .from('vehicles')
    .select('*')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as Vehicle[];
}

export async function createVehicle(
  companyId: string,
  input: VehicleInput
): Promise<Vehicle> {
  if (!isSupabaseConfigured || !supabase) {
    const now = new Date().toISOString();
    const item: Vehicle = {
      id: `veh-${Date.now()}`,
      company_id: companyId,
      name: input.name,
      vehicle_type: input.vehicle_type,
      plate_number: input.plate_number.toUpperCase(),
      brand: input.brand || null,
      model: input.model || null,
      color: input.color || null,
      year: input.year,
      photo_url: null,
      status: input.status,
      created_at: now,
      updated_at: now,
    };
    const current = readPreview(PREVIEW_VEHICLES_KEY, DEFAULT_PREVIEW_VEHICLES);
    writePreview(PREVIEW_VEHICLES_KEY, [item, ...current]);
    return item;
  }

  if (!companyId) {
    throw new Error(
      'Data perusahaan (company_id) tidak ditemukan pada akun Anda. Silakan muat ulang atau login kembali.'
    );
  }

  const { data, error } = await supabase
    .from('vehicles')
    .insert({
      company_id: companyId,
      name: input.name.trim(),
      vehicle_type: input.vehicle_type,
      plate_number: input.plate_number.trim().toUpperCase(),
      brand: input.brand.trim() || null,
      model: input.model.trim() || null,
      color: input.color.trim() || null,
      year: input.year,
      status: input.status,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as Vehicle;
}

export async function updateVehicle(
  vehicleId: string,
  input: VehicleInput
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreview(PREVIEW_VEHICLES_KEY, DEFAULT_PREVIEW_VEHICLES);
    writePreview(
      PREVIEW_VEHICLES_KEY,
      current.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              ...input,
              plate_number: input.plate_number.toUpperCase(),
              updated_at: new Date().toISOString(),
            }
          : v
      )
    );
    return;
  }

  const { error } = await supabase
    .from('vehicles')
    .update({
      name: input.name,
      vehicle_type: input.vehicle_type,
      plate_number: input.plate_number.toUpperCase(),
      brand: input.brand || null,
      model: input.model || null,
      color: input.color || null,
      year: input.year,
      status: input.status,
    })
    .eq('id', vehicleId);

  if (error) throw new Error(error.message);
}

export async function deleteVehicle(vehicleId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreview(PREVIEW_VEHICLES_KEY, DEFAULT_PREVIEW_VEHICLES);
    writePreview(
      PREVIEW_VEHICLES_KEY,
      current.filter((v) => v.id !== vehicleId)
    );
    return;
  }

  const { error } = await supabase.from('vehicles').delete().eq('id', vehicleId);
  if (error) throw new Error(error.message);
}

/* ============================================================================
 * CUSTOMERS CRUD
 * ========================================================================== */
export interface CustomerInput {
  name: string;
  phone: string;
  email: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  notes: string;
}

export async function listCustomers(companyId: string): Promise<Customer[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readPreview(PREVIEW_CUSTOMERS_KEY, DEFAULT_PREVIEW_CUSTOMERS);
  }
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as Customer[];
}

export async function createCustomer(
  companyId: string,
  input: CustomerInput
): Promise<Customer> {
  if (!isSupabaseConfigured || !supabase) {
    const now = new Date().toISOString();
    const item: Customer = {
      id: `cust-${Date.now()}`,
      company_id: companyId,
      name: input.name,
      phone: input.phone,
      email: input.email || null,
      address: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
      notes: input.notes || null,
      created_at: now,
      updated_at: now,
    };
    const current = readPreview(PREVIEW_CUSTOMERS_KEY, DEFAULT_PREVIEW_CUSTOMERS);
    writePreview(PREVIEW_CUSTOMERS_KEY, [item, ...current]);
    return item;
  }

  if (!companyId) {
    throw new Error(
      'Data perusahaan (company_id) tidak ditemukan pada akun Anda. Silakan muat ulang atau login kembali.'
    );
  }

  const { data, error } = await supabase
    .from('customers')
    .insert({
      company_id: companyId,
      name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email.trim() || null,
      address: input.address.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      notes: input.notes.trim() || null,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as Customer;
}

export async function updateCustomer(
  customerId: string,
  input: CustomerInput
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreview(PREVIEW_CUSTOMERS_KEY, DEFAULT_PREVIEW_CUSTOMERS);
    writePreview(
      PREVIEW_CUSTOMERS_KEY,
      current.map((c) =>
        c.id === customerId
          ? { ...c, ...input, updated_at: new Date().toISOString() }
          : c
      )
    );
    return;
  }

  const { error } = await supabase
    .from('customers')
    .update({
      name: input.name,
      phone: input.phone,
      email: input.email || null,
      address: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
      notes: input.notes || null,
    })
    .eq('id', customerId);

  if (error) throw new Error(error.message);
}

export async function deleteCustomer(customerId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreview(PREVIEW_CUSTOMERS_KEY, DEFAULT_PREVIEW_CUSTOMERS);
    writePreview(
      PREVIEW_CUSTOMERS_KEY,
      current.filter((c) => c.id !== customerId)
    );
    return;
  }

  const { error } = await supabase.from('customers').delete().eq('id', customerId);
  if (error) throw new Error(error.message);
}
