import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Notification } from '@/types/database';

const PREVIEW_NOTIF_KEY = 'ldts_preview_notifications';

export type NotificationType =
  | 'trip_started'
  | 'goods_picked_up'
  | 'arrived'
  | 'completed'
  | 'driver_offline'
  | 'gps_stale'
  | 'long_stop'
  | 'route_deviation';

function readPreviewNotifs(): Notification[] {
  try {
    const raw = localStorage.getItem(PREVIEW_NOTIF_KEY);
    return raw ? (JSON.parse(raw) as Notification[]) : [];
  } catch {
    return [];
  }
}

function writePreviewNotifs(items: Notification[]): void {
  localStorage.setItem(PREVIEW_NOTIF_KEY, JSON.stringify(items.slice(0, 200)));
}

export async function listNotifications(
  companyId: string
): Promise<Notification[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readPreviewNotifs();
  }
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);
  return (data ?? []) as Notification[];
}

export async function createNotification(params: {
  companyId: string;
  recipientProfileId?: string | null;
  deliveryOrderId?: string | null;
  driverId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  dedupKey?: string;
}): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreviewNotifs();
    if (
      params.dedupKey &&
      current.some((n) => n.dedup_key === params.dedupKey)
    ) {
      return;
    }
    const item: Notification = {
      id: `notif-${Date.now()}`,
      company_id: params.companyId,
      recipient_profile_id: params.recipientProfileId ?? null,
      delivery_order_id: params.deliveryOrderId ?? null,
      driver_id: params.driverId ?? null,
      type: params.type,
      title: params.title,
      message: params.message,
      dedup_key: params.dedupKey ?? null,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    writePreviewNotifs([item, ...current]);
    return;
  }

  // Uses unique partial index (company_id, dedup_key) to avoid duplicate alerts
  await supabase.from('notifications').upsert(
    {
      company_id: params.companyId,
      recipient_profile_id: params.recipientProfileId ?? null,
      delivery_order_id: params.deliveryOrderId ?? null,
      driver_id: params.driverId ?? null,
      type: params.type,
      title: params.title,
      message: params.message,
      dedup_key: params.dedupKey ?? null,
    },
    { onConflict: 'company_id,dedup_key', ignoreDuplicates: true }
  );
}

export async function markNotificationRead(id: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreviewNotifs();
    writePreviewNotifs(
      current.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    return;
  }
  await supabase.from('notifications').update({ is_read: true }).eq('id', id);
}

export async function markAllNotificationsRead(
  companyId: string
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readPreviewNotifs();
    writePreviewNotifs(current.map((n) => ({ ...n, is_read: true })));
    return;
  }
  await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('company_id', companyId)
    .eq('is_read', false);
}
