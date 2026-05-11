'use client';
import { useEffect, useState } from 'react';
import { Bell, Check } from 'lucide-react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Notification } from '@/lib/types';
import { cn } from '@/lib/utils';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);

  async function refresh() {
    try {
      const [list, count] = await Promise.all([
        api.get<Notification[]>('/notifications'),
        api.get<{ count: number }>('/notifications/unread-count'),
      ]);
      setNotes(list.data);
      setUnread(count.data.count);
    } catch {/* ignore */}
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 30_000);
    return () => clearInterval(t);
  }, []);

  async function markAll() {
    try { await api.patch('/notifications/read-all'); refresh(); } catch {}
  }
  async function markOne(id: string) {
    try { await api.patch(`/notifications/${id}/read`); refresh(); } catch {}
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative h-9 w-9 rounded-md hover:bg-slate-100 flex items-center justify-center"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4 text-slate-600" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-red-500 text-white text-[10px] font-semibold flex items-center justify-center">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-50 w-80 max-h-[70vh] overflow-y-auto rounded-md border bg-white shadow-lg">
            <div className="flex items-center justify-between px-3 py-2 border-b">
              <span className="font-semibold text-sm">Notifications</span>
              <button onClick={markAll} className="text-xs text-primary hover:underline flex items-center gap-1">
                <Check className="h-3 w-3" /> Mark all read
              </button>
            </div>
            {notes.length === 0
              ? <div className="text-center text-xs text-slate-500 py-8">You're all caught up.</div>
              : (
                <ul className="divide-y">
                  {notes.map((n) => (
                    <li
                      key={n.id}
                      className={cn('p-3 hover:bg-slate-50', !n.isRead && 'bg-blue-50/40')}
                      onClick={() => markOne(n.id)}
                    >
                      <Link href={n.link ?? '#'} onClick={() => setOpen(false)}>
                        <div className="text-sm font-medium text-slate-900">{n.title}</div>
                        {n.body && <div className="text-xs text-slate-600 mt-0.5">{n.body}</div>}
                        <div className="text-[10px] text-slate-400 mt-1">{new Date(n.createdAt).toLocaleString()}</div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </>
      )}
    </div>
  );
}
