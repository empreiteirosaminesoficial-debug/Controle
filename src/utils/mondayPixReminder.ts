import { MondayPixReminderConfig, ServiceRecord, StoreProfile, UserProfile, AppNotification } from '../types';
import { sendAppNotification, playMandaOPixAudio } from './notifications';
import { formatCurrency } from './formatters';

const STORAGE_KEY = 'samines_monday_pix_config';

export const DEFAULT_PIX_CONFIG: MondayPixReminderConfig = {
  enabled: true,
  timeHour: 9, // 09:00 AM
  timeMinute: 0,
  customMessage: 'Manda o Pix! 💸 Bom dia! Hoje é segunda-feira, dia de acerto e conferência dos serviços com o Empreiteiro Saminês.',
  pixKey: 'empreiteirosaminesoficial@gmail.com',
  pixKeyType: 'email',
  onlyPendingDebits: false,
  audioEnabled: false,
  lastSentDate: null,
};

export function loadMondayPixConfig(): MondayPixReminderConfig {
  if (typeof window === 'undefined') return DEFAULT_PIX_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PIX_CONFIG;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PIX_CONFIG, ...parsed };
  } catch {
    return DEFAULT_PIX_CONFIG;
  }
}

export function saveMondayPixConfig(config: MondayPixReminderConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.warn('Failed to save pix config:', e);
  }
}

/**
 * Checks if current local day is Monday (getDay() === 1)
 */
export function isTodayMonday(): boolean {
  const now = new Date();
  return now.getDay() === 1;
}

/**
 * Formats today's date as YYYY-MM-DD for deduplication
 */
export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Checks and triggers the automatic Monday reminder if:
 * 1. Enabled in config
 * 2. Today is Monday
 * 3. Has not been triggered yet today (checked via lastSentDate)
 */
export function checkAndTriggerMondayPixReminder({
  services,
  stores,
  user,
  config,
  onNewNotification,
  force = false,
}: {
  services: ServiceRecord[];
  stores: StoreProfile[];
  user: UserProfile | null;
  config: MondayPixReminderConfig;
  onNewNotification?: (n: AppNotification) => void;
  force?: boolean;
}): AppNotification | null {
  if (!user) return null;
  if (!config.enabled && !force) return null;

  const todayStr = getTodayDateString();
  const isMonday = isTodayMonday();

  if (!force) {
    if (!isMonday) return null;
    if (config.lastSentDate === todayStr) return null;
  }

  // Calculate client specific debt if logged in as client
  let clientDebt = 0;
  let targetName = 'Cliente';

  if (user?.role === 'client') {
    targetName = user.name || 'Cliente';
    const userDoc = (user.clientDocument || '').replace(/\D/g, '');
    const clientServices = services.filter(s => {
      const sDoc = (s.storeCnpj || '').replace(/\D/g, '');
      return userDoc ? sDoc === userDoc : true;
    });

    const totalCharged = clientServices.reduce((acc, s) => acc + (s.valueCharged || 0), 0);
    const totalPaid = clientServices.reduce((acc, s) => acc + (s.valuePaid || 0), 0);
    clientDebt = Math.max(0, totalCharged - totalPaid);

    if (config.onlyPendingDebits && clientDebt <= 0 && !force) {
      return null;
    }
  } else {
    // Admin context: check total pending across all stores
    const totalCharged = services.reduce((acc, s) => acc + (s.valueCharged || 0), 0);
    const totalPaid = services.reduce((acc, s) => acc + (s.valuePaid || 0), 0);
    clientDebt = Math.max(0, totalCharged - totalPaid);
  }

  // Compose notification body
  let notificationBody = config.customMessage;
  if (clientDebt > 0) {
    notificationBody += `\nSaldo pendente atual: ${formatCurrency(clientDebt)}.`;
  }
  if (config.pixKey && config.pixKey.trim()) {
    notificationBody += `\nChave PIX (${config.pixKeyType.toUpperCase()}): ${config.pixKey}`;
  }

  // Message-only notification (voice audio deleted per user preference)

  // 2. Send push notification & in-app alert
  const notif = sendAppNotification({
    title: '💸 Manda o Pix! • Lembrete de Segunda-feira',
    body: notificationBody,
    type: 'lembrete_pix',
    onNewNotification,
  });

  // 3. Mark as sent for today
  if (!force) {
    const updatedConfig = { ...config, lastSentDate: todayStr };
    saveMondayPixConfig(updatedConfig);
  }

  return notif;
}
