import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  DeliveryAssignment,
  DeliveryEvent,
  DeliveryOrder,
  DeliveryProof,
  DeliveryStatus,
} from '@/types/database';

const PREVIEW_ORDERS_KEY = 'ldts_preview_orders';
const PREVIEW_EVENTS_KEY = 'ldts_preview_events';
const PREVIEW_PROOFS_KEY = 'ldts_preview_proofs';

export const DELIVERY_STATUS_META: Record<
  DeliveryStatus,
  { label: string; badge: string }
> = {
  pending_assignment: {
    label: 'Menunggu Penugasan',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  waiting_driver: {
    label: 'Menunggu Driver',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  assigned: {
    label: 'Ditugaskan',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  heading_to_pickup: {
    label: 'Menuju Pengambilan',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  picked_up: {
    label: 'Barang Diambil',
    badge: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  },
  in_transit: {
    label: 'Dalam Perjalanan',
    badge: 'bg-blue-600 text-white border-blue-600',
  },
  arrived: {
    label: 'Tiba di Tujuan',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  completed: {
    label: 'Selesai',
    badge: 'bg-emerald-600 text-white border-emerald-600',
  },
  failed: {
    label: 'Gagal',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  cancelled: {
    label: 'Dibatalkan',
    badge: 'bg-slate-200 text-slate-600 border-slate-300',
  },
};

export const ALLOWED_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  pending_assignment: ['waiting_driver', 'assigned', 'cancelled'],
  waiting_driver: ['assigned', 'heading_to_pickup', 'cancelled'],
  assigned: ['heading_to_pickup', 'cancelled'],
  heading_to_pickup: ['picked_up', 'failed', 'cancelled'],
  picked_up: ['in_transit', 'failed'],
  in_transit: ['arrived', 'failed'],
  arrived: ['completed', 'failed'],
  completed: [],
  failed: [],
  cancelled: [],
};

export function validateStatusTransition(
  current: DeliveryStatus,
  next: DeliveryStatus
): void {
  const allowed = ALLOWED_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new Error(
      `Perubahan status tidak valid: "${DELIVERY_STATUS_META[current].label}" tidak dapat diubah ke "${DELIVERY_STATUS_META[next].label}".`
    );
  }
}

function readLocal<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, items: T[]): void {
  localStorage.setItem(key, JSON.stringify(items));
}

function generatePreviewOrderNumber(existingCount: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `DLV-${y}${m}${d}-${String(existingCount + 1).padStart(4, '0')}`;
}

export interface CreateDeliveryInput {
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
  delivery_notes: string;
  driver_id?: string;
  vehicle_id?: string;
}

export async function listDeliveryOrders(
  companyId: string
): Promise<DeliveryOrder[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<DeliveryOrder>(PREVIEW_ORDERS_KEY, []);
  }

  const { data, error } = await supabase
    .from('delivery_orders')
    .select(
      `
      *,
      assignments:delivery_assignments(
        *,
        driver:drivers(*, profile:profiles(*)),
        vehicle:vehicles(*)
      )
    `
    )
    .eq('company_id', companyId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const assignments = (row.assignments ?? []) as DeliveryAssignment[];
    const active = assignments.find((a) => a.is_active) ?? null;
    return {
      ...(row as DeliveryOrder),
      active_assignment: active,
    };
  });
}

export async function listDriverAssignedOrders(
  companyId: string,
  profileId: string
): Promise<{ driverId: string | null; orders: DeliveryOrder[] }> {
  if (!isSupabaseConfigured || !supabase) {
    const all = readLocal<DeliveryOrder>(PREVIEW_ORDERS_KEY, []);
    const mine = all.filter(
      (o) =>
        o.active_assignment?.driver?.profile_id === profileId ||
        o.active_assignment?.driver_id === 'drv-prev-1'
    );
    return { driverId: 'drv-prev-1', orders: mine };
  }

  const { data: driverRow } = await supabase
    .from('drivers')
    .select('id')
    .eq('profile_id', profileId)
    .single();

  if (!driverRow) return { driverId: null, orders: [] };

  const all = await listDeliveryOrders(companyId);
  const mine = all.filter(
    (o) => o.active_assignment?.driver_id === driverRow.id
  );
  return { driverId: driverRow.id, orders: mine };
}

export async function createDeliveryOrder(
  companyId: string,
  actorId: string,
  input: CreateDeliveryInput
): Promise<DeliveryOrder> {
  const hasAssignment = Boolean(input.driver_id && input.vehicle_id);
  const initialStatus: DeliveryStatus = hasAssignment
    ? 'assigned'
    : 'pending_assignment';

  if (!isSupabaseConfigured || !supabase) {
    const current = readLocal<DeliveryOrder>(PREVIEW_ORDERS_KEY, []);
    const now = new Date().toISOString();
    const orderId = `ord-${Date.now()}`;
    const orderNumber = generatePreviewOrderNumber(current.length);

    let activeAssignment: DeliveryAssignment | null = null;
    if (hasAssignment && input.driver_id && input.vehicle_id) {
      activeAssignment = {
        id: `asg-${Date.now()}`,
        company_id: companyId,
        delivery_order_id: orderId,
        driver_id: input.driver_id,
        vehicle_id: input.vehicle_id,
        assigned_by: actorId,
        is_active: true,
        assigned_at: now,
        unassigned_at: null,
        reassignment_reason: null,
      };
    }

    const order: DeliveryOrder = {
      id: orderId,
      company_id: companyId,
      order_number: orderNumber,
      customer_id: input.customer_id,
      customer_name: input.customer_name,
      customer_phone: input.customer_phone,
      pickup_address: input.pickup_address,
      pickup_lat: input.pickup_lat,
      pickup_lng: input.pickup_lng,
      destination_address: input.destination_address,
      destination_lat: input.destination_lat,
      destination_lng: input.destination_lng,
      item_name: input.item_name,
      item_quantity: input.item_quantity,
      delivery_notes: input.delivery_notes || null,
      scheduled_at: null,
      estimated_arrival_at: null,
      started_at: null,
      completed_at: null,
      status: initialStatus,
      created_by: actorId,
      created_at: now,
      updated_at: now,
      active_assignment: activeAssignment,
    };

    writeLocal(PREVIEW_ORDERS_KEY, [order, ...current]);
    const events = readLocal<DeliveryEvent>(PREVIEW_EVENTS_KEY, []);
    writeLocal(PREVIEW_EVENTS_KEY, [
      ...events,
      {
        id: `evt-${Date.now()}`,
        company_id: companyId,
        delivery_order_id: orderId,
        actor_id: actorId,
        event_type: 'CREATED',
        previous_status: null,
        new_status: initialStatus,
        notes: hasAssignment
          ? 'Pengiriman dibuat dan langsung ditugaskan ke driver.'
          : 'Pengiriman dibuat (menunggu penugasan).',
        latitude: null,
        longitude: null,
        created_at: now,
      },
    ]);
    return order;
  }

  const { data: orderNumber, error: numErr } = await supabase.rpc(
    'generate_order_number',
    { p_company_id: companyId }
  );
  if (numErr) throw new Error(numErr.message);

  const { data: order, error: ordErr } = await supabase
    .from('delivery_orders')
    .insert({
      company_id: companyId,
      order_number: orderNumber,
      customer_id: input.customer_id,
      customer_name: input.customer_name,
      customer_phone: input.customer_phone,
      pickup_address: input.pickup_address,
      pickup_lat: input.pickup_lat,
      pickup_lng: input.pickup_lng,
      destination_address: input.destination_address,
      destination_lat: input.destination_lat,
      destination_lng: input.destination_lng,
      item_name: input.item_name,
      item_quantity: input.item_quantity,
      delivery_notes: input.delivery_notes || null,
      status: initialStatus,
      created_by: actorId,
    })
    .select('*')
    .single();

  if (ordErr) throw new Error(ordErr.message);

  if (hasAssignment && input.driver_id && input.vehicle_id) {
    await assignDriverToOrder(
      companyId,
      order.id,
      input.driver_id,
      input.vehicle_id,
      actorId
    );
  } else {
    await supabase.from('delivery_events').insert({
      company_id: companyId,
      delivery_order_id: order.id,
      actor_id: actorId,
      event_type: 'CREATED',
      previous_status: null,
      new_status: initialStatus,
      notes: 'Pengiriman dibuat.',
    });
  }

  return order as DeliveryOrder;
}

export async function assignDriverToOrder(
  companyId: string,
  orderId: string,
  driverId: string,
  vehicleId: string,
  actorId: string,
  reassignmentReason?: string
): Promise<void> {
  const now = new Date().toISOString();

  if (!isSupabaseConfigured || !supabase) {
    const orders = readLocal<DeliveryOrder>(PREVIEW_ORDERS_KEY, []);
    const updated = orders.map((o) => {
      if (o.id !== orderId) return o;
      const nextStatus: DeliveryStatus =
        o.status === 'pending_assignment' || o.status === 'waiting_driver'
          ? 'assigned'
          : o.status;
      return {
        ...o,
        status: nextStatus,
        updated_at: now,
        active_assignment: {
          id: `asg-${Date.now()}`,
          company_id: companyId,
          delivery_order_id: orderId,
          driver_id: driverId,
          vehicle_id: vehicleId,
          assigned_by: actorId,
          is_active: true,
          assigned_at: now,
          unassigned_at: null,
          reassignment_reason: reassignmentReason || null,
        },
      };
    });
    writeLocal(PREVIEW_ORDERS_KEY, updated);
    const events = readLocal<DeliveryEvent>(PREVIEW_EVENTS_KEY, []);
    writeLocal(PREVIEW_EVENTS_KEY, [
      ...events,
      {
        id: `evt-${Date.now()}`,
        company_id: companyId,
        delivery_order_id: orderId,
        actor_id: actorId,
        event_type: reassignmentReason ? 'REASSIGNED' : 'ASSIGNED',
        previous_status: null,
        new_status: 'assigned',
        notes: reassignmentReason
          ? `Pengalihan driver: ${reassignmentReason}`
          : 'Driver dan kendaraan ditugaskan.',
        latitude: null,
        longitude: null,
        created_at: now,
      },
    ]);
    return;
  }

  // Deactivate previous active assignment if reassigning
  await supabase
    .from('delivery_assignments')
    .update({
      is_active: false,
      unassigned_at: now,
      reassignment_reason: reassignmentReason || 'Reassigned',
    })
    .eq('delivery_order_id', orderId)
    .eq('is_active', true);

  const { error: asgErr } = await supabase.from('delivery_assignments').insert({
    company_id: companyId,
    delivery_order_id: orderId,
    driver_id: driverId,
    vehicle_id: vehicleId,
    assigned_by: actorId,
    is_active: true,
  });
  if (asgErr) throw new Error(asgErr.message);

  await supabase
    .from('delivery_orders')
    .update({ status: 'assigned' })
    .eq('id', orderId)
    .in('status', ['pending_assignment', 'waiting_driver']);

  await supabase.from('delivery_events').insert({
    company_id: companyId,
    delivery_order_id: orderId,
    actor_id: actorId,
    event_type: reassignmentReason ? 'REASSIGNED' : 'ASSIGNED',
    new_status: 'assigned',
    notes: reassignmentReason
      ? `Pengalihan tugas: ${reassignmentReason}`
      : 'Driver & kendaraan ditugaskan.',
  });
}

export async function updateDeliveryStatus(
  companyId: string,
  order: DeliveryOrder,
  nextStatus: DeliveryStatus,
  actorId: string,
  notes?: string
): Promise<void> {
  validateStatusTransition(order.status, nextStatus);
  const now = new Date().toISOString();

  const patch: Partial<DeliveryOrder> = {
    status: nextStatus,
    updated_at: now,
  };
  if (nextStatus === 'heading_to_pickup' || nextStatus === 'in_transit') {
    if (!order.started_at) patch.started_at = now;
  }
  if (nextStatus === 'completed') {
    patch.completed_at = now;
  }

  if (!isSupabaseConfigured || !supabase) {
    const orders = readLocal<DeliveryOrder>(PREVIEW_ORDERS_KEY, []);
    writeLocal(
      PREVIEW_ORDERS_KEY,
      orders.map((o) => (o.id === order.id ? { ...o, ...patch } : o))
    );
    const events = readLocal<DeliveryEvent>(PREVIEW_EVENTS_KEY, []);
    writeLocal(PREVIEW_EVENTS_KEY, [
      ...events,
      {
        id: `evt-${Date.now()}`,
        company_id: companyId,
        delivery_order_id: order.id,
        actor_id: actorId,
        event_type: 'STATUS_CHANGED',
        previous_status: order.status,
        new_status: nextStatus,
        notes: notes || null,
        latitude: null,
        longitude: null,
        created_at: now,
      },
    ]);
    return;
  }

  const { error } = await supabase
    .from('delivery_orders')
    .update({
      status: nextStatus,
      started_at: patch.started_at,
      completed_at: patch.completed_at,
    })
    .eq('id', order.id);

  if (error) throw new Error(error.message);

  await supabase.from('delivery_events').insert({
    company_id: companyId,
    delivery_order_id: order.id,
    actor_id: actorId,
    event_type: 'STATUS_CHANGED',
    previous_status: order.status,
    new_status: nextStatus,
    notes: notes || null,
  });
}

export async function completeDeliveryWithProof(
  companyId: string,
  order: DeliveryOrder,
  driverId: string,
  actorId: string,
  photoFile: File,
  recipientName: string,
  notes: string
): Promise<void> {
  validateStatusTransition(order.status, 'completed');
  const now = new Date().toISOString();

  if (!isSupabaseConfigured || !supabase) {
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve) => {
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(photoFile);
    });

    const proofs = readLocal<DeliveryProof>(PREVIEW_PROOFS_KEY, []);
    writeLocal(PREVIEW_PROOFS_KEY, [
      ...proofs,
      {
        id: `prf-${Date.now()}`,
        company_id: companyId,
        delivery_order_id: order.id,
        driver_id: driverId,
        photo_url: dataUrl,
        recipient_name: recipientName || null,
        notes: notes || null,
        captured_at: now,
      },
    ]);

    await updateDeliveryStatus(
      companyId,
      order,
      'completed',
      actorId,
      `Diterima oleh ${recipientName || 'Penerima'}`
    );
    return;
  }

  const ext = photoFile.name.split('.').pop() || 'jpg';
  const filePath = `${companyId}/${order.id}-${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('delivery-proofs')
    .upload(filePath, photoFile, { upsert: true });

  if (uploadErr) throw new Error(uploadErr.message);

  const { data: pub } = supabase.storage
    .from('delivery-proofs')
    .getPublicUrl(filePath);

  const { error: proofErr } = await supabase.from('delivery_proofs').insert({
    company_id: companyId,
    delivery_order_id: order.id,
    driver_id: driverId,
    photo_url: pub.publicUrl,
    recipient_name: recipientName || null,
    notes: notes || null,
  });

  if (proofErr) throw new Error(proofErr.message);

  await updateDeliveryStatus(
    companyId,
    order,
    'completed',
    actorId,
    `Diterima oleh ${recipientName || 'Penerima'}`
  );
}

export async function getDeliveryTimeline(
  orderId: string
): Promise<{ events: DeliveryEvent[]; proofs: DeliveryProof[] }> {
  if (!isSupabaseConfigured || !supabase) {
    const events = readLocal<DeliveryEvent>(PREVIEW_EVENTS_KEY, []).filter(
      (e) => e.delivery_order_id === orderId
    );
    const proofs = readLocal<DeliveryProof>(PREVIEW_PROOFS_KEY, []).filter(
      (p) => p.delivery_order_id === orderId
    );
    return { events, proofs };
  }

  const [{ data: events }, { data: proofs }] = await Promise.all([
    supabase
      .from('delivery_events')
      .select('*')
      .eq('delivery_order_id', orderId)
      .order('created_at', { ascending: true }),
    supabase
      .from('delivery_proofs')
      .select('*')
      .eq('delivery_order_id', orderId),
  ]);

  return {
    events: (events ?? []) as DeliveryEvent[],
    proofs: (proofs ?? []) as DeliveryProof[],
  };
}
