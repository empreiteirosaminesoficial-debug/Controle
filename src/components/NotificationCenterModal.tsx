import React, { useState } from 'react';
import {
  X,
  Bell,
  Check,
  Trash2,
  CheckCircle,
  Receipt,
  Layers,
  Coins,
  Send,
  Copy,
  Clock,
  CalendarClock,
  Sparkles,
  Info,
  Save,
  MessageCircle
} from 'lucide-react';
import { AppNotification, MondayPixReminderConfig } from '../types';
import { formatRelativeTime } from '../utils/formatters';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
  onNotificationClick: (notification: AppNotification) => void;
  pixConfig: MondayPixReminderConfig;
  userRole?: string;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  notifications,
  onMarkAllAsRead,
  onClearAll,
  onNotificationClick,
  pixConfig,
  userRole = 'admin',
}) => {
  const [copiedPix, setCopiedPix] = useState(false);

  if (!isOpen) return null;

  const handleCopyPixKey = (key: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(key);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2000);
    }
  };

  const getIconForType = (type: AppNotification['type']) => {
    switch (type) {
      case 'lembrete_pix':
        return <Coins className="w-4 h-4 text-amber-500" />;
      case 'novo_servico':
        return <Layers className="w-4 h-4 text-sky-600" />;
      case 'debito':
        return <Receipt className="w-4 h-4 text-rose-600" />;
      case 'pagamento':
        return <CheckCircle className="w-4 h-4 text-emerald-600" />;
      case 'comprovante':
        return <Receipt className="w-4 h-4 text-emerald-600" />;
      case 'solicitacao_visita':
        return <CalendarClock className="w-4 h-4 text-indigo-600" />;
      default:
        return <Bell className="w-4 h-4 text-amber-600" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Central de Notificações & Lembretes</h3>
              <p className="text-xs text-slate-500">Alertas push em tempo real & Lembrete de Segunda-feira</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="btn-header-save-alteracoes"
              onClick={handleSaveConfig}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-2xs cursor-pointer"
              title="Salvar todas as alterações"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saveSuccess ? 'Salvo!' : 'Salvar Alterações'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`pb-2.5 px-3 font-semibold border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'notifications'
                ? 'border-emerald-600 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Notificações</span>
            {notifications.filter(n => !n.read).length > 0 && (
              <span className="bg-emerald-600 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                {notifications.filter(n => !n.read).length}
              </span>
            )}
          </button>

        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">

          {<>
              {/* Controls */}
              <div className="flex items-center justify-between pt-1">
                <span className="font-bold text-slate-800 text-xs">
                  Histórico de Notificações ({notifications.length})
                </span>
                <div className="flex items-center gap-2">
                  {notifications.some(n => !n.read) && (
                    <button
                      type="button"
                      onClick={onMarkAllAsRead}
                      className="text-sky-600 hover:text-sky-700 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Marcar lidas</span>
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearAll}
                      className="text-slate-400 hover:text-rose-600 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Limpar</span>
                    </button>
                  )}
                </div>
              </div>

              {/* List of Notifications */}
              {notifications.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-400">
                  <Bell className="w-8 h-8 mx-auto text-slate-300 stroke-1 mb-1" />
                  <p className="font-medium text-slate-600">Nenhuma notificação registrada ainda.</p>
                  <p className="text-slate-400 text-[11px] mt-0.5">Os alertas e lembretes aparecerão aqui automaticamente.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {notifications.map((n, idx) => {
                    const isPix = n.type === 'lembrete_pix';
                    return (
                      <div
                        key={`${n.id}_${idx}`}
                        onClick={() => onNotificationClick(n)}
                        className={`p-3 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                          isPix
                            ? (n.read ? 'bg-amber-50/40 border-amber-200' : 'bg-amber-50/80 border-amber-300 shadow-xs')
                            : (n.read
                                ? 'bg-white border-slate-200 hover:bg-slate-50 opacity-80'
                                : 'bg-sky-50/40 border-sky-200 hover:bg-sky-50/80')
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${
                          isPix ? 'bg-amber-500 text-white' : 'bg-white border border-slate-200'
                        }`}>
                          {getIconForType(n.type)}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className="font-bold text-slate-900 text-xs truncate flex items-center gap-1.5">
                              <span>{n.title}</span>
                              {isPix && (
                                <span className="bg-amber-200/80 text-amber-900 text-[9px] font-extrabold px-1.5 py-0.2 rounded-full uppercase">
                                  PIX
                                </span>
                              )}
                            </h4>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {formatRelativeTime(n.timestamp)}
                            </span>
                          </div>
                          <p className="text-slate-600 text-[11px] mt-0.5 leading-relaxed whitespace-pre-line">{n.body}</p>

                          {/* Quick Actions for PIX Reminder */}
                          {isPix && pixConfig.pixKey && (
                            <div className="flex items-center gap-2 mt-2 pt-1 border-t border-amber-200/60" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleCopyPixKey(pixConfig.pixKey)}
                                className="px-2 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-slate-800 text-[10px] font-semibold rounded flex items-center gap-1 transition cursor-pointer"
                              >
                                <Copy className="w-3 h-3 text-amber-600" />
                                <span>Copiar Chave PIX</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>}

        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Notificações push integradas com áudio nativo</span>
            {saveSuccess && (
              <span className="ml-2 px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-md flex items-center gap-1 animate-in fade-in">
                <Check className="w-3 h-3 text-emerald-600" />
                Alterações salvas com sucesso!
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              id="btn-save-alteracoes"
              onClick={handleSaveConfig}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold rounded-lg shadow-sm shadow-emerald-600/20 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saveSuccess ? 'Alterações Salvas!' : 'Salvar Alterações'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
