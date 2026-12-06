import React from 'react';
import { Bell, Check, X } from 'lucide-react';
import { AppNotification } from '../types';
import { formatRelativeTime } from '../utils/formatters';

interface ClientNotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkAllAsRead: () => void;
}

export const ClientNotificationCenterModal: React.FC<ClientNotificationCenterModalProps> = ({
  isOpen, onClose, notifications, onMarkAllAsRead,
}) => {
  if (!isOpen) return null;
  const unreadCount = notifications.filter((item) => !item.read).length;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4">
      <section className="w-full max-w-lg max-h-[88vh] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700"><Bell className="h-4 w-4" /></span>
            <div><h2 className="text-sm font-extrabold text-slate-900">Minhas notificações</h2><p className="text-[11px] text-slate-500">Atualizações dos seus estabelecimentos</p></div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar notificações" className="rounded-lg p-2 text-slate-500 hover:bg-slate-200"><X className="h-4 w-4" /></button>
        </header>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <span className="text-xs font-semibold text-slate-600">{notifications.length} aviso(s) no histórico</span>
          {unreadCount > 0 && <button type="button" onClick={onMarkAllAsRead} className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900"><Check className="h-3.5 w-3.5" />Marcar todas como lidas</button>}
        </div>
        <div className="overflow-y-auto p-4 space-y-2">
          {notifications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center"><Bell className="mx-auto mb-2 h-7 w-7 text-slate-300" /><p className="text-xs font-semibold text-slate-600">Nenhuma notificação recebida.</p><p className="mt-1 text-[11px] text-slate-400">As atualizações dos seus serviços, visitas e obras aparecerão aqui.</p></div>
          ) : notifications.map((item) => (
            <article key={item.id} className={`rounded-xl border p-3 ${item.read ? 'border-slate-200 bg-white opacity-80' : 'border-sky-200 bg-sky-50/70'}`}>
              <div className="flex items-start justify-between gap-3"><h3 className="text-xs font-extrabold text-slate-900">{item.title}</h3><time className="shrink-0 text-[10px] text-slate-400">{formatRelativeTime(item.timestamp)}</time></div>
              <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-slate-600">{item.body}</p>
              {!item.read && <span className="mt-2 inline-block rounded-full bg-sky-100 px-2 py-0.5 text-[9px] font-extrabold uppercase text-sky-800">Nova</span>}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
