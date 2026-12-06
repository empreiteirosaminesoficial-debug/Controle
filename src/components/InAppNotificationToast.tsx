import React from 'react';
import {
  Bell,
  CheckCircle2,
  DollarSign,
  X,
  Sparkles,
  ArrowRight,
  Receipt,
  CalendarClock,
  CalendarCheck,
} from 'lucide-react';
import { AppNotification } from '../types';

interface InAppNotificationToastProps {
  notification: AppNotification | null;
  onDismiss: () => void;
  onActionClick?: (notification: AppNotification) => void;
  onConfirmVisit?: (notification: AppNotification) => void;
}

export const InAppNotificationToast: React.FC<InAppNotificationToastProps> = ({
  notification,
  onDismiss,
  onActionClick,
  onConfirmVisit,
}) => {
  if (!notification) return null;

  const isVisitRequest = notification.type === 'solicitacao_visita';

  const getTypeConfig = () => {
    switch (notification.type) {
      case 'solicitacao_visita':
        return {
          icon: <CalendarClock className="w-7 h-7 text-amber-600" />,
          badgeText: 'Solicitação de visita',
          badgeClass: 'bg-amber-100 text-amber-800',
          description: 'Aguardando confirmação do ADM',
        };

      case 'pagamento':
        return {
          icon: <CheckCircle2 className="w-7 h-7 text-emerald-600" />,
          badgeText: 'Pagamento confirmado',
          badgeClass: 'bg-emerald-100 text-emerald-800',
          description: 'Notificação de pagamento',
        };

      case 'comprovante':
        return {
          icon: <Receipt className="w-7 h-7 text-sky-600" />,
          badgeText: 'Comprovante emitido',
          badgeClass: 'bg-sky-100 text-sky-800',
          description: 'Novo comprovante disponível',
        };

      case 'debito':
        return {
          icon: <DollarSign className="w-7 h-7 text-purple-600" />,
          badgeText: 'Débito de material / custo',
          badgeClass: 'bg-purple-100 text-purple-800',
          description: 'Notificação financeira',
        };

      case 'lembrete_pix':
        return {
          icon: <Sparkles className="w-7 h-7 text-amber-600" />,
          badgeText: 'Lembrete financeiro',
          badgeClass: 'bg-amber-100 text-amber-800',
          description: 'Lembrete de pagamento',
        };

      case 'novo_servico':
      default:
        return {
          icon: <Bell className="w-7 h-7 text-sky-600" />,
          badgeText: 'Novo serviço',
          badgeClass: 'bg-sky-100 text-sky-800',
          description: 'Nova notificação',
        };
    }
  };

  const config = getTypeConfig();

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4"
      role="presentation"
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-live="assertive"
        aria-labelledby="app-notification-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-in zoom-in-95 duration-200"
      >
        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50">
              {config.icon}
            </div>

            <div className="min-w-0 flex-1">
              <span
                className={`inline-flex rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ${config.badgeClass}`}
              >
                {config.badgeText}
              </span>

              <p className="mt-1 text-xs text-slate-400">
                {config.description}
              </p>
            </div>
          </div>

          <h2
            id="app-notification-title"
            className="text-lg font-extrabold leading-snug text-slate-900"
          >
            {notification.title}
          </h2>

          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
            {notification.body}
          </p>

          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
              Fechar
            </button>

            {onActionClick && (
              <button
                type="button"
                onClick={() => onActionClick(notification)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-sky-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-sky-800"
              >
                Visualizar na página
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            {isVisitRequest && onConfirmVisit && (
              <button
                type="button"
                onClick={() => onConfirmVisit(notification)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-700"
              >
                <CalendarCheck className="h-4 w-4" />
                Confirmar agendamento
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
