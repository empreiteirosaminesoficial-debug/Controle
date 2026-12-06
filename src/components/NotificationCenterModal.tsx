import React, { useState, useEffect } from 'react';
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
import { isTodayMonday } from '../utils/mondayPixReminder';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
  onNotificationClick: (notification: AppNotification) => void;
  pixConfig: MondayPixReminderConfig;
  onUpdatePixConfig: (config: MondayPixReminderConfig) => void;
  onTriggerManualPixReminder: (customMsg?: string) => void;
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
  onUpdatePixConfig,
  onTriggerManualPixReminder,
  userRole = 'admin',
}) => {
  const [activeTab, setActiveTab] = useState<'notifications' | 'pix_reminder'>('notifications');
  const [copiedPix, setCopiedPix] = useState(false);
  const [testSentFeedback, setTestSentFeedback] = useState(false);
  const [localPixConfig, setLocalPixConfig] = useState<MondayPixReminderConfig>(pixConfig);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    setLocalPixConfig(pixConfig);
  }, [pixConfig, isOpen]);

  if (!isOpen) return null;

  const todayIsMonday = isTodayMonday();

  const handleSaveConfig = () => {
    onUpdatePixConfig(localPixConfig);
    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
    }, 3000);
  };

  const handleTriggerPixPush = () => {
    onTriggerManualPixReminder();
    setTestSentFeedback(true);
    setTimeout(() => setTestSentFeedback(false), 3500);
  };

  const handleSendPixWhatsApp = () => {
    const text = `🔔 *Lembrete Oficial - Empreiteiro Saminês*\n\n` +
      `${localPixConfig.customMessage || 'É dia de acerto e conferência de serviços!'}\n\n` +
      `🔑 *Chave PIX:* ${localPixConfig.pixKey}\n` +
      (localPixConfig.beneficiaryName ? `👤 *Favorecido:* ${localPixConfig.beneficiaryName}\n` : '') +
      (localPixConfig.bankName ? `🏦 *Banco:* ${localPixConfig.bankName}\n\n` : '\n') +
      `Caso já tenha efetuado o pagamento, por favor envie o comprovante por aqui. Obrigado pela parceria! 🤝`;

    const encoded = encodeURIComponent(text);
    const phone = localPixConfig.whatsappDefaultPhone ? localPixConfig.whatsappDefaultPhone.replace(/\D/g, '') : '';
    const url = phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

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

          <button
            type="button"
            onClick={() => setActiveTab('pix_reminder')}
            className={`pb-2.5 px-3 font-semibold border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'pix_reminder'
                ? 'border-amber-500 text-amber-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            <span>Lembrete de Segunda (Manda o Pix)</span>
            <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.2 rounded-full">
              Automático
            </span>
          </button>
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">

          {activeTab === 'pix_reminder' ? (
            <div className="space-y-4">

              {/* Feature Highlight Card */}
              <div className="p-4 bg-linear-to-br from-amber-50 via-emerald-50/50 to-emerald-50 border border-amber-200/80 rounded-2xl shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center font-black shadow-xs">
                      💸
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">Lembrete Automático: "Manda o Pix!"</h4>
                      <p className="text-[11px] text-slate-500">Notificação push e áudio todas as segundas-feiras</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={localPixConfig.enabled}
                      onChange={(e) => {
                        const updated = { ...localPixConfig, enabled: e.target.checked };
                        setLocalPixConfig(updated);
                        onUpdatePixConfig(updated);
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                <p className="text-slate-600 text-[11px] leading-relaxed">
                  Toda segunda-feira de manhã, o sistema envia automaticamente um alerta push no celular e navegador do cliente e reproduz o áudio sonoro e falado:
                  <strong className="text-amber-900"> "Manda o Pix! É segunda-feira, dia de acerto e conferência com o Empreiteiro Saminês!"</strong>
                </p>

                {todayIsMonday && (
                  <div className="p-2.5 bg-emerald-100/70 border border-emerald-300 rounded-xl flex items-center gap-2 text-emerald-900 font-semibold">
                    <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Hoje é segunda-feira! O lembrete semanal está em vigor.</span>
                  </div>
                )}

                {/* Interactive Message, Push and WhatsApp Test Controls */}
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSendPixWhatsApp}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold rounded-xl flex items-center gap-2 shadow-xs transition cursor-pointer"
                    title="Enviar lembrete formatado diretamente no WhatsApp"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Enviar Lembrete pelo WhatsApp 📲</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTriggerPixPush}
                    className="px-3.5 py-2 bg-slate-700 hover:bg-slate-800 active:scale-98 text-white font-bold rounded-xl flex items-center gap-2 shadow-xs transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Enviar Mensagem Push de Teste 🚀</span>
                  </button>
                </div>

                {testSentFeedback && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-[11px] flex items-center gap-2 font-medium">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Lembrete disparado com sucesso no navegador e no celular!</span>
                  </div>
                )}
              </div>

              {/* Settings Configuration */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h5 className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Configurações do Lembrete</span>
                  </h5>
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-2xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{saveSuccess ? 'Salvo!' : 'Salvar'}</span>
                  </button>
                </div>

                {/* Chave PIX */}
                <div>
                  <label className="font-semibold text-slate-700 block mb-1 text-[11px]">
                    Chave PIX do Empreiteiro Saminês
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={localPixConfig.pixKey}
                      onChange={(e) => {
                        const updated = { ...localPixConfig, pixKey: e.target.value };
                        setLocalPixConfig(updated);
                        onUpdatePixConfig(updated);
                      }}
                      placeholder="Ex: empreiteirosaminesoficial@gmail.com ou CNPJ"
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:outline-hidden focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopyPixKey(localPixConfig.pixKey)}
                      className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-lg flex items-center gap-1 transition cursor-pointer"
                    >
                      {copiedPix ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedPix ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>
                </div>

                {/* Custom Message */}
                <div>
                  <label className="font-semibold text-slate-700 block mb-1 text-[11px]">
                    Mensagem da Notificação
                  </label>
                  <textarea
                    value={localPixConfig.customMessage}
                    onChange={(e) => {
                      const updated = { ...localPixConfig, customMessage: e.target.value };
                      setLocalPixConfig(updated);
                      onUpdatePixConfig(updated);
                    }}
                    rows={2}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-hidden focus:border-emerald-600 leading-relaxed"
                  />
                </div>

                {/* Options */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50/80 border border-emerald-200 rounded-xl text-emerald-900 text-[11px] font-medium">
                    <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Notificações entregues exclusivamente por <strong>mensagens</strong> (WhatsApp, Notificações Push e no Aplicativo) — sem avisos por voz.</span>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={localPixConfig.onlyPendingDebits}
                      onChange={(e) => {
                        const updated = { ...localPixConfig, onlyPendingDebits: e.target.checked };
                        setLocalPixConfig(updated);
                        onUpdatePixConfig(updated);
                      }}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Notificar prioritariamente clientes que possuem débitos pendentes</span>
                  </label>
                </div>

                {/* WhatsApp Quick Trigger Button in Settings */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleSendPixWhatsApp}
                    className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span>Abrir e Enviar Mensagem do PIX no WhatsApp</span>
                  </button>
                </div>

                {/* Bottom Action Bar inside Card */}
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  {saveSuccess ? (
                    <span className="text-xs text-emerald-700 font-bold flex items-center gap-1.5 animate-in fade-in">
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                      Configurações salvas com sucesso!
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Grave as modificações das notificações
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saveSuccess ? 'Configurações Salvas!' : 'Salvar Configurações'}</span>
                  </button>
                </div>
              </div>

            </div>
          ) : (
            <>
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
            </>
          )}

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
