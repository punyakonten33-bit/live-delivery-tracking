import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Circle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/notificationService';
import type { Notification } from '@/types/database';

export const NotificationsPage: React.FC = () => {
  const { profile } = useAuth();
  const companyId = profile?.company_id ?? '';

  const [items, setItems] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const data = await listNotifications(companyId);
      setItems(data);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkAll = async () => {
    await markAllNotificationsRead(companyId);
    await load();
  };

  const handleMarkOne = async (id: string) => {
    await markNotificationRead(id);
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
  };

  const visible =
    filter === 'unread' ? items.filter((n) => !n.is_read) : items;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Pusat Notifikasi
          </h1>
          <p className="text-xs text-slate-500">
            Peringatan status perjalanan, GPS tidak diperbarui, berhenti lama, & penyelesaian tugas
          </p>
        </div>

        <button
          type="button"
          onClick={handleMarkAll}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <CheckCheck className="h-4 w-4 text-emerald-600" />
          Tandai Semua Dibaca
        </button>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
            filter === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 border border-slate-200'
          }`}
        >
          Semua ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
            filter === 'unread'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 border border-slate-200'
          }`}
        >
          Belum Dibaca ({items.filter((n) => !n.is_read).length})
        </button>
      </div>

      <div className="space-y-2.5">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
            Memuat notifikasi...
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <Bell className="mx-auto mb-2 h-7 w-7 text-slate-400" />
            <div className="text-sm font-bold text-slate-800">
              Tidak Ada Notifikasi
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Notifikasi operasional real-time akan muncul di sini tanpa duplikasi berulang.
            </p>
          </div>
        ) : (
          visible.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleMarkOne(n.id)}
              className={`flex w-full items-start justify-between gap-3 rounded-2xl border p-4 text-left transition ${
                n.is_read
                  ? 'border-slate-200 bg-white'
                  : 'border-blue-200 bg-blue-50/50'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.is_read && (
                    <Circle className="h-2.5 w-2.5 fill-blue-600 text-blue-600" />
                  )}
                  <span className="text-xs font-extrabold text-slate-900">
                    {n.title}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{n.message}</p>
                <div className="text-[10.5px] text-slate-400">
                  {new Date(n.created_at).toLocaleString('id-ID')}
                </div>
              </div>
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                {n.type}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
