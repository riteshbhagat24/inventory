'use client';
import * as React from 'react';
import { create } from 'zustand';
import { CheckCircle2, XCircle, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastKind = 'success' | 'error' | 'info';
interface Toast { id: string; kind: ToastKind; message: string; }

interface ToastStore {
  toasts: Toast[];
  push: (kind: ToastKind, message: string) => void;
  remove: (id: string) => void;
}

const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (kind, message) => {
    const id = Math.random().toString(36).slice(2);
    set((s) => ({ toasts: [...s.toasts, { id, kind, message }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4500);
  },
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (m: string) => useToastStore.getState().push('success', m),
  error: (m: string) => useToastStore.getState().push('error', m),
  info: (m: string) => useToastStore.getState().push('info', m),
};

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const remove = useToastStore((s) => s.remove);
  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="alert"
          onClick={() => remove(t.id)}
          className={cn(
            'flex items-start gap-3 rounded-lg border bg-card p-4 shadow-lg cursor-pointer transition-all',
            t.kind === 'success' && 'border-emerald-200 bg-emerald-50',
            t.kind === 'error' && 'border-red-200 bg-red-50',
            t.kind === 'info' && 'border-blue-200 bg-blue-50',
          )}
        >
          {t.kind === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />}
          {t.kind === 'error' && <XCircle className="h-5 w-5 text-red-600 shrink-0" />}
          {t.kind === 'info' && <Info className="h-5 w-5 text-blue-600 shrink-0" />}
          <p className="text-sm text-slate-800">{t.message}</p>
        </div>
      ))}
    </div>
  );
}
