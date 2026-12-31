import React, { useState, useEffect, useMemo, useRef } from 'react';
import { onFirebaseAuthStateChanged, auth, db } from './lib/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { processGoogleAuthUser, executeGoogleLogout } from './utils/googleAuthService';
import { checkCurrentDevice, registerCurrentDevice } from './utils/deviceAuthorizationClient';
import {
  PlusCircle,
  Building2,
  Search,
  Calendar,
  FileSpreadsheet,
  Layers,
  ShieldCheck,
  Smartphone,
  AlertCircle,
  TrendingUp,
  Receipt,
  CheckCircle2,
  Filter,
  Cloud,
  RefreshCw,
  WifiOff,
  Users,
  HardHat,
  CalendarClock,
  Wrench,
  ArrowRight,
  ChevronRight,
  Eye,
  Briefcase,
  LayoutGrid,
  List,
  CalendarDays,
  CreditCard,
  ClipboardList
} from 'lucide-react';
import confetti from 'canvas-confetti';

import {
  AppNotification,
  AppPage,
  FinancialSummary,
  GeneratedReceipt,
  PaymentInstallment,
  MondayPixReminderConfig,
  ObraRecord,
  PaymentMethod,
  PaymentStatus,
  ServicePhoto,
  ServiceRecord,
  StoreProfile,
  SyncLogEntry,
  SyncSettings,
  SyncStatus,
  UserProfile,
  VisitaRecord,
  MaterialPurchaseRecord,
  FinanceSettings,
  FinancialPaymentRecord,
  PaymentAllocationRecord
} from './types';
import {
  loadNotifications,
  loadServices,
  loadStores,
  saveNotifications,
  saveServices,
  saveStores,
  saveUser,
  logoutUser,
  syncStoresWithUserProfiles,
  loadObras,
  saveObras,
  loadVisitas,
  saveVisitas
} from './utils/storage';
import {
  getNotificationPermission,
  playAppNotificationSound,
  requestNotificationPermission,
  triggerMobileAndBrowserNotification
} from './utils/notifications';
import {
  addSyncLog,
  broadcastDataChange,
  createAutoBackupSnapshot,
  loadSyncLogs,
  loadSyncSettings,
  saveSyncSettings,
  subscribeCrossTabSync
} from './utils/sync';
import { formatCurrency } from './utils/formatters';
import { formatDocument, cleanDocument } from './utils/cnpj';
import {
  loadMondayPixConfig,
  DEFAULT_PIX_CONFIG,
  saveMondayPixConfig,
} from './utils/mondayPixReminder';
import {
  syncWithCloudDatabase,
  saveCloudNotification,
  deleteCloudNotification,
  listenCloudNotifications,
  saveCloudService,
  saveCloudServicePublicNotaFiscalTotal,
  deleteCloudService,
  listenCloudServices,
  saveCloudStore,
  deleteCloudStore,
  listenCloudStores,
  listenCloudUserProfiles,
  saveCloudObra,
  deleteCloudObra,
  listenCloudObras,
  saveCloudVisita,
  deleteCloudVisita,
  listenCloudVisitas,
  listenClientVisitas,
  fetchCloudUserProfileByEmail,
  fetchAuthorizedClientData,
  listenClientAccessChanges,
  listenClientNotifications,
  listenClientServices,
  listenClientObras,
  fetchCloudMaterialPurchases,
  fetchCloudFinancialPayments,
  loadCloudFinanceSettings,
  saveCloudFinancialPayment,
  saveCloudFinancialPayments,
  saveCloudFinanceSettings
} from './utils/cloudDatabase';
import {
  allocateLaborPayment,
  allocateMaterialPayment,
  allocateBatchPayment,
  calculateServiceFinancialBalance,
  calculateMaterialPurchaseBalance
} from './utils/financeCalculations';

// Components
import { Navbar } from './components/Navbar';
import { AppNavigation } from './components/AppNavigation';
import { DashboardKPIs } from './components/DashboardKPIs';
import { BatchPaymentsPanel } from './components/BatchPaymentsPanel';
import { PaymentHistoryPanel } from './components/PaymentHistoryPanel';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { ServicesTable } from './components/ServicesTable';
import { ServiceModal } from './components/ServiceModal';
import { QuickDebitModal } from './components/QuickDebitModal';
import { QuickPaymentModal } from './components/QuickPaymentModal';
import { StoreModal } from './components/StoreModal';
import { PhotoGalleryModal } from './components/PhotoGalleryModal';
import { GoogleAuthModal } from './components/GoogleAuthModal';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { ClientNotificationCenterModal } from './components/ClientNotificationCenterModal';
import { InAppNotificationToast } from './components/InAppNotificationToast';
import { AutoSyncModal } from './components/AutoSyncModal';
import { FirebaseBackupScheduleModal } from './components/FirebaseBackupScheduleModal';
import { DashboardBackupScheduleCard } from './components/DashboardBackupScheduleCard';
import { ClientGoogleDriveBackupCard } from './components/ClientGoogleDriveBackupCard';
import { InstallBanner } from './components/pwa/install-banner';
import { GenerateReceiptModal } from './components/GenerateReceiptModal';
import { AuthGate } from './components/AuthGate';
import { ContratoCompartilhadoPage } from './components/pages/ContratoCompartilhadoPage';
import { getOverduePendingSummary, isServiceOverduePending } from './utils/pendingReminder';
import { checkAndTriggerDailyBackupReminder } from './utils/dailyBackupReminder';
import { createClientReceiptNotification, generateReceiptNumber, saveNewGeneratedReceipt, loadGeneratedReceipts } from './utils/receiptGenerator';
import {
  checkShouldRunScheduledBackup,
  executeScheduledFirebaseBackup,
  loadScheduledBackupConfig
} from './utils/backupScheduler';

// Dedicated Page Components
const ObrasPage = React.lazy(() => import('./components/pages/ObrasPage').then((m) => ({ default: m.ObrasPage })));
const VisitasPage = React.lazy(() => import('./components/pages/VisitasPage').then((m) => ({ default: m.VisitasPage })));
const ClientesPage = React.lazy(() => import('./components/pages/ClientesPage').then((m) => ({ default: m.ClientesPage })));
const ComprovantesPage = React.lazy(() => import('./components/pages/ComprovantesPage').then((m) => ({ default: m.ComprovantesPage })));
const EmpresaPage = React.lazy(() => import('./components/pages/EmpresaPage').then((m) => ({ default: m.EmpresaPage })));
const ConfiguracaoPage = React.lazy(() => import('./components/pages/ConfiguracaoPage').then((m) => ({ default: m.ConfiguracaoPage })));
const RelatoriosPage = React.lazy(() => import('./components/pages/RelatoriosPage').then((m) => ({ default: m.RelatoriosPage })));
const FinanceiroPage = React.lazy(() => import('./components/pages/FinanceiroPage').then((m) => ({ default: m.FinanceiroPage })));
const GeradorPDFPage = React.lazy(() => import('./components/pages/GeradorPDFPage').then((m) => ({ default: m.GeradorPDFPage })));
const ContratosPage = React.lazy(() => import('./components/pages/ContratosPage').then((m) => ({ default: m.ContratosPage })));

import { PlayStoreApkModal } from './components/PlayStoreApkModal';
import { loadWhatsAppConfig } from './utils/whatsappStorage';
import { getAppLogoUrl } from './utils/logoManager';

function loadNotifiedVisitRequestIds(): Set<string> {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('admin_notified_visit_requests_v1') : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set<string>(); }
}

function buildConsolidatedReceipt(
  service: ServiceRecord,
  paymentHistory: PaymentInstallment[],
  generatedBy: string,
  store?: StoreProfile
): GeneratedReceipt {
  const totalServiceCharged = (service.valueCharged || 0) + (service.valueDebit || 0);
  const totalPaid = paymentHistory.reduce((sum, payment) => sum + payment.amount, 0);
  const lastPayment = paymentHistory[paymentHistory.length - 1];
  const uniqueMethods = Array.from(new Set(paymentHistory.map((payment) => payment.method)));
  return {
    id: `receipt_consolidated_${service.id}_${Date.now()}`,
    receiptNumber: generateReceiptNumber(),
    serviceId: service.id,
    serviceDescription: service.description,
    storeId: service.storeId,
    storeName: service.storeName,
    storeCnpj: service.storeCnpj,
    clientOwnerEmail: store?.ownerEmail || store?.email || '',
    amountReceived: Math.min(totalPaid, totalServiceCharged),
    totalServiceCharged,
    totalServicePaidBefore: Math.max(0, totalPaid - (lastPayment?.amount || 0)),
    newRemainingBalance: Math.max(0, totalServiceCharged - totalPaid),
    paymentMethod: uniqueMethods.length === 1 ? uniqueMethods[0] : 'Outro',
    paymentDate: lastPayment?.date || service.paidDate || new Date().toISOString().slice(0, 10),
    notes: `Comprovante consolidado com histÃ³rico de ${paymentHistory.length} parcela(s).`,
    generatedAt: new Date().toISOString(),
    generatedBy,
    paymentHistory: [...paymentHistory],
    isConsolidated: true,
  };
}

function finalizePaidServiceRecord(
  service: ServiceRecord,
  previousService: ServiceRecord | undefined,
  generatedBy: string,
  store?: StoreProfile
): ServiceRecord {
  const totalDue = (service.valueCharged || 0) + (service.valueDebit || 0);
  if (service.paymentStatus !== 'pago' || totalDue <= 0) return service;
  if (service.consolidatedReceipt && Math.abs(service.consolidatedReceipt.totalServiceCharged - totalDue) < 0.01 && (service.consolidatedReceipt.paymentHistory?.length || 0) === (service.paymentHistory?.length || 0)) return service;
  const history: PaymentInstallment[] = service.paymentHistory?.length
    ? [...service.paymentHistory]
    : previousService?.paymentHistory?.length
      ? [...previousService.paymentHistory]
      : (previousService?.valuePaid || 0) > 0
        ? [{ id: `pay_legacy_${service.id}`, amount: previousService!.valuePaid, method: previousService!.paymentMethod || 'Outro', date: previousService!.paidDate || previousService!.date, recordedAt: previousService!.updatedAt || previousService!.createdAt }]
        : [];
  const trackedTotal = history.reduce((sum, payment) => sum + payment.amount, 0);
  const missingAmount = Math.max(0, totalDue - trackedTotal);
  if (missingAmount > 0) {
    const now = new Date().toISOString();
    history.push({
      id: `pay_final_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      amount: missingAmount,
      method: service.paymentMethod || 'Outro',
      date: service.paidDate || now.slice(0, 10),
      recordedAt: now,
    });
  }
  const completedService: ServiceRecord = {
    ...service,
    valuePaid: totalDue,
    paymentHistory: history,
    paidDate: service.paidDate || history[history.length - 1]?.date || new Date().toISOString().slice(0, 10),
  };
  const receipt = buildConsolidatedReceipt(completedService, history, generatedBy, store);
  saveNewGeneratedReceipt(receipt);
  const notification = createClientReceiptNotification({ receipt, store });
  saveCloudNotification({ ...notification, storeId: service.storeId, audience: 'client' }).catch((error) => {
    console.warn('[Comprovantes] Falha ao enviar comprovante consolidado:', error);
  });
  return { ...completedService, consolidatedReceipt: receipt };
}

export default function App() {
  const publicContractToken = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('contrato') : null;
  // --- Global App States ---
  // Dados empresariais sÃ³ sÃ£o carregados apÃ³s o Firebase confirmar o administrador.
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [stores, setStores] = useState<StoreProfile[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const notifiedVisitRequestsRef = useRef<Set<string>>(loadNotifiedVisitRequestIds());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [deviceAuthorizationError, setDeviceAuthorizationError] = useState('');
  const [pixConfig, setPixConfig] = useState<MondayPixReminderConfig>(DEFAULT_PIX_CONFIG);

  // --- Active Page Navigation State ---
  const [currentPage, setCurrentPage] = useState<AppPage>('dashboard');
  const [pendingContractsCount, setPendingContractsCount] = useState(0);

  // --- Obras & Visitas States ---
  const [obras, setObras] = useState<ObraRecord[]>([]);
  const [visitas, setVisitas] = useState<VisitaRecord[]>([]);
  // Dados financeiros privados: carregados exclusivamente para o ADM.
  const [materialPurchases, setMaterialPurchases] = useState<MaterialPurchaseRecord[]>([]);
  const [financialPayments, setFinancialPayments] = useState<FinancialPaymentRecord[]>([]);
  const [financeSettings, setFinanceSettings] = useState<FinanceSettings | null>(null);
  const [financeDataLoading, setFinanceDataLoading] = useState(false);
  const [financeDataLoaded, setFinanceDataLoaded] = useState(false);
  const [financeDataError, setFinanceDataError] = useState<string | null>(null);
  const publicNfBaselineUidRef = useRef<string | null>(null);
  const publicNfBaselineTotalsRef = useRef<Map<string, number>>(new Map());
  const publicNfLastSyncedTotalsRef = useRef<Map<string, number>>(new Map());
  const publicNfInFlightKeysRef = useRef<Set<string>>(new Set());
  const loggedFinanceErrorKeysRef = useRef<Set<string>>(new Set());
  const publicNfNewServiceIdsRef = useRef<Set<string>>(new Set());

  // --- Filter & Search States ---
  const [selectedStoreId, setSelectedStoreId] = useState<string>('todas');
  const [monthFilter, setMonthFilter] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [serviceViewMode, setServiceViewMode] = useState<'detalhes' | 'lista' | 'calendario'>('lista');
  const [sectionSeenAt, setSectionSeenAt] = useState<{
    services: number;
    obras: number;
    visitas: number;
    comprovantes: number;
  }>({ services: 0, obras: 0, visitas: 0, comprovantes: 0 });

  // --- Modals States ---
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [serviceToEdit, setServiceToEdit] = useState<ServiceRecord | null>(null);

  const [isDebitModalOpen, setIsDebitModalOpen] = useState(false);
  const [selectedServiceForDebit, setSelectedServiceForDebit] = useState<ServiceRecord | null>(null);

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedServiceForPayment, setSelectedServiceForPayment] = useState<ServiceRecord | null>(null);
  const selectedPaymentFinancialBalance = useMemo(() => {
    if (!selectedServiceForPayment) return null;
    const settings: FinanceSettings = financeSettings ?? {
      enabled: false, ratePercent: 38, intervalDays: 30
    };
    try {
      return calculateServiceFinancialBalance(
        selectedServiceForPayment, materialPurchases, financialPayments, settings
      );
    } catch (error) {
      console.error('[Finance] Falha ao calcular saldo para pagamento:', error);
      return null;
    }
  }, [selectedServiceForPayment, materialPurchases, financialPayments, financeSettings]);

  const [isStoreModalOpen, setIsStoreModalOpen] = useState(false);
  const [storeToEditFromClientPage, setStoreToEditFromClientPage] = useState<StoreProfile | null>(null);

  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [selectedServiceForPhoto, setSelectedServiceForPhoto] = useState<ServiceRecord | null>(null);

  const [isPlayStoreApkModalOpen, setIsPlayStoreApkModalOpen] = useState(false);
  const [isGoogleAuthModalOpen, setIsGoogleAuthModalOpen] = useState(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [activeToastNotification, setActiveToastNotification] = useState<AppNotification | null>(null);
  const clientNotificationIdsRef = useRef<Set<string>>(new Set());
  const shownToastNotificationIdsRef = useRef<Set<string>>(new Set());
  const [isAutoSyncModalOpen, setIsAutoSyncModalOpen] = useState(false);
  const [isFirebaseBackupModalOpen, setIsFirebaseBackupModalOpen] = useState(false);
  const [backupScheduleTab, setBackupScheduleTab] = useState<'schedule' | 'drive' | 'history'>('schedule');
  const [isGenerateReceiptModalOpen, setIsGenerateReceiptModalOpen] = useState(false);
  const [preSelectedReceiptServiceId, setPreSelectedReceiptServiceId] = useState<string | undefined>(undefined);
  const [initialStoreIdForService, setInitialStoreIdForService] = useState<string | undefined>(undefined);

  // --- Auto-Sync States ---
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced'
  );
  const [syncSettings, setSyncSettings] = useState<SyncSettings>(() => loadSyncSettings());
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);

  // Notification permission
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');

  // Remove credenciais antigas de API do WhatsApp que possam ter ficado no navegador.
  useEffect(() => {
    loadWhatsAppConfig();
  }, []);

  // Prevent infinite loops and thread lockups during cross-tab/storage sync
  const isRemoteSyncRef = useRef(false);
  const servicesRef = useRef(services);
  const storesRef = useRef(stores);
  servicesRef.current = services;
  storesRef.current = stores;

  // A identidade da aplicaÃ§Ã£o Ã© reconstruÃ­da exclusivamente pelo observador do Firebase Auth.
  // Perfis pendentes nunca recebem sessÃ£o de aplicaÃ§Ã£o nem acesso aos dados.
  useEffect(() => {
    let active = true;
    let authEventId = 0;
    const unsubscribe = onFirebaseAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      const currentEventId = ++authEventId;

      // Revoga imediatamente a sessÃ£o anterior enquanto a nova identidade Ã© validada.
      // Isso impede que uma sessÃ£o administrativa continue visÃ­vel durante a troca de conta.
      setAuthReady(false);
      setDeviceAuthorizationError('');
      setUser(null);
      setServices([]);
      setStores([]);
      setNotifications([]);
      setObras([]);
      setVisitas([]);
      setMaterialPurchases([]);
      setFinancialPayments([]);
      setFinanceSettings(null);
      setFinanceDataLoading(false);
      setFinanceDataLoaded(false);
      setFinanceDataError(null);
      publicNfBaselineUidRef.current = null;
      publicNfBaselineTotalsRef.current.clear();
      publicNfLastSyncedTotalsRef.current.clear();
      publicNfInFlightKeysRef.current.clear();
      loggedFinanceErrorKeysRef.current.clear();
      publicNfNewServiceIdsRef.current.clear();
      setPixConfig(DEFAULT_PIX_CONFIG);
      setSyncLogs([]);
      setCurrentPage('dashboard');
      setSelectedStoreId('todas');
      setSearchQuery('');
      setServiceToEdit(null);
      setSelectedServiceForDebit(null);
      setSelectedServiceForPayment(null);
      setSelectedServiceForPhoto(null);
      setStoreToEditFromClientPage(null);
      setIsServiceModalOpen(false);
      setIsDebitModalOpen(false);
      setIsPaymentModalOpen(false);
      setIsStoreModalOpen(false);
      setIsPhotoModalOpen(false);
      setIsPlayStoreApkModalOpen(false);
      setIsGoogleAuthModalOpen(false);
      setIsNotificationModalOpen(false);
      setIsAutoSyncModalOpen(false);
      setIsFirebaseBackupModalOpen(false);
      setIsGenerateReceiptModalOpen(false);
      isRemoteSyncRef.current = false;

      if (!firebaseUser) {
        setAuthReady(true);
        return;
      }

      try {
        const result = await processGoogleAuthUser({
          email: firebaseUser.email,
          displayName: firebaseUser.displayName,
          photoURL: firebaseUser.photoURL,
          uid: firebaseUser.uid,
          emailVerified: firebaseUser.emailVerified,
        });
        if (!active || currentEventId !== authEventId) return;

        // Quando a API estiver configurada, exige autorização do aparelho antes de abrir qualquer perfil.
        // Sem VITE_DEVICE_API_URL, o controle permanece desativado sem bloquear o acesso existente.
        const isApprovedProfile = result.success &&
          result.profile?.status === 'active' &&
          (result.profile.role === 'admin' || result.profile.role === 'client');
        if (isApprovedProfile) {
          const deviceCheck = await checkCurrentDevice();
          if (!active || currentEventId !== authEventId) return;

          if (deviceCheck.configured) {
            let deviceAuthorization = deviceCheck;
            if (!deviceCheck.authorized && deviceCheck.code === 'DEVICE_NOT_AUTHORIZED') {
              deviceAuthorization = await registerCurrentDevice();
              if (!active || currentEventId !== authEventId) return;
            }

            if (!deviceAuthorization.authorized) {
              setDeviceAuthorizationError(
                deviceAuthorization.message ||
                'Este aparelho não está autorizado. Solicite ao administrador a liberação de um dispositivo.'
              );
              setUser(null);
              setAuthReady(true);
              return;
            }
          }
        }

        if (result.success && result.profile?.role === 'admin' && result.profile.status === 'active') {
          // SÃ³ apÃ³s autenticaÃ§Ã£o administrativa confirmada, reabre o cache local do gestor.
          setServices(loadServices());
          setStores(loadStores());
          setNotifications(loadNotifications().filter((n) => n.audience === 'admin' && n.type === 'solicitacao_visita'));
          setObras(loadObras());
          setVisitas(loadVisitas());
          setPixConfig(loadMondayPixConfig());
          setSyncLogs(loadSyncLogs());
          setSyncSettings(loadSyncSettings());
          setUser(result.profile);
        } else if (result.success && result.profile?.role === 'client' && result.profile.status === 'active') {
          // Cliente nÃ£o reabre cache local: recebe exclusivamente dados remotos dos storeIds aprovados.
          const clientData = await fetchAuthorizedClientData(result.profile.authorizedStoreIds || []);
          if (!active || currentEventId !== authEventId) return;
          setStores(clientData.stores);
          setServices(clientData.services);
          setObras(clientData.obras);
          setVisitas(clientData.visitas);
          setNotifications([]);
          setUser(result.profile);
        }
      } catch (error) {
        console.error('[Auth] NÃ£o foi possÃ­vel reconstruir a sessÃ£o:', error);
        if (active && currentEventId === authEventId) setUser(null);
      } finally {
        if (active && currentEventId === authEventId) setAuthReady(true);
      }
    });
    return () => {
      active = false;
      authEventId += 1;
      unsubscribe();
    };
  }, []);

// Contador de contratos pendentes: consulta somente documentos visíveis ao perfil autenticado.
  useEffect(() => {
    if (!authReady || !user || user.status !== 'active') {
      setPendingContractsCount(0);
      return;
    }
    let active = true;
    const loadPendingContracts = async () => {
      try {
        const base = collection(db, 'contracts');
        const contractQuery = user.role === 'admin'
          ? query(base)
          : (user.authorizedStoreIds?.length
            ? query(base, where('storeId', 'in', user.authorizedStoreIds.slice(0, 30)), where('recipientEmail', '==', user.email))
            : null);
        if (!contractQuery) { if (active) setPendingContractsCount(0); return; }
        const snapshot = await getDocs(contractQuery);
        if (active && auth.currentUser?.uid === user.id) {
          setPendingContractsCount(snapshot.docs.filter(item => item.data().status === 'pending').length);
        }
      } catch (error) {
        console.warn('[Contratos] Não foi possível atualizar o contador:', error);
        if (active) setPendingContractsCount(0);
      }
    };
    void loadPendingContracts();
    return () => { active = false; };
  }, [authReady, user?.id, user?.role, user?.status, user?.email, (user?.authorizedStoreIds || []).join(',')]);

// Carrega dados financeiros privados somente após confirmar a sessão administrativa.
  useEffect(() => {
    if (!authReady || user?.role !== 'admin' || user.status !== 'active' || !user.id) {
      setMaterialPurchases([]);
      setFinancialPayments([]);
      setFinanceSettings(null);
      setFinanceDataLoading(false);
      setFinanceDataLoaded(false);
      setFinanceDataError(null);
      return;
    }

    const uid = user.id;
    let active = true;
    setFinanceDataLoading(true);
    setFinanceDataLoaded(false);
    setFinanceDataError(null);

    const loadPrivateFinanceData = async () => {
      try {
        const [purchases, payments, settings] = await Promise.all([
          fetchCloudMaterialPurchases(),
          fetchCloudFinancialPayments(),
          loadCloudFinanceSettings(),
        ]);

        // Respostas atrasadas não podem repovoar dados após logout ou troca de conta.
        if (
          !active ||
          auth.currentUser?.uid !== uid ||
          auth.currentUser?.email?.toLowerCase() !== 'empreiteirosaminesoficial@gmail.com' ||
          !auth.currentUser?.emailVerified
        ) return;

        setMaterialPurchases(purchases);
        setFinancialPayments(payments);
        setFinanceSettings(settings);
        setFinanceDataLoaded(true);
      } catch (error) {
        console.error('[Finance] Falha ao carregar dados financeiros privados:', error);
        if (active && auth.currentUser?.uid === uid) {
          setMaterialPurchases([]);
          setFinancialPayments([]);
          setFinanceSettings(null);
          setFinanceDataLoaded(false);
          setFinanceDataError(error instanceof Error ? error.message : 'Não foi possível carregar os registros financeiros.');
        }
      } finally {
        if (active && auth.currentUser?.uid === uid) {
          setFinanceDataLoading(false);
        }
      }
    };

    void loadPrivateFinanceData();

    return () => {
      active = false;
    };
  }, [authReady, user?.id, user?.role, user?.status]);
  // RevogaÃ§Ã£o em tempo real: mudanÃ§as no pedido, membership ou estado do estabelecimento
  // removem imediatamente da memÃ³ria os dados que deixaram de estar autorizados.
  useEffect(() => {
    if (!authReady || user?.role !== 'client' || !user.id) return;
    const uid = user.id;
    let currentIds = [...(user.authorizedStoreIds || [])];
    let approvedWithoutStores = currentIds.length === 0;
    let active = true;
    let refreshing = false;
    let refreshPending = false;

    const clearAndLogout = () => {
      if (!active || auth.currentUser?.uid !== uid) return;
      setServices([]); setStores([]); setNotifications([]); setObras([]); setVisitas([]);
      setUser(null);
      void executeGoogleLogout();
    };

    const refreshAuthorization = async () => {
      if (!active || auth.currentUser?.uid !== uid || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      if (currentIds.length === 0) {
        if (approvedWithoutStores) {
          setServices([]); setStores([]); setObras([]); setVisitas([]); setNotifications([]);
          return;
        }
        clearAndLogout();
        return;
      }
      if (refreshing) { refreshPending = true; return; }
      refreshing = true;
      do {
        refreshPending = false;
        try {
          const clientData = await fetchAuthorizedClientData(currentIds);
          if (!active || auth.currentUser?.uid !== uid) return;
          const validIds = clientData.stores.map((store) => store.id);
          if (validIds.length === 0) {
            clearAndLogout();
            return;
          }
          setStores(clientData.stores);
          setServices(clientData.services);
          setObras(clientData.obras);
          setVisitas(clientData.visitas);
          setUser((previous) => previous?.id === uid
            ? { ...previous, authorizedStoreIds: validIds }
            : previous);
        } catch (error) {
          // Falha de servidor/conexÃ£o: ocultar dados do cliente atÃ© nova confirmaÃ§Ã£o.
          if (active && auth.currentUser?.uid === uid) {
            setServices([]); setStores([]); setNotifications([]); setObras([]); setVisitas([]);
          }
          console.warn('[ClientAccess] Falha ao atualizar vÃ­nculos autorizados; dados ocultados:', error);
        }
      } while (refreshPending && active);
      refreshing = false;
    };

    const handleOffline = () => {
      if (!active || auth.currentUser?.uid !== uid) return;
      setServices([]);
      setStores([]);
      setNotifications([]);
      setObras([]);
      setVisitas([]);
    };
    const handleOnline = () => { void refreshAuthorization(); };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    const unsubscribe = listenClientAccessChanges(uid, currentIds, (latestIds, approved) => {
      currentIds = [...latestIds];
      approvedWithoutStores = approved && currentIds.length === 0;
      if (approvedWithoutStores) {
        // Perfil aprovado sem loja: manter a sessÃ£o, mas limpar e nÃ£o liberar nenhum dado empresarial.
        setServices([]); setStores([]); setObras([]); setVisitas([]); setNotifications([]);
        setUser((previous) => previous?.id === uid ? { ...previous, status: 'active', authorizedStoreIds: [] } : previous);
        return;
      }
      void refreshAuthorization();
    });
    return () => {
      active = false;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      unsubscribe();
    };
  }, [authReady, user?.id, user?.role, user?.authorizedStoreIds]);

  // Clientes recebem somente notificaÃ§Ãµes direcionadas aos CNPJs/estabelecimentos aprovados.
  useEffect(() => {
    if (!authReady || user?.role !== 'client' || user.status !== 'active') {
      clientNotificationIdsRef.current = new Set();
      return;
    }

    const storeIds = [...new Set(user.authorizedStoreIds || [])].filter(Boolean);
    if (storeIds.length === 0) {
      setNotifications([]);
      return;
    }

    clientNotificationIdsRef.current = new Set();
    let initialized = false;

    const unsubscribe = listenClientNotifications(storeIds, (clientNotifications) => {
      setNotifications(clientNotifications);

      const knownIds = clientNotificationIdsRef.current;
      const newNotifications = clientNotifications.filter((notification) => !knownIds.has(notification.id));

      clientNotifications.forEach((notification) => knownIds.add(notification.id));

      if (!initialized) {
        initialized = true;
        const latestUnread = clientNotifications.find((notification) => !notification.read);
        const shownIds = shownToastNotificationIdsRef.current;

        clientNotifications.forEach((notification) => {
          if (notification.id !== latestUnread?.id) {
            shownIds.add(notification.id);
          }
        });

        if (latestUnread && !shownIds.has(latestUnread.id)) {
          shownIds.add(latestUnread.id);
          setActiveToastNotification(latestUnread);
        }
        return;
      }

      const newest = newNotifications.find(
        (notification) => !shownToastNotificationIdsRef.current.has(notification.id)
      );

      if (newest) {
        shownToastNotificationIdsRef.current.add(newest.id);
        setActiveToastNotification(newest);
        // O som do aplicativo funciona mesmo sem permissÃ£o para notificaÃ§Ãµes nativas do navegador.
        void triggerMobileAndBrowserNotification({
          title: newest.title,
          body: newest.body,
          type: newest.type,
        });
      }
    });

    return () => unsubscribe();
  }, [authReady, user?.id, user?.role, user?.status, user?.authorizedStoreIds]);

  // SincronizaÃ§Ã£o inicial e sempre que o usuÃ¡rio conectar/mudar de perfil
  useEffect(() => {
    setNotificationPermission(getNotificationPermission());
    if (!authReady || user?.role !== 'admin' || user.status !== 'active') return;
    let active = true;
    syncStoresWithUserProfiles(stores);

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      // 1. Sincroniza dados consolidados com o Firestore (serviÃ§os, lojas, perfis, notificaÃ§Ãµes, obras e visitas)
      syncWithCloudDatabase().then((res) => {
        if (active && res && res.downloadedCount > 0) {
          setStores(loadStores());
          setServices(loadServices());
          setNotifications(loadNotifications().filter((n) => n.audience === 'admin' && n.type === 'solicitacao_visita'));
          setObras(loadObras());
          setVisitas(loadVisitas());
        }
      }).catch((err) => {
        console.warn('SincronizaÃ§Ã£o inicial com Firestore:', err);
      });

      // 2. Se o usuÃ¡rio estiver logado com o mesmo e-mail, sincroniza o perfil da nuvem imediatamente
      if (user?.email) {
        fetchCloudUserProfileByEmail(user.email).then((cloudProf) => {
          if (!active || !cloudProf) return;
          setUser((prev) => {
            // A resposta atrasada nunca pode recriar uma sessÃ£o depois do logout/troca de conta.
            if (!prev || prev.role !== 'admin' || prev.status !== 'active' || prev.email.toLowerCase() !== user.email.toLowerCase()) return prev;
            const hasDiff =
              prev.name !== cloudProf.name ||
              prev.clientDocument !== cloudProf.clientDocument ||
              prev.phone !== cloudProf.phone ||
              (prev.clientDocuments || []).join(',') !== (cloudProf.clientDocuments || []).join(',');
            if (hasDiff) {
              // Campos de identidade/autorizaÃ§Ã£o (role, status, email e id) vÃªm somente do Firebase Auth.
              const merged = {
                ...prev,
                name: cloudProf.name || prev.name,
                avatar: cloudProf.avatar || prev.avatar,
                clientDocument: cloudProf.clientDocument,
                clientDocuments: cloudProf.clientDocuments,
                phone: cloudProf.phone,
              };
              saveUser(merged);
              return merged;
            }
            return prev;
          });
        }).catch(() => {});
      }
    }
    return () => { active = false; };
  }, [authReady, user?.email, user?.role, user?.status]);

  // Listeners em tempo real do Firebase Firestore (sincronizaÃ§Ã£o bidirecional entre dispositivos e contas com o mesmo perfil)
  useEffect(() => {
    if (!authReady || user?.role !== 'admin' || user.status !== 'active') return;
    if (typeof navigator === 'undefined' || !navigator.onLine) return;
    let active = true;

    // NotificaÃ§Ãµes em tempo real
    const unsubNotifs = listenCloudNotifications((cloudNotifs) => {
      if (!active || isRemoteSyncRef.current) return;
      const visitRequestNotifications = (cloudNotifs || []).filter(
        (n) => n.audience === 'admin' && n.type === 'solicitacao_visita'
      );
      // Remove avisos administrativos antigos/genÃ©ricos: o ADM mantÃ©m somente pedidos de visita.
      (cloudNotifs || []).filter((n) => n.audience !== 'client' && n.type !== 'solicitacao_visita')
        .forEach((n) => deleteCloudNotification(n.id).catch(() => {}));
      setNotifications((prev) => {
        const map = new Map<string, AppNotification>();
        visitRequestNotifications.forEach((n) => map.set(n.id, n));
        prev.filter((n) => n.audience === 'admin' && n.type === 'solicitacao_visita')
          .forEach((n) => { if (!map.has(n.id)) map.set(n.id, n); });
        const merged = Array.from(map.values()).sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        saveNotifications(merged);
        return merged;
      });
    });

    // ServiÃ§os em tempo real
    const unsubServices = listenCloudServices((cloudServices) => {
      if (!active || isRemoteSyncRef.current) return;
      if (cloudServices && cloudServices.length > 0) {
        // Migra comprovantes individuais antigos do cache do ADM para o prÃ³prio documento do serviÃ§o.
        // A migraÃ§Ã£o Ã© idempotente: usa o ID do comprovante e o vÃ­nculo exato do estabelecimento.
        const legacyReceipts = loadGeneratedReceipts().filter((receipt) => !receipt.isConsolidated);
        const synchronizedServices = cloudServices.map((service) => {
          const legacyForService = legacyReceipts
            .filter((receipt) => receipt.serviceId === service.id && receipt.storeId === service.storeId)
            .map((receipt) => {
              const photoAlreadyAttached = Boolean(
                receipt.photoUrl && (service.photos || []).some((photo) => photo.dataUrl === receipt.photoUrl)
              );
              return photoAlreadyAttached ? { ...receipt, photoUrl: undefined } : receipt;
            });
          if (legacyForService.length === 0) return service;
          const receiptMap = new Map<string, GeneratedReceipt>();
          (service.receipts || []).forEach((receipt) => receiptMap.set(receipt.id, receipt));
          legacyForService.forEach((receipt) => receiptMap.set(receipt.id, receipt));
          const mergedReceipts = Array.from(receiptMap.values());
          if (mergedReceipts.length === (service.receipts || []).length) return service;
          const migratedService = { ...service, receipts: mergedReceipts };
          saveCloudService(migratedService).catch((error) => {
            console.warn('[Comprovantes] Falha ao migrar comprovantes antigos para a nuvem:', error);
          });
          return migratedService;
        });
        setServices(synchronizedServices);
        saveServices(synchronizedServices);
      }
    });

    // Lojas e Clientes em tempo real
    const unsubStores = listenCloudStores((cloudStores) => {
      if (!active || isRemoteSyncRef.current) return;
      if (cloudStores && cloudStores.length > 0) {
        setStores(cloudStores);
        saveStores(cloudStores);
        syncStoresWithUserProfiles(cloudStores);
      }
    });

    // Perfis de UsuÃ¡rio em tempo real (mesmo email em outro dispositivo sincroniza na hora)
    const unsubProfiles = listenCloudUserProfiles((cloudProfilesMap) => {
      if (!active || isRemoteSyncRef.current || !user?.email) return;
      const emailNorm = user.email.toLowerCase();
      const updatedProfile = cloudProfilesMap[emailNorm];
      if (updatedProfile) {
        setUser((prev) => {
          if (!prev || prev.role !== 'admin' || prev.status !== 'active' || prev.email.toLowerCase() !== emailNorm) return prev;
          const hasDiff =
            prev.name !== updatedProfile.name ||
            prev.clientDocument !== updatedProfile.clientDocument ||
            prev.phone !== updatedProfile.phone ||
            (prev.clientDocuments || []).join(',') !== (updatedProfile.clientDocuments || []).join(',');
          if (hasDiff) {
            const merged = {
              ...prev,
              name: updatedProfile.name || prev.name,
              avatar: updatedProfile.avatar || prev.avatar,
              clientDocument: updatedProfile.clientDocument,
              clientDocuments: updatedProfile.clientDocuments,
              phone: updatedProfile.phone,
            };
            saveUser(merged);
            return merged;
          }
          return prev;
        });
      }
    });

    // Obras em tempo real
    const unsubObras = listenCloudObras((cloudObras) => {
      if (!active || isRemoteSyncRef.current) return;
      if (cloudObras && cloudObras.length > 0) {
        setObras(cloudObras);
        saveObras(cloudObras);
      }
    });

    // Visitas TÃ©cnicas em tempo real
    const unsubVisitas = listenCloudVisitas((cloudVisitas) => {
      if (!active || isRemoteSyncRef.current) return;
      if (cloudVisitas && cloudVisitas.length > 0) {
        setVisitas(cloudVisitas);
        saveVisitas(cloudVisitas);
        cloudVisitas.filter((v) => v.requestedByRole === 'client' && v.requestedByUid && v.status === 'agendada').forEach((v) => {
          if (v.requestViewed || notifiedVisitRequestsRef.current.has(v.id)) return;
          notifiedVisitRequestsRef.current.add(v.id);
          try { localStorage.setItem('admin_notified_visit_requests_v1', JSON.stringify(Array.from(notifiedVisitRequestsRef.current))); } catch { /* storage indisponÃ­vel */ }
          const notification: AppNotification = {
            id: `visit_request_${v.id}`,
            title: 'Nova solicitaÃ§Ã£o de visita',
            body: `${v.clientName} solicitou uma visita para ${v.date} Ã s ${v.time}. Aguarda confirmaÃ§Ã£o do administrador.`,
            type: 'solicitacao_visita',
            timestamp: v.createdAt || new Date().toISOString(),
            read: false,
            storeId: v.storeId,
            audience: 'admin',
          };

          // Exibe tambÃ©m a janela central para o ADM quando chega uma nova solicitaÃ§Ã£o.
          setActiveToastNotification(notification);

          setNotifications((prev) => {
            const next = prev.some((n) => n.id === notification.id) ? prev : [notification, ...prev];
            saveNotifications(next);
            return next;
          });
          saveCloudNotification(notification).catch((error) => console.warn('[Visitas] Falha ao notificar ADM:', error));
          triggerMobileAndBrowserNotification({ title: notification.title, body: notification.body, type: 'solicitacao_visita' });
        });
      }
    });

    return () => {
      active = false;
      unsubNotifs();
      unsubServices();
      unsubStores();
      unsubProfiles();
      unsubObras();
      unsubVisitas();
    };
  }, [authReady, user?.email, user?.role, user?.status]);

  // Clientes recebem serviÃ§os, obras/OS e visitas em tempo real, sempre filtrados pelos vÃ­nculos aprovados.
  useEffect(() => {
    if (!authReady || user?.role !== 'client' || user.status !== 'active') return;
    const storeIds = user.authorizedStoreIds || [];
    if (storeIds.length === 0) { setServices([]); setObras([]); setVisitas([]); return; }
    const unsubscribeServices = listenClientServices(storeIds, (items) => {
      const next = items.filter((item) => storeIds.includes(item.storeId));
      saveServices(next);
      setServices(next);
    });
    const unsubscribeObras = listenClientObras(storeIds, (items) => {
      const next = items.filter((item) => storeIds.includes(item.storeId));
      saveObras(next);
      setObras(next);
    });
    const unsubscribeVisitas = listenClientVisitas(storeIds, (items) => {
      const next = items.filter((item) => storeIds.includes(item.storeId || ''));
      saveVisitas(next);
      setVisitas(next);
    });
    return () => { unsubscribeServices(); unsubscribeObras(); unsubscribeVisitas(); };
  }, [authReady, user?.id, user?.role, user?.status, user?.authorizedStoreIds]);

  // Save services changes to localStorage and broadcast safely without re-render loop
  useEffect(() => {
    if (!authReady || user?.role !== 'admin' || user.status !== 'active') return;
    saveServices(services);
    if (isRemoteSyncRef.current) return;
    if (syncSettings.autoSyncEnabled && syncSettings.crossTabSyncEnabled) {
      broadcastDataChange('servicos_atualizados');
    }
  }, [services, syncSettings.autoSyncEnabled, syncSettings.crossTabSyncEnabled]);

  // Save stores changes to localStorage and broadcast safely
  useEffect(() => {
    if (!authReady || user?.role !== 'admin' || user.status !== 'active') return;
    saveStores(stores);
    syncStoresWithUserProfiles(stores);
    if (isRemoteSyncRef.current) return;
    if (syncSettings.autoSyncEnabled && syncSettings.crossTabSyncEnabled) {
      broadcastDataChange('lojas_atualizadas');
    }
  }, [stores, syncSettings.autoSyncEnabled, syncSettings.crossTabSyncEnabled]);

  useEffect(() => {
    if (!authReady || user?.role !== 'admin' || user.status !== 'active') return;
    saveNotifications(notifications);
  }, [notifications, authReady, user?.role, user?.status]);

  useEffect(() => {
    if (!authReady || user?.role !== 'admin' || user.status !== 'active') return;
    saveUser(user);
  }, [user, authReady]);

  // Real-time Cross-Tab Auto Sync listener (guarded against cascading feedback loops)
  useEffect(() => {
    if (!authReady || user?.role !== 'admin' || user.status !== 'active' || !syncSettings.crossTabSyncEnabled) return;

    const unsubscribe = subscribeCrossTabSync((reason) => {
      isRemoteSyncRef.current = true;
      const refreshedServices = loadServices();
      const refreshedStores = loadStores();
      const refreshedNotifs = loadNotifications();

      setServices(refreshedServices);
      setStores(refreshedStores);
      setNotifications(refreshedNotifs);
      // A sessÃ£o Firebase permanece vÃ¡lida; logout entre abas Ã© propagado pelo Auth observer.
      syncStoresWithUserProfiles(refreshedStores);

      setSyncStatus('syncing');
      setTimeout(() => {
        setSyncStatus(navigator.onLine ? 'synced' : 'offline');
        isRemoteSyncRef.current = false;
      }, 500);

      const updatedLogs = addSyncLog({
        timestamp: new Date().toISOString(),
        action: 'SincronizaÃ§Ã£o AutomÃ¡tica Entre Abas',
        itemCount: refreshedServices.length,
        status: 'success',
        details: `AtualizaÃ§Ã£o sincronizada instantaneamente com outra aba (${reason}).`,
      });
      setSyncLogs(updatedLogs);
    });

    return unsubscribe;
  }, [syncSettings.crossTabSyncEnabled, authReady, user?.role, user?.status]);

  // Online / Offline Network detection
  useEffect(() => {
    const handleOnline = () => {
      setSyncStatus('syncing');
      const updatedLogs = addSyncLog({
        timestamp: new Date().toISOString(),
        action: 'ConexÃ£o Restaurada',
        itemCount: services.length,
        status: 'success',
        details: 'Rede restabelecida. SincronizaÃ§Ã£o automÃ¡tica em segundo plano reativada.',
      });
      setSyncLogs(updatedLogs);

      setTimeout(() => {
        setSyncStatus('synced');
      }, 700);
    };

    const handleOffline = () => {
      setSyncStatus('offline');
      const updatedLogs = addSyncLog({
        timestamp: new Date().toISOString(),
        action: 'Modo Offline Ativado',
        itemCount: services.length,
        status: 'warning',
        details: 'Sem conexÃ£o com a internet. Todos os novos dados continuam salvos com seguranÃ§a localmente.',
      });
      setSyncLogs(updatedLogs);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [services.length]);

  // Periodic heartbeat background sync (lightweight, uses refs to avoid resetting timer)
  useEffect(() => {
    if (!syncSettings.autoSyncEnabled || syncSettings.syncIntervalSeconds <= 0) return;

    const intervalId = setInterval(() => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }

      createAutoBackupSnapshot(servicesRef.current, storesRef.current);
      const now = new Date().toISOString();
      setSyncSettings(prev => {
        const next = { ...prev, lastSyncedAt: now };
        saveSyncSettings(next);
        return next;
      });

      setSyncStatus('synced');
    }, syncSettings.syncIntervalSeconds * 1000);

    return () => clearInterval(intervalId);
  }, [syncSettings.autoSyncEnabled, syncSettings.syncIntervalSeconds]);

  // Automated Scheduled Firebase Backup Runner (Checks scheduled hours every 25 seconds)
  useEffect(() => {
    const backupInterval = setInterval(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const currentConfig = loadScheduledBackupConfig();
      if (!currentConfig.enabled) return;

      const check = checkShouldRunScheduledBackup(currentConfig, new Date());
      if (check.shouldRun) {
        console.log(`[BackupScheduler] HorÃ¡rio programado atingido (${check.timeStr}). Realizando backup automÃ¡tico no Firebase...`);
        const res = await executeScheduledFirebaseBackup('scheduled', {
          slotKey: check.slotKey,
          timeStr: check.timeStr,
        }, user?.email || 'sistema');

      }
    }, 25000);

    return () => clearInterval(backupInterval);
  }, [user?.email]);

  // Handler for manual sync trigger
  const handleTriggerManualSync = async () => {
    setSyncStatus('syncing');
    await new Promise((resolve) => setTimeout(resolve, 500));

    const latestServices = loadServices();
    const latestStores = loadStores();
    setServices(latestServices);
    setStores(latestStores);
    createAutoBackupSnapshot(latestServices, latestStores);

    const now = new Date().toISOString();
    const nextSettings = { ...syncSettings, lastSyncedAt: now };
    setSyncSettings(nextSettings);
    saveSyncSettings(nextSettings);

    const nextLogs = addSyncLog({
      timestamp: now,
      action: 'SincronizaÃ§Ã£o Manual ForÃ§ada',
      itemCount: latestServices.length,
      status: 'success',
      details: `Todos os ${latestServices.length} registros e ${latestStores.length} lojas foram validados e salvos com sucesso.`,
    });
    setSyncLogs(nextLogs);

    setSyncStatus(navigator.onLine ? 'synced' : 'offline');
  };

  const handleUpdateSyncSettings = (newSettings: SyncSettings) => {
    if (isClient) return;
    setSyncSettings(newSettings);
    saveSyncSettings(newSettings);
  };

  const handleClearSyncLogs = () => {
    if (isClient) return;
    localStorage.removeItem('gestao_servicos_sync_logs_v1');
    setSyncLogs([]);
  };

  const handleReloadAllData = () => {
    if (isClient) return;
    setServices(loadServices());
    setStores(loadStores());
    setNotifications(loadNotifications().filter((n) => n.audience === 'admin' && n.type === 'solicitacao_visita'));
    void executeGoogleLogout().catch((error) => console.warn('[Auth] Falha ao encerrar sessÃ£o Firebase:', error));
    setUser(null);
  };

  // Request browser/mobile push notifications
  const handleRequestPermission = async () => {
    const granted = await requestNotificationPermission();
    setNotificationPermission(getNotificationPermission());
    if (granted && user?.role === 'client') {
      setActiveToastNotification({
        id: `permission_${Date.now()}`,
        title: 'NotificaÃ§Ãµes Ativadas! ðŸ””',
        body: 'VocÃª receberÃ¡ avisos dos serviÃ§os, visitas e atualizaÃ§Ãµes dos seus estabelecimentos.',
        type: 'status',
        timestamp: new Date().toISOString(),
        read: false,
      });
    }
  };

  // Helper to add internal notification and broadcast push + audio
  const addNotificationRecord = async (params: {
    title: string;
    body: string;
    type: AppNotification['type'];
    serviceId?: string;
    storeId?: string;
  }) => {
    const notificationId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const targetStoreId = params.storeId
      || (params.serviceId ? services.find((service) => service.id === params.serviceId)?.storeId : undefined);

    if (targetStoreId) {
      // Avisos de serviÃ§os/visitas/obras vÃ£o exclusivamente para o cliente daquele estabelecimento.
      const clientNotification: AppNotification = {
        id: `${notificationId}_client`,
        title: params.title,
        body: params.body,
        type: params.type,
        timestamp: new Date().toISOString(),
        read: false,
        serviceId: params.serviceId,
        storeId: targetStoreId,
        audience: 'client',
      };
      saveCloudNotification(clientNotification).catch((error) => {
        console.warn('[Notifications] NÃ£o foi possÃ­vel enviar aviso ao cliente:', error);
      });
      return;
    }

    // O histÃ³rico administrativo Ã© reservado exclusivamente a novas solicitaÃ§Ãµes de visita do cliente.
    return;
  };

  // Role-based authorization & data isolation
  const isClient = user?.role === 'client';

  // Stores visible to current user (Admins see all; Clients only see their own stores)
  const visibleStores = useMemo(() => {
    if (!user || !isClient) return stores;
    const authorizedIds = new Set(user.authorizedStoreIds || []);
    return stores.filter((store) => authorizedIds.has(store.id));
  }, [stores, isClient, user?.authorizedStoreIds]);

  // Keep selectedStoreId in sync if a client changes or store is no longer accessible
  useEffect(() => {
    if (isClient && selectedStoreId !== 'todas') {
      const hasAccess = visibleStores.some(s => s.id === selectedStoreId);
      if (!hasAccess) {
        setSelectedStoreId('todas');
      }
    }
  }, [isClient, selectedStoreId, visibleStores]);

  // Guard client navigation: clients cannot access configuracao or clientes pages
  useEffect(() => {
    if (isClient && (currentPage === 'configuracao' || currentPage === 'clientes' || currentPage === 'pagamentos' || currentPage === 'financeiro' || currentPage === 'gerador-pdf')) {
      setCurrentPage('dashboard');
    }
  }, [isClient, currentPage]);

  // Services accessible to this user
  const userServices = useMemo(() => {
    if (!user || !isClient) return services;
    const allowed = new Set(user.authorizedStoreIds || []);
    return services.filter((service) => allowed.has(service.storeId));
  }, [services, isClient, user?.authorizedStoreIds]);

  // Obras accessible to this user
  const userObras = useMemo(() => {
    if (!user || !isClient) return obras;
    const allowed = new Set(user.authorizedStoreIds || []);
    return obras.filter((obra) => allowed.has(obra.storeId));
  }, [obras, isClient, user?.authorizedStoreIds]);

  // Visitas accessible to this user
  const userVisitas = useMemo(() => {
    if (!user || !isClient) return visitas;
    const allowed = new Set(user.authorizedStoreIds || []);
    return visitas.filter((visita) => Boolean(visita.storeId && allowed.has(visita.storeId)));
  }, [visitas, isClient, user?.authorizedStoreIds]);

  // HorÃ¡rios de visualizaÃ§Ã£o independentes por usuÃ¡rio e perfil.
  useEffect(() => {
    if (!user?.id) return;

    const key = `app_section_seen_v2_${isClient ? 'client' : 'admin'}_${user.id}`;
    const now = Date.now();

    try {
      const raw = localStorage.getItem(key);
      const saved = raw ? JSON.parse(raw) : null;

      const initial = {
        services: Number(saved?.services) || now,
        obras: Number(saved?.obras) || now,
        visitas: Number(saved?.visitas) || (isClient ? now : 0),
        comprovantes: Number(saved?.comprovantes) || now,
      };

      setSectionSeenAt(initial);
      if (!saved) localStorage.setItem(key, JSON.stringify(initial));
    } catch {
      setSectionSeenAt({
        services: now,
        obras: now,
        visitas: isClient ? now : 0,
        comprovantes: now,
      });
    }
  }, [isClient, user?.id]);

  // Ao entrar na seÃ§Ã£o, atualiza somente o horÃ¡rio daquela seÃ§Ã£o.
  useEffect(() => {
    if (!user?.id) return;

    const section =
      currentPage === 'servicos' ? 'services' :
      currentPage === 'obras' ? 'obras' :
      currentPage === 'visitas' ? 'visitas' :
      currentPage === 'comprovantes' ? 'comprovantes' :
      null;

    if (!section) return;

    const key = `app_section_seen_v2_${isClient ? 'client' : 'admin'}_${user.id}`;
    const viewedAt = Date.now();

    setSectionSeenAt((previous) => {
      const next = { ...previous, [section]: viewedAt };
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // MantÃ©m o controle em memÃ³ria se o armazenamento estiver indisponÃ­vel.
      }
      return next;
    });
  }, [currentPage, isClient, user?.id]);

  const countNewSinceViewed = <T extends { updatedAt?: string; createdAt?: string }>(
    items: T[],
    seenAt: number
  ) =>
    items.filter((item) => {
      const timestamp = Date.parse(item.updatedAt || item.createdAt || '');
      return Number.isFinite(timestamp) && timestamp > seenAt;
    }).length;
  // --- Filtering Services ---
  const filteredServices = useMemo(() => {
    return userServices.filter((s) => {
      // Store filter
      if (selectedStoreId !== 'todas' && s.storeId !== selectedStoreId) {
        return false;
      }
      // Month filter
      if (monthFilter !== 'todos' && !s.date.startsWith(monthFilter)) {
        return false;
      }
      // Status filter
      if (statusFilter !== 'todos') {
        if (statusFilter === 'pendente_30d') {
          if (!isServiceOverduePending(s)) return false;
        } else if (s.paymentStatus !== statusFilter) {
          return false;
        }
      }
      // Search query (service description, store name, category, CNPJ, notes)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesDesc = s.description.toLowerCase().includes(q);
        const matchesStore = s.storeName.toLowerCase().includes(q);
        const matchesCategory = s.category.toLowerCase().includes(q);
        const matchesCnpj = s.storeCnpj.toLowerCase().includes(q);
        const matchesNotes = s.notes ? s.notes.toLowerCase().includes(q) : false;
        if (!matchesDesc && !matchesStore && !matchesCategory && !matchesCnpj && !matchesNotes) {
          return false;
        }
      }
      return true;
    });
  }, [userServices, selectedStoreId, monthFilter, statusFilter, searchQuery]);

  // List of available months for filter
  const monthsAvailable = useMemo(() => {
    return Array.from(new Set(userServices.map(s => s.date.slice(0, 7)))).sort().reverse();
  }, [userServices]);

  // Snapshot único por atualização de dados para manter consistência entre notaFiscalPublicTotals e summary.
  const financeAsOfDate = useMemo(
    () => new Date().toISOString(),
    [services, materialPurchases, financialPayments, financeSettings]
  );

  type FinanceCalculationIssue = {
    serviceId: string;
    storeId: string;
    purchaseId?: string;
    scope: 'service' | 'purchase' | 'client_summary';
    message: string;
  };

  type SafeNotaFiscalEntry = {
    serviceId: string;
    storeId: string;
    base: number;
    surcharge: number;
    total: number;
    valid: boolean;
    hasError: boolean;
  };

  // Calcula a composição da Nota Fiscal com isolamento individual de erros por serviço e por compra.
  // Compras ou serviços inválidos são isolados sem derrubar o app e impedem publicação de total incorreto.
  const notaFiscalComputation = useMemo<{
    entries: SafeNotaFiscalEntry[];
    byServiceId: Map<string, SafeNotaFiscalEntry>;
    issues: FinanceCalculationIssue[];
  }>(() => {
    const issues: FinanceCalculationIssue[] = [];
    const byServiceId = new Map<string, SafeNotaFiscalEntry>();
    if (isClient) {
      return { entries: [], byServiceId, issues };
    }

    const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
    const settings: FinanceSettings = financeSettings ?? {
      enabled: false, ratePercent: 38, intervalDays: 30,
    };

    const entries = services.map((service): SafeNotaFiscalEntry => {
      let base = 0;
      let surcharge = 0;
      let hasError = false;

      try {
        const rawDebit = service.valueDebit;
        if (rawDebit !== undefined && rawDebit !== null) {
          if (typeof rawDebit !== 'number' || !Number.isFinite(rawDebit) || rawDebit < 0) {
            hasError = true;
            issues.push({
              serviceId: service.id,
              storeId: service.storeId,
              scope: 'service',
              message: `Débito legado inválido no serviço ${service.id}: ${String(rawDebit)}.`,
            });
          } else {
            base += rawDebit;
            surcharge += rawDebit * 0.38;
          }
        }

        const linkedPurchases = materialPurchases.filter(
          (purchase) => purchase && purchase.serviceId === service.id && purchase.storeId === service.storeId
        );

        for (const purchase of linkedPurchases) {
          try {
            const balance = calculateMaterialPurchaseBalance(
              purchase,
              settings,
              financeAsOfDate,
              financialPayments
            );
            if (
              !Number.isFinite(balance.baseAmount) || balance.baseAmount < 0 ||
              !Number.isFinite(balance.appliedInterest) || balance.appliedInterest < 0 ||
              !Number.isFinite(balance.projectedInterest) || balance.projectedInterest < 0
            ) {
              throw new Error(`Resultado numérico inválido para compra ${purchase.id}.`);
            }
            base += balance.baseAmount;
            surcharge += balance.appliedInterest + balance.projectedInterest;
          } catch (error) {
            hasError = true;
            issues.push({
              serviceId: service.id,
              storeId: service.storeId,
              purchaseId: purchase?.id,
              scope: 'purchase',
              message: error instanceof Error
                ? `Compra ${purchase?.id || 'sem ID'}: ${error.message}`
                : `Falha desconhecida ao calcular a compra ${purchase?.id || 'sem ID'}.`,
            });
          }
        }
      } catch (error) {
        hasError = true;
        issues.push({
          serviceId: service.id,
          storeId: service.storeId,
          scope: 'service',
          message: error instanceof Error
            ? `Serviço ${service.id}: ${error.message}`
            : `Falha desconhecida ao calcular o serviço ${service.id}.`,
        });
      }

      if (!Number.isFinite(base) || base < 0 || !Number.isFinite(surcharge) || surcharge < 0) {
        hasError = true;
        issues.push({
          serviceId: service.id,
          storeId: service.storeId,
          scope: 'service',
          message: `Resultado intermediário inválido no cálculo do serviço ${service.id}.`,
        });
      }
      const safeBase = Number.isFinite(base) && base >= 0 ? roundMoney(base) : 0;
      const safeSurcharge = Number.isFinite(surcharge) && surcharge >= 0 ? roundMoney(surcharge) : 0;
      const rawTotal = safeBase + safeSurcharge;
      if (!Number.isFinite(rawTotal) || rawTotal < 0) {
        hasError = true;
        issues.push({
          serviceId: service.id,
          storeId: service.storeId,
          scope: 'service',
          message: `Total final inválido no cálculo do serviço ${service.id}.`,
        });
      }
      const total = Number.isFinite(rawTotal) && rawTotal >= 0 ? roundMoney(rawTotal) : 0;
      const valid = !hasError && Number.isFinite(total) && total >= 0;

      const entry: SafeNotaFiscalEntry = {
        serviceId: service.id,
        storeId: service.storeId,
        base: safeBase,
        surcharge: safeSurcharge,
        total,
        valid,
        hasError,
      };
      byServiceId.set(service.id, entry);
      return entry;
    });

    return { entries, byServiceId, issues };
  }, [services, materialPurchases, financialPayments, financeSettings, financeAsOfDate, isClient]);

  const notaFiscalPublicTotals = notaFiscalComputation.entries;
  const financeCalculationIssues = notaFiscalComputation.issues;

  // Registra erros de cálculo uma única vez por ocorrência para diagnóstico sem inundar o console.
  useEffect(() => {
    if (isClient || financeCalculationIssues.length === 0) return;
    for (const issue of financeCalculationIssues) {
      const key = `${issue.scope}::${issue.serviceId}::${issue.purchaseId || ''}::${issue.message}`;
      if (!loggedFinanceErrorKeysRef.current.has(key)) {
        loggedFinanceErrorKeysRef.current.add(key);
        console.error('[Finance] Erro isolado no cálculo financeiro:', issue);
      }
    }
  }, [isClient, financeCalculationIssues]);

  // Sincronização segura e econômica do total agregado público da Nota Fiscal.
  // - Não executa migração em massa nem gravações repetidas ao abrir a tela do ADM.
  // - Só grava quando o cálculo é válido, sem erro, e houve alteração real após a carga inicial.
  // - Evita gravações duplicadas durante re-renderizações e atualizações do React.
  useEffect(() => {
    if (
      !authReady ||
      user?.role !== 'admin' ||
      user.status !== 'active' ||
      !user.id ||
      !financeDataLoaded ||
      financeDataLoading ||
      financeDataError
    ) {
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }

    // Na primeira carga concluída da sessão ADM, apenas memoriza a linha de base sem gravar no Firestore.
    if (publicNfBaselineUidRef.current !== user.id) {
      publicNfBaselineUidRef.current = user.id;
      publicNfBaselineTotalsRef.current.clear();
      publicNfLastSyncedTotalsRef.current.clear();
      publicNfInFlightKeysRef.current.clear();

      for (const service of services) {
        if (typeof service.publicNotaFiscalTotal === 'number' && Number.isFinite(service.publicNotaFiscalTotal)) {
          publicNfLastSyncedTotalsRef.current.set(service.id, service.publicNotaFiscalTotal);
        }
      }
      for (const item of notaFiscalPublicTotals) {
        if (item.valid && !item.hasError && !publicNfNewServiceIdsRef.current.has(item.serviceId)) {
          publicNfBaselineTotalsRef.current.set(item.serviceId, item.total);
        }
      }
    }

    let active = true;
    const currentById = new Map(services.map((service): [string, ServiceRecord] => [service.id, service]));

    const pending = notaFiscalPublicTotals.filter((item) => {
      // Bloqueia gravação de qualquer cálculo com erro ou valor inválido.
      if (!item.valid || item.hasError || !Number.isFinite(item.total) || item.total < 0) {
        return false;
      }

      const current = currentById.get(item.serviceId);
      if (!current) return false;

      const roundedTotal = Math.round((item.total + Number.EPSILON) * 100) / 100;
      const syncKey = `${item.serviceId}::${roundedTotal.toFixed(2)}`;

      if (publicNfInFlightKeysRef.current.has(syncKey)) {
        return false;
      }

      const savedTotal =
        typeof current.publicNotaFiscalTotal === 'number' && Number.isFinite(current.publicNotaFiscalTotal)
          ? current.publicNotaFiscalTotal
          : undefined;

      // Se já corresponde ao valor salvo no documento ou ao último valor sincronizado na sessão, não grava.
      if (savedTotal !== undefined && Math.abs(savedTotal - roundedTotal) <= 0.009) {
        publicNfLastSyncedTotalsRef.current.set(item.serviceId, roundedTotal);
        publicNfBaselineTotalsRef.current.set(item.serviceId, roundedTotal);
        publicNfNewServiceIdsRef.current.delete(item.serviceId);
        return false;
      }

      const lastSynced = publicNfLastSyncedTotalsRef.current.get(item.serviceId);
      if (lastSynced !== undefined && Math.abs(lastSynced - roundedTotal) <= 0.009) {
        return false;
      }

      // Evita atualizar em massa documentos antigos na abertura ou quando o snapshot remoto
      // de serviços chega depois dos dados financeiros: só grava quando houve mudança real
      // em relação à linha de base já memorizada para o serviço na sessão.
      const baseline = publicNfBaselineTotalsRef.current.get(item.serviceId);
      if (baseline === undefined) {
        // Serviço criado nesta sessão precisa publicar o primeiro total, mesmo sem linha de base.
        if (publicNfNewServiceIdsRef.current.has(item.serviceId)) return true;
        // Se já havia um total público salvo e o cálculo ficou válido após uma inconsistência,
        // permite corrigir somente esse documento, sem migrar em massa os demais serviços antigos.
        if (lastSynced !== undefined && Math.abs(lastSynced - roundedTotal) > 0.009) return true;
        publicNfBaselineTotalsRef.current.set(item.serviceId, roundedTotal);
        return false;
      }
      return Math.abs(baseline - roundedTotal) > 0.009;
    });

    if (pending.length === 0) return;

    const publishTotals = async () => {
      for (const item of pending) {
        if (!active) return;
        const roundedTotal = Math.round((item.total + Number.EPSILON) * 100) / 100;
        const syncKey = `${item.serviceId}::${roundedTotal.toFixed(2)}`;
        publicNfInFlightKeysRef.current.add(syncKey);

        try {
          const ok = await saveCloudServicePublicNotaFiscalTotal(item.serviceId, item.storeId, roundedTotal);
          if (ok) {
            publicNfLastSyncedTotalsRef.current.set(item.serviceId, roundedTotal);
            publicNfBaselineTotalsRef.current.set(item.serviceId, roundedTotal);
            publicNfNewServiceIdsRef.current.delete(item.serviceId);
            if (active) {
              setServices((prev) => {
                const idx = prev.findIndex((s) => s.id === item.serviceId);
                if (idx === -1) return prev;
                const target = prev[idx];
                if (
                  typeof target.publicNotaFiscalTotal === 'number' &&
                  Math.abs(target.publicNotaFiscalTotal - roundedTotal) <= 0.009
                ) {
                  return prev;
                }
                const next = [...prev];
                next[idx] = { ...target, publicNotaFiscalTotal: roundedTotal };
                return next;
              });
            }
          } else {
            console.error('[Finance] O Firestore recusou a sincronização de publicNotaFiscalTotal:', {
              serviceId: item.serviceId,
              storeId: item.storeId,
            });
          }
        } catch (error) {
          console.error('[Finance] Falha ao sincronizar publicNotaFiscalTotal:', {
            serviceId: item.serviceId,
            storeId: item.storeId,
            error,
          });
        } finally {
          publicNfInFlightKeysRef.current.delete(syncKey);
        }
      }
    };

    void publishTotals();
    return () => { active = false; };
  }, [
    authReady,
    user?.id,
    user?.role,
    user?.status,
    financeDataLoaded,
    financeDataLoading,
    financeDataError,
    services,
    notaFiscalPublicTotals,
  ]);

  // --- Financial Summary Calculation ---
  const summary: FinancialSummary = useMemo(() => {
    const safeNonNegative = (value: unknown): number =>
      typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;

    let totalCharged = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let totalDebits = 0;

    filteredServices.forEach((service) => {
      const charged = safeNonNegative(service.valueCharged);
      const paid = safeNonNegative(service.valuePaid);
      const debit = safeNonNegative(service.valueDebit);
      totalCharged += charged;
      totalPaid += paid;
      totalDebits += debit;
      const balance = (charged + debit) - paid;
      if (balance > 0 && service.paymentStatus !== 'cancelado') totalPending += balance;
    });

    let totalNotaFiscalBase = 0;
    let totalImpostoNF = 0;
    let totalNotaFiscal = 0;

    if (isClient) {
      // Cliente recebe somente o total agregado, sem a composição interna.
      totalNotaFiscal = filteredServices.reduce((sum, service) => {
        try {
          if (typeof service.publicNotaFiscalTotal === 'number' && Number.isFinite(service.publicNotaFiscalTotal) && service.publicNotaFiscalTotal >= 0) {
            return sum + service.publicNotaFiscalTotal;
          }
          const debit = safeNonNegative(service.valueDebit);
          return sum + debit * 1.38;
        } catch (error) {
          console.error('[Finance] Falha ao somar Nota Fiscal do cliente:', { serviceId: service.id, error });
          return sum;
        }
      }, 0);
    } else {
      // Reaproveita os resultados já validados e protegidos contra exceções de notaFiscalComputation.
      for (const service of filteredServices) {
        const entry = notaFiscalComputation.byServiceId.get(service.id);
        if (!entry || !entry.valid || entry.hasError) continue;
        totalNotaFiscalBase += entry.base;
        totalImpostoNF += entry.surcharge;
      }
      totalNotaFiscal = totalNotaFiscalBase + totalImpostoNF;
    }

    const totalGross = totalCharged + totalDebits;
    const paidPercentage = totalGross > 0 ? (totalPaid / totalGross) * 100 : 0;
    return {
      totalCharged,
      totalPaid,
      totalPending,
      totalDebits,
      netBalance: totalCharged - totalDebits,
      paidPercentage,
      totalServicesCount: filteredServices.length,
      totalNotaFiscal,
      totalNotaFiscalBase: isClient ? 0 : totalNotaFiscalBase,
      totalImpostoNF: isClient ? 0 : totalImpostoNF,
    };
  }, [filteredServices, isClient, notaFiscalComputation]);

  const batchPaymentOptions = useMemo(() => {
    const settings: FinanceSettings = financeSettings ?? {
      enabled: false, ratePercent: 38, intervalDays: 30
    };
    return filteredServices
      .filter(service => service.paymentStatus !== 'cancelado')
      .flatMap(service => {
        try {
          const balance = calculateServiceFinancialBalance(
            service, materialPurchases, financialPayments, settings
          );
          if (balance.laborBalance <= 0.009 && balance.materialBalance <= 0.009) return [];
          return [{
            service,
            laborBalance: balance.laborBalance,
            materialBalance: balance.materialBalance
          }];
        } catch (error) {
          console.error('[Pagamentos] Serviço excluído da seleção por inconsistência financeira:', {
            serviceId: service.id, error
          });
          return [];
        }
      });
  }, [filteredServices, materialPurchases, financialPayments, financeSettings]);

  const overduePendingSummary = useMemo(() => {
    return getOverduePendingSummary(userServices, 30);
  }, [userServices]);

  // Conta recibos gerados e novos anexos, sem duplicar o mesmo comprovante.
  const totalComprovantesCount = useMemo(() => {
    const serviceIds = new Set(userServices.map((service) => service.id));
    const receiptsById = new Map<string, GeneratedReceipt>();

    userServices.forEach((service) => {
      (service.receipts || []).forEach((receipt) => {
        receiptsById.set(receipt.id, receipt);
      });
      if (service.consolidatedReceipt) {
        receiptsById.set(service.consolidatedReceipt.id, service.consolidatedReceipt);
      }
    });

    loadGeneratedReceipts().forEach((receipt) => {
      if (serviceIds.has(receipt.serviceId)) {
        receiptsById.set(receipt.id, receipt);
      }
    });

    const receipts = Array.from(receiptsById.values());

    const newReceipts = receipts.filter((receipt) => {
      const generatedAt = Date.parse(receipt.generatedAt || '');
      return Number.isFinite(generatedAt) && generatedAt > sectionSeenAt.comprovantes;
    }).length;

    const receiptPhotoUrls = new Set(
      receipts
        .map((receipt) => receipt.photoUrl)
        .filter((url): url is string => Boolean(url))
    );

    const newPhotos = userServices.reduce((total, service) => {
      const count = (service.photos || []).filter((photo) => {
        const uploadedAt = Date.parse(photo.uploadedAt || '');
        return (
          Number.isFinite(uploadedAt) &&
          uploadedAt > sectionSeenAt.comprovantes &&
          !receiptPhotoUrls.has(photo.dataUrl)
        );
      }).length;

      return total + count;
    }, 0);

    return newReceipts + newPhotos;
  }, [userServices, sectionSeenAt.comprovantes]);
  const handleFilterOverduePending = () => {
    setStatusFilter('pendente_30d');
    const tableEl = document.getElementById('services-table-section');
    if (tableEl) {
      tableEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Active store object name if filtered
  const activeStore = stores.find(st => st.id === selectedStoreId);

  // Helper: Synchronize every admin action with associated client CNPJ/CPF profiles
  const logAdminActionSync = (
    actionName: string,
    details: string,
    storeCnpj?: string,
    storeName?: string
  ) => {
    const docLabel = storeCnpj ? ` [${storeCnpj}]` : '';
    const nameLabel = storeName ? ` â€¢ ${storeName}` : '';
    const fullDetails = `${details}${docLabel}${nameLabel}`;

    const updatedLogs = addSyncLog({
      timestamp: new Date().toISOString(),
      action: actionName,
      itemCount: 1,
      status: 'success',
      details: fullDetails,
    });
    setSyncLogs(updatedLogs);

    // Synchronize client profiles with latest store and service definitions
    syncStoresWithUserProfiles(stores);
  };

  // --- Handlers: Service Management ---
  const handleOpenNewService = (storeId?: string) => {
    if (isClient) return;
    setServiceToEdit(null);
    setInitialStoreIdForService(storeId);
    setIsServiceModalOpen(true);
  };

  const handleEditService = (service: ServiceRecord) => {
    if (isClient) return;
    setServiceToEdit(service);
    setIsServiceModalOpen(true);
  };

  const handleSaveService = (serviceData: Partial<ServiceRecord>) => {
    if (isClient) return;
    if (serviceToEdit) {
      // Edit existing
      const targetStore = stores.find(st => st.id === (serviceData.storeId || serviceToEdit.storeId));
      let updatedRecord: ServiceRecord = {
        ...serviceToEdit,
        ...serviceData,
        storeId: targetStore ? targetStore.id : (serviceData.storeId || serviceToEdit.storeId),
        storeName: targetStore ? targetStore.nomeFantasia : (serviceData.storeName || serviceToEdit.storeName),
        storeCnpj: targetStore ? targetStore.cnpj : (serviceData.storeCnpj || serviceToEdit.storeCnpj),
        updatedAt: new Date().toISOString(),
      } as ServiceRecord;
      const targetStoreForReceipt = stores.find((store) => store.id === updatedRecord.storeId);
      updatedRecord = finalizePaidServiceRecord(updatedRecord, serviceToEdit, user?.email || 'Administrador', targetStoreForReceipt);

      const updatedList = services.map((s) => {
        if (s.id === serviceToEdit.id) {
          return updatedRecord;
        }
        return s;
      });
      setServices(updatedList);
      saveCloudService(updatedRecord).catch(() => {});

      addNotificationRecord({
        title: 'ServiÃ§o Atualizado ðŸ“',
        body: `O serviÃ§o "${updatedRecord.description}" foi atualizado com sucesso e sincronizado.`,
        type: 'status',
        serviceId: serviceToEdit.id,
        storeId: updatedRecord.storeId,
      });

      logAdminActionSync(
        'ServiÃ§o Atualizado',
        `ServiÃ§o "${updatedRecord.description}" alterado com efeito imediato no perfil do cliente`,
        updatedRecord.storeCnpj,
        updatedRecord.storeName
      );
    } else {
      // Create new service
      const targetStore = stores.find(st => st.id === serviceData.storeId) || stores[0];
      if (!targetStore) {
        window.alert('Cadastre um estabelecimento antes de criar um serviÃ§o.');
        return;
      }
      const newId = `serv_${Date.now()}`;
      let newRecord: ServiceRecord = {
        id: newId,
        storeId: targetStore.id,
        storeName: targetStore.nomeFantasia,
        storeCnpj: targetStore.cnpj,
        date: serviceData.date || new Date().toISOString().slice(0, 10),
        description: serviceData.description || 'Novo ServiÃ§o',
        category: serviceData.category || 'Geral',
        valueCharged: serviceData.valueCharged || 0,
        valuePaid: serviceData.valuePaid || 0,
        valueDebit: serviceData.valueDebit || 0,
        paymentStatus: serviceData.paymentStatus || 'pendente',
        executionStatus: serviceData.executionStatus || 'iniciado',
        progressPercent: serviceData.executionStatus === 'finalizado' ? 100 : (serviceData.progressPercent ?? 0),
        paymentMethod: serviceData.paymentMethod || 'PIX',
        dueDate: serviceData.dueDate,
        notes: serviceData.notes,
        photos: serviceData.photos || [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      newRecord = finalizePaidServiceRecord(newRecord, undefined, user?.email || 'Administrador', targetStore);

      // Marca o serviço recém-criado para publicar seu primeiro total público após o cálculo financeiro.
      publicNfNewServiceIdsRef.current.add(newId);
      setServices([newRecord, ...services]);
      saveCloudService(newRecord).catch(() => {});
      playAppNotificationSound('service');

      // Native mobile & browser alert
      addNotificationRecord({
        title: 'Novo Registro de ServiÃ§o! ðŸ“‹',
        body: `ServiÃ§o "${newRecord.description}" (${formatCurrency(newRecord.valueCharged)}) adicionado para ${newRecord.storeName}.`,
        type: 'novo_servico',
        serviceId: newId,
        storeId: targetStore.id,
      });

      logAdminActionSync(
        'ServiÃ§o Cadastrado',
        `Novo serviÃ§o "${newRecord.description}" (${formatCurrency(newRecord.valueCharged)}) vinculado e sincronizado`,
        newRecord.storeCnpj,
        newRecord.storeName
      );
    }
  };

  const handleDeleteService = (serviceId: string) => {
    if (isClient) return;
    const target = services.find(s => s.id === serviceId);
    setServices(prev => prev.filter(s => s.id !== serviceId));
    deleteCloudService(serviceId).catch(() => {});
    if (selectedServiceForPhoto?.id === serviceId) setSelectedServiceForPhoto(null);

    if (target) {
      logAdminActionSync(
        'ServiÃ§o ExcluÃ­do',
        `ServiÃ§o "${target.description}" removido e sincronizado com o perfil`,
        target.storeCnpj,
        target.storeName
      );
    }
  };

  // --- Handlers: Quick Debit Addition ---
  const handleOpenDebitModal = (service: ServiceRecord) => {
    if (isClient) return;
    setSelectedServiceForDebit(service);
    setIsDebitModalOpen(true);
  };

  const handleConfirmDebit = (service: ServiceRecord, additionalDebit: number, reason: string) => {
    if (isClient) return;
    const updatedDebit = (service.valueDebit || 0) + additionalDebit;
    const noteAppend = reason ? ` [DÃ©bito +${formatCurrency(additionalDebit)}: ${reason}]` : '';

    let updatedList = services.map<ServiceRecord>((s) => {
      if (s.id === service.id) {
        const newTotalDue = (s.valueCharged || 0) + updatedDebit;
        return {
          ...s,
          valueDebit: updatedDebit,
          paymentStatus: (s.valuePaid || 0) >= newTotalDue ? 'pago' : 'parcial',
          notes: s.notes ? s.notes + noteAppend : noteAppend.trim(),
          updatedAt: new Date().toISOString(),
        };
      }
      return s;
    });

    let updated = updatedList.find((s) => s.id === service.id);
    if (updated) {
      updated = finalizePaidServiceRecord(updated, service, user?.email || 'Administrador', stores.find((store) => store.id === service.storeId));
      updatedList = updatedList.map((item) => item.id === service.id ? updated! : item);
      saveCloudService(updated).catch(() => {});
    }
    setServices(updatedList);
    saveServices(updatedList);
    playAppNotificationSound('debit');

    // Notification alert
    addNotificationRecord({
      title: 'Valor de DÃ©bito Acrescentado! âš ï¸',
      body: `+${formatCurrency(additionalDebit)} adicionado ao serviÃ§o "${service.description}" (${service.storeName}). Motivo: ${reason || 'Custos extras'}.`,
      type: 'debito',
      serviceId: service.id,
      storeId: service.storeId,
    });

    logAdminActionSync(
      'DÃ©bito Acrescentado',
      `DÃ©bito de +${formatCurrency(additionalDebit)} acrescentado ao serviÃ§o "${service.description}". Saldo atualizado`,
      service.storeCnpj,
      service.storeName
    );
  };

  // --- Handlers: Quick Payment Addition ---
  const handleOpenPaymentModal = (service: ServiceRecord) => {
    if (isClient) return;
    setSelectedServiceForPayment(service);
    setIsPaymentModalOpen(true);
  };

  const handleConfirmPayment = async (
    service: ServiceRecord,
    laborAmount: number,
    materialAmount: number,
    method: PaymentMethod,
    paymentDate: string
  ): Promise<boolean> => {
    if (isClient || !user?.id || !auth.currentUser?.emailVerified) return false;

    const now = new Date().toISOString();
    const paymentId = `finpay_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const settings: FinanceSettings = financeSettings ?? {
      enabled: false, ratePercent: 38, intervalDays: 30
    };

    let financialRecordPersisted = false;
    try {
      const allocations: PaymentAllocationRecord[] = [];
      if (laborAmount > 0) {
        allocations.push(...allocateLaborPayment({
          paymentId, amount: laborAmount, service, payments: financialPayments
        }));
      }
      if (materialAmount > 0) {
        allocations.push(...allocateMaterialPayment({
          paymentId, amount: materialAmount, service, purchases: materialPurchases,
          payments: financialPayments, settings, asOfDate: now
        }));
      }

      const totalReceived = Math.round((laborAmount + materialAmount) * 100) / 100;
      if (totalReceived <= 0 || allocations.length === 0) return false;

      const financialPayment: FinancialPaymentRecord = {
        id: paymentId, storeId: service.storeId, amount: totalReceived, method,
        date: paymentDate, recordedAt: now, allocations
      };

      // Persistência privada primeiro: a UI só confirma depois do retorno positivo do Firestore.
      const updatedPayments = [...financialPayments, financialPayment];
      const updatedBalance = calculateServiceFinancialBalance(
        service, materialPurchases, updatedPayments, settings, now
      );
      const saved = await saveCloudFinancialPayment(financialPayment);
      if (!saved) return false;
      financialRecordPersisted = true;
      setFinancialPayments(updatedPayments);
      const isPaidInFull = updatedBalance.totalDue <= 0.009;
      const priorHistory: PaymentInstallment[] = service.paymentHistory?.length
        ? [...service.paymentHistory]
        : (service.valuePaid || 0) > 0
          ? [{ id: `pay_legacy_${service.id}`, amount: service.valuePaid, method: service.paymentMethod || 'Outro', date: service.paidDate || service.date, recordedAt: service.updatedAt || service.createdAt }]
          : [];
      const newPayment: PaymentInstallment = {
        id: paymentId, amount: totalReceived, method, date: paymentDate, recordedAt: now
      };
      const paymentHistory = [...priorHistory, newPayment];
      const totalFinancialCharged = updatedBalance.laborTotal + updatedBalance.materialTotal;
      const targetStore = stores.find(store => store.id === service.storeId);
      const paymentReceipt: GeneratedReceipt = {
        id: `receipt_payment_${paymentId}`, receiptNumber: generateReceiptNumber(),
        serviceId: service.id, serviceDescription: service.description,
        storeId: service.storeId, storeName: service.storeName, storeCnpj: service.storeCnpj,
        clientOwnerEmail: targetStore?.ownerEmail || targetStore?.email || '',
        amountReceived: totalReceived, totalServiceCharged: totalFinancialCharged,
        totalServicePaidBefore: Math.max(0, totalFinancialCharged - updatedBalance.totalDue - totalReceived),
        newRemainingBalance: updatedBalance.totalDue, paymentMethod: method,
        paymentDate, notes: 'Recibo de pagamento com valores separados por categoria.',
        generatedAt: now, generatedBy: user.email || 'Administrador', paymentHistory
      };
      saveNewGeneratedReceipt(paymentReceipt);

      let updatedRecord: ServiceRecord = {
        ...service, valuePaid: (service.valuePaid || 0) + totalReceived,
        paymentStatus: isPaidInFull ? 'pago' : 'parcial', paymentMethod: method,
        paidDate: isPaidInFull ? paymentDate : service.paidDate, paymentHistory,
        receipts: [...(service.receipts || []), paymentReceipt], updatedAt: now
      };
      if (isPaidInFull) {
        const methods = [...new Set(paymentHistory.map(item => item.method))];
        const consolidatedReceipt: GeneratedReceipt = {
          id: `receipt_consolidated_${service.id}_${paymentId}`,
          receiptNumber: generateReceiptNumber(), serviceId: service.id,
          serviceDescription: service.description, storeId: service.storeId,
          storeName: service.storeName, storeCnpj: service.storeCnpj,
          clientOwnerEmail: targetStore?.ownerEmail || targetStore?.email || '',
          amountReceived: totalFinancialCharged, totalServiceCharged: totalFinancialCharged,
          totalServicePaidBefore: 0, newRemainingBalance: 0,
          paymentMethod: methods.length === 1 ? methods[0] : 'Outro',
          paymentDate, notes: 'Comprovante consolidado de quitação com rateio financeiro por categoria.',
          generatedAt: now, generatedBy: user.email || 'Administrador',
          paymentHistory, isConsolidated: true
        };
        updatedRecord = { ...updatedRecord, consolidatedReceipt };
        saveNewGeneratedReceipt(consolidatedReceipt);
        const receiptNotification = createClientReceiptNotification({ receipt: consolidatedReceipt, store: targetStore });
        saveCloudNotification({ ...receiptNotification, storeId: service.storeId, audience: 'client' }).catch(error => {
          console.warn('[Comprovantes] Falha ao enviar comprovante consolidado ao cliente:', error);
        });
      }
      setServices(current => current.map(item => item.id === service.id ? updatedRecord : item));
      saveServices(services.map(item => item.id === service.id ? updatedRecord : item));
      const serviceSaved = await saveCloudService(updatedRecord);
      if (!serviceSaved) {
        console.warn('[Pagamento] Pagamento financeiro foi salvo, mas a atualização complementar do serviço não confirmou.');
      }

      playAppNotificationSound('payment');
      try { confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } }); } catch { /* ignora falha visual */ }
      addNotificationRecord({
        title: 'Pagamento Recebido!',
        body: `Recebido ${formatCurrency(totalReceived)} (${formatCurrency(laborAmount)} mão de obra + ${formatCurrency(materialAmount)} materiais) via ${method} para "${service.description}".`,
        type: 'pagamento', serviceId: service.id, storeId: service.storeId
      });
      logAdminActionSync(
        'Pagamento Confirmado',
        `Recebido ${formatCurrency(totalReceived)}: ${formatCurrency(laborAmount)} mão de obra e ${formatCurrency(materialAmount)} materiais.`,
        service.storeCnpj, service.storeName
      );
      return true;
    } catch (error) {
      console.error('[Pagamento] Falha ao registrar pagamento financeiro:', error);
      // Evita induzir o usuário a repetir um recebimento que já foi persistido.
      return financialRecordPersisted;
    }
  };

  const handleConfirmBatchPayment = async (
    selectedServiceIds: string[],
    laborAmount: number,
    materialAmount: number,
    method: PaymentMethod,
    paymentDate: string
  ): Promise<boolean> => {
    if (
      isClient ||
      !user?.id ||
      !auth.currentUser?.emailVerified ||
      !financeDataLoaded ||
      financeDataLoading ||
      Boolean(financeDataError) ||
      !Array.isArray(selectedServiceIds) ||
      selectedServiceIds.length === 0
    ) return false;

    const now = new Date().toISOString();
    const todayDate = now.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) ||
        !Number.isFinite(new Date(`${paymentDate}T12:00:00`).getTime()) ||
        paymentDate > todayDate) {
      throw new Error('Informe uma data de recebimento válida, igual ou anterior a hoje.');
    }
    const paymentEventDate = new Date(`${paymentDate}T23:59:59.999`).toISOString();
    const paymentId = `finpay_batch_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const selectedIdSet = new Set(selectedServiceIds);
    const selectedServices = services.filter(service =>
      selectedIdSet.has(service.id) && service.paymentStatus !== 'cancelado'
    );
    if (selectedServices.length === 0) return false;

    const selectedStoreIds = [...new Set(selectedServices.map(service => service.storeId))];
    const settings: FinanceSettings = financeSettings ?? {
      enabled: false, ratePercent: 38, intervalDays: 30
    };

    try {
      const allocations = allocateBatchPayment({
        paymentId,
        selectedStoreIds,
        selectedServiceIds: selectedServices.map(service => service.id),
        laborAmount,
        materialAmount,
        services: selectedServices,
        purchases: materialPurchases,
        payments: financialPayments,
        settings,
        asOfDate: now
      });

      for (const allocation of allocations) {
        if (allocation.sourceType === 'material_purchase') {
          const purchase = materialPurchases.find(item => item.id === allocation.sourceId);
          if (purchase && paymentDate < purchase.createdAt.slice(0, 10)) {
            throw new Error('A data do recebimento não pode ser anterior à data da compra de material abatida.');
          }
        }
      }

      const allocationsByStore = new Map<string, PaymentAllocationRecord[]>();
      allocations.forEach(allocation => {
        const list = allocationsByStore.get(allocation.storeId) || [];
        list.push(allocation);
        allocationsByStore.set(allocation.storeId, list);
      });

      const pendingRecords: FinancialPaymentRecord[] = [];
      for (const [storeId, storeAllocations] of allocationsByStore.entries()) {
        const storePaymentId = storeAllocations[0].paymentId;
        pendingRecords.push({
          id: storePaymentId,
          storeId,
          amount: Math.round(storeAllocations.reduce((sum, item) => sum + item.amount, 0) * 100) / 100,
          method,
          date: paymentEventDate,
          recordedAt: now,
          allocations: storeAllocations
        });
      }

      // Grava todos os documentos do rateio em uma única operação atômica:
      // ou todos os grupos por loja são persistidos, ou nenhum é confirmado.
      const allSaved = await saveCloudFinancialPayments(pendingRecords);
      if (!allSaved) return false;
      const persistedRecords = pendingRecords;
      const persistedServiceIds = new Set(
        persistedRecords.flatMap(record => record.allocations.map(allocation => allocation.serviceId))
      );
      const updatedPayments = [...financialPayments, ...persistedRecords];
      setFinancialPayments(updatedPayments);

      const updatedRecords: ServiceRecord[] = [];
      for (const service of selectedServices) {
        if (!persistedServiceIds.has(service.id)) continue;
        const serviceAllocations = persistedRecords.flatMap(record =>
          record.allocations.filter(allocation =>
            allocation.serviceId === service.id && allocation.storeId === service.storeId
          )
        );
        const received = Math.round(serviceAllocations.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
        if (received <= 0) continue;

        const updatedBalance = calculateServiceFinancialBalance(
          service, materialPurchases, updatedPayments, settings, paymentEventDate
        );
        const isPaidInFull = updatedBalance.totalDue <= 0.009;
        const priorHistory: PaymentInstallment[] = service.paymentHistory?.length
          ? [...service.paymentHistory]
          : (service.valuePaid || 0) > 0
            ? [{
                id: `pay_legacy_${service.id}`,
                amount: service.valuePaid,
                method: service.paymentMethod || 'Outro',
                date: service.paidDate || service.date,
                recordedAt: service.updatedAt || service.createdAt
              }]
            : [];
        const servicePaymentId = `${paymentId}_${service.id}`;
        const paymentHistory = [...priorHistory, {
          id: servicePaymentId,
          amount: received,
          method,
          date: paymentDate,
          recordedAt: now
        }];
        const totalFinancialCharged = updatedBalance.laborTotal + updatedBalance.materialTotal;
        const targetStore = stores.find(store => store.id === service.storeId);
        const paymentReceipt: GeneratedReceipt = {
          id: `receipt_payment_${servicePaymentId}`,
          receiptNumber: generateReceiptNumber(),
          serviceId: service.id,
          serviceDescription: service.description,
          storeId: service.storeId,
          storeName: service.storeName,
          storeCnpj: service.storeCnpj,
          clientOwnerEmail: targetStore?.ownerEmail || targetStore?.email || '',
          amountReceived: received,
          totalServiceCharged: totalFinancialCharged,
          totalServicePaidBefore: Math.max(0, totalFinancialCharged - updatedBalance.totalDue - received),
          newRemainingBalance: updatedBalance.totalDue,
          paymentMethod: method,
          paymentDate,
          notes: 'Recebimento distribuído em lote, com rateio separado por categoria.',
          generatedAt: now,
          generatedBy: user.email || 'Administrador',
          paymentHistory
        };
        saveNewGeneratedReceipt(paymentReceipt);

        let updatedService: ServiceRecord = {
          ...service,
          valuePaid: (service.valuePaid || 0) + received,
          paymentStatus: isPaidInFull ? 'pago' : 'parcial',
          paymentMethod: method,
          paidDate: isPaidInFull ? paymentDate : service.paidDate,
          paymentHistory,
          receipts: [...(service.receipts || []), paymentReceipt],
          updatedAt: now
        };

        if (isPaidInFull) {
          const methods = [...new Set(paymentHistory.map(item => item.method))];
          const consolidatedReceipt: GeneratedReceipt = {
            id: `receipt_consolidated_${service.id}_${servicePaymentId}`,
            receiptNumber: generateReceiptNumber(),
            serviceId: service.id,
            serviceDescription: service.description,
            storeId: service.storeId,
            storeName: service.storeName,
            storeCnpj: service.storeCnpj,
            clientOwnerEmail: targetStore?.ownerEmail || targetStore?.email || '',
            amountReceived: totalFinancialCharged,
            totalServiceCharged: totalFinancialCharged,
            totalServicePaidBefore: 0,
            newRemainingBalance: 0,
            paymentMethod: methods.length === 1 ? methods[0] : 'Outro',
            paymentDate,
            notes: 'Comprovante consolidado após recebimento distribuído em lote.',
            generatedAt: now,
            generatedBy: user.email || 'Administrador',
            paymentHistory,
            isConsolidated: true
          };
          updatedService = { ...updatedService, consolidatedReceipt };
          saveNewGeneratedReceipt(consolidatedReceipt);
          const receiptNotification = createClientReceiptNotification({
            receipt: consolidatedReceipt,
            store: targetStore
          });
          saveCloudNotification({
            ...receiptNotification,
            storeId: service.storeId,
            audience: 'client'
          }).catch(error => {
            console.warn('[Comprovantes] Falha ao enviar comprovante consolidado do rateio em lote:', error);
          });
        }

        updatedRecords.push(updatedService);
        addNotificationRecord({
          title: 'Pagamento Recebido!',
          body: `Recebido ${formatCurrency(received)} via ${method} para "${service.description}", distribuído por categoria.`,
          type: 'pagamento',
          serviceId: service.id,
          storeId: service.storeId
        });
        logAdminActionSync(
          'Pagamento em Lote Confirmado',
          `Recebido ${formatCurrency(received)} com rateio cronológico por categoria no serviço "${service.description}".`,
          service.storeCnpj,
          service.storeName
        );
      }

      if (updatedRecords.length > 0) {
        const updatedById = new Map(updatedRecords.map(record => [record.id, record]));
        const nextServices = services.map(service => updatedById.get(service.id) || service);
        setServices(nextServices);
        saveServices(nextServices);
        const cloudResults = await Promise.all(
          updatedRecords.map(record => saveCloudService(record))
        );
        if (cloudResults.some(saved => !saved)) {
          console.warn('[Pagamento em lote] Um ou mais serviços não confirmaram a sincronização complementar; os pagamentos financeiros privados já foram gravados.');
        }
      }

      playAppNotificationSound('payment');
      try { confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } }); } catch { /* ignora falha visual */ }
      return persistedRecords.length === pendingRecords.length;
    } catch (error) {
      console.error('[Pagamento em lote] Falha ao distribuir recebimento:', error);
      throw error;
    }
  };

  const handleSaveFinanceSettings = async (enabled: boolean, ratePercent: number, intervalDays: number): Promise<boolean> => {
    if (isClient || !auth.currentUser?.emailVerified || auth.currentUser.email?.toLowerCase() !== 'empreiteirosaminesoficial@gmail.com') return false;
    if (!Number.isFinite(ratePercent) || ratePercent < 0 || !Number.isFinite(intervalDays) || intervalDays <= 0) return false;
    const now = new Date().toISOString();
    const nextSettings: FinanceSettings = {
      enabled, ratePercent, intervalDays,
      activationDate: enabled && !financeSettings?.enabled
        ? now
        : (financeSettings?.activationDate || (enabled ? now : undefined)),
      updatedAt: now, updatedBy: user?.email || undefined
    };
    const saved = await saveCloudFinanceSettings(nextSettings);
    if (saved) setFinanceSettings(nextSettings);
    return saved;
  };

  // --- Handlers: Status Dropdown Quick Change ---
  const handleStatusChange = (service: ServiceRecord, newStatus: PaymentStatus) => {
    if (isClient) return;
    // Quitação agora exige rateio financeiro explícito por categoria.
    if (newStatus === 'pago') {
      handleOpenPaymentModal(service);
      return;
    }
    const now = new Date().toISOString();
    const totalDue = (service.valueCharged || 0) + (service.valueDebit || 0);
    let paymentHistory: PaymentInstallment[] = service.paymentHistory?.length
      ? [...service.paymentHistory]
      : (service.valuePaid || 0) > 0
        ? [{ id: `pay_legacy_${service.id}`, amount: service.valuePaid, method: service.paymentMethod || 'Outro', date: service.paidDate || service.date, recordedAt: service.updatedAt || service.createdAt }]
        : [];
    let updatedRecord: ServiceRecord = {
      ...service,
      paymentStatus: newStatus,
      valuePaid: service.valuePaid,
      paidDate: service.paidDate,
      paymentHistory,
      updatedAt: now,
    };
    const updatedList = services.map((item) => item.id === service.id ? updatedRecord : item);
    setServices(updatedList);
    saveServices(updatedList);
    saveCloudService(updatedRecord).catch(() => {});

    logAdminActionSync(
      'Status Atualizado',
      `Status do serviÃ§o "${service.description}" alterado para "${newStatus.toUpperCase()}"`,
      service.storeCnpj,
      service.storeName
    );
  };

  // --- Handlers: Photos Management ---
  const handleViewPhotos = (service: ServiceRecord) => {
    setSelectedServiceForPhoto(service);
    setIsPhotoModalOpen(true);
  };

  const handleAddPhotosToService = (serviceId: string, newPhotos: ServicePhoto[]) => {
    if (isClient) return;
    const updatedList = services.map((s) => {
      if (s.id === serviceId) {
        const mergedPhotos = [...(s.photos || []), ...newPhotos];
        return {
          ...s,
          photos: mergedPhotos,
          updatedAt: new Date().toISOString(),
        };
      }
      return s;
    });

    setServices(updatedList);
    const currentSelected = updatedList.find(s => s.id === serviceId);
    if (currentSelected) {
      setSelectedServiceForPhoto(currentSelected);
      saveCloudService(currentSelected).catch((error) => console.warn('[ServiÃ§os] Falha ao sincronizar fotos anexadas:', error));
    }

    addNotificationRecord({
      title: 'Fotos Anexadas ao ServiÃ§o ðŸ“·',
      body: `${newPhotos.length} foto(s) anexada(s) com sucesso ao serviÃ§o.`,
      type: 'status',
      serviceId,
      storeId: currentSelected?.storeId,
    });

    logAdminActionSync(
      'Fotos Sincronizadas',
      `${newPhotos.length} foto(s) anexada(s) ao serviÃ§o "${currentSelected?.description || ''}"`,
      currentSelected?.storeCnpj,
      currentSelected?.storeName
    );
  };

  const handleDeletePhotoFromService = (serviceId: string, photoId: string) => {
    if (isClient) return;
    const updatedList = services.map((s) => {
      if (s.id === serviceId) {
        const filtered = (s.photos || []).filter(p => p.id !== photoId);
        return {
          ...s,
          photos: filtered,
          updatedAt: new Date().toISOString(),
        };
      }
      return s;
    });

    setServices(updatedList);
    const currentSelected = updatedList.find(s => s.id === serviceId);
    if (currentSelected) {
      setSelectedServiceForPhoto(currentSelected);
      saveCloudService(currentSelected).catch((error) => console.warn('[ServiÃ§os] Falha ao sincronizar remoÃ§Ã£o de foto:', error));
    }

    logAdminActionSync(
      'Foto Removida',
      `Foto removida do serviÃ§o "${currentSelected?.description || ''}"`,
      currentSelected?.storeCnpj,
      currentSelected?.storeName
    );
  };

  // --- Handlers: Store Management ---
  const handleSaveStore = (newStore: StoreProfile) => {
    if (isClient) return;
    const storeToSave: StoreProfile = (isClient && user)
      ? { ...newStore, ownerEmail: newStore.ownerEmail || user.email }
      : newStore;

    const cleanNewDoc = cleanDocument(storeToSave.cleanCnpj || storeToSave.cnpj);
    const isValidDoc = cleanNewDoc.length === 11 || cleanNewDoc.length === 14;

    // Strict unification: ONLY unify if the clean document (11 or 14 digits) is strictly identical,
    // or if editing the exact same record by id. Different CNPJ/CPF are NEVER unified!
    const existingIndex = stores.findIndex(st => {
      const cleanExistingDoc = cleanDocument(st.cleanCnpj || st.cnpj);
      if (isValidDoc && cleanExistingDoc === cleanNewDoc) {
        return true;
      }
      return st.id === storeToSave.id;
    });

    let canonicalId = storeToSave.id;

    if (existingIndex >= 0) {
      // Unify and update existing store
      const existing = stores[existingIndex];
      canonicalId = existing.id;

      // Merge authorized Google emails for this business
      const authEmailsSet = new Set<string>();
      if (existing.ownerEmail) authEmailsSet.add(existing.ownerEmail.toLowerCase());
      if (existing.authorizedEmails) existing.authorizedEmails.forEach(e => authEmailsSet.add(e.toLowerCase()));
      if (storeToSave.ownerEmail) authEmailsSet.add(storeToSave.ownerEmail.toLowerCase());
      if (storeToSave.authorizedEmails) storeToSave.authorizedEmails.forEach(e => authEmailsSet.add(e.toLowerCase()));
      if (isClient && user?.email) authEmailsSet.add(user.email.toLowerCase());

      const unifiedStore: StoreProfile = {
        ...existing,
        ...storeToSave,
        id: existing.id, // preserve canonical ID so all services remain linked
        cnpj: storeToSave.cnpj || existing.cnpj,
        cleanCnpj: cleanNewDoc || existing.cleanCnpj,
        documentType: storeToSave.documentType || existing.documentType,
        nomeFantasia: storeToSave.nomeFantasia || existing.nomeFantasia,
        razaoSocial: storeToSave.razaoSocial || existing.razaoSocial,
        ownerEmail: storeToSave.ownerEmail || existing.ownerEmail,
        authorizedEmails: Array.from(authEmailsSet),
        status: storeToSave.status || existing.status || 'active',
        blockedReason: storeToSave.status === 'blocked'
          ? (storeToSave.blockedReason || existing.blockedReason || 'Acesso suspenso pelo administrador')
          : undefined,
        blockedAt: storeToSave.status === 'blocked'
          ? (storeToSave.blockedAt || existing.blockedAt || new Date().toISOString())
          : undefined,
        updatedAt: new Date().toISOString(),
      };

      const updatedStores = [...stores];
      updatedStores[existingIndex] = unifiedStore;
      setStores(updatedStores);
      setSelectedStoreId(canonicalId);
      saveCloudStore(unifiedStore).catch(() => {});

      // Update associated services to reflect unified store name and document
      setServices(prev => prev.map(s => {
        const serviceDoc = cleanDocument(s.storeCnpj || '');
        if (s.storeId === canonicalId || s.storeId === storeToSave.id || (isValidDoc && serviceDoc === cleanNewDoc)) {
          const updatedS = {
            ...s,
            storeId: canonicalId,
            storeName: unifiedStore.nomeFantasia,
            storeCnpj: unifiedStore.cnpj,
          };
          saveCloudService(updatedS).catch(() => {});
          return updatedS;
        }
        return s;
      }));

      if (storeToSave.status === 'blocked' && existing.status !== 'blocked') {
        addNotificationRecord({
          title: 'Cliente Bloqueado ðŸš«',
          body: `O cliente "${unifiedStore.nomeFantasia}" foi bloqueado pelo administrador. Motivo: ${unifiedStore.blockedReason || 'SuspensÃ£o temporÃ¡ria'}.`,
          type: 'aviso',
        });
        logAdminActionSync(
          'Cliente Bloqueado',
          `Acesso de "${unifiedStore.nomeFantasia}" suspenso pelo administrador. Motivo: ${unifiedStore.blockedReason}`,
          unifiedStore.cnpj,
          unifiedStore.nomeFantasia
        );
      } else if (storeToSave.status === 'active' && existing.status === 'blocked') {
        addNotificationRecord({
          title: 'Cliente Reativado âœ…',
          body: `O cliente "${unifiedStore.nomeFantasia}" foi reativado com sucesso pelo administrador.`,
          type: 'novo_servico',
          storeId: unifiedStore.id,
        });
        logAdminActionSync(
          'Cliente Reativado',
          `Acesso de "${unifiedStore.nomeFantasia}" desbloqueado e ativado pelo administrador`,
          unifiedStore.cnpj,
          unifiedStore.nomeFantasia
        );
      } else {
        addNotificationRecord({
          title: 'Cadastro Atualizado com Sucesso! ðŸ”„',
          body: `O cadastro do ${unifiedStore.documentType || 'documento'} ${unifiedStore.cnpj} foi atualizado para "${unifiedStore.nomeFantasia}".`,
          type: 'novo_servico',
        });

        logAdminActionSync(
          'Perfil Atualizado',
          `Perfil "${unifiedStore.nomeFantasia}" atualizado e sincronizado com os acessos deste documento`,
          unifiedStore.cnpj,
          unifiedStore.nomeFantasia
        );
      }
    } else {
      // New distinct store registration
      const newRecord: StoreProfile = {
        ...storeToSave,
        status: storeToSave.status || 'active',
        authorizedEmails: isClient && user?.email ? [user.email.toLowerCase()] : [],
        createdAt: new Date().toISOString(),
      };
      setStores(prev => [newRecord, ...prev]);
      setSelectedStoreId(newRecord.id);
      saveCloudStore(newRecord).catch(() => {});

      addNotificationRecord({
        title: `${storeToSave.documentType === 'CPF' ? 'Perfil CPF' : 'Loja CNPJ'} Cadastrado! ðŸ¢`,
        body: `"${storeToSave.nomeFantasia}" (${storeToSave.cnpj}) cadastrado com sucesso.`,
        type: 'novo_servico',
      });

      logAdminActionSync(
        'Novo Cadastro Sincronizado',
        `Novo ${storeToSave.documentType === 'CPF' ? 'CPF' : 'CNPJ'} "${storeToSave.nomeFantasia}" registrado com perfil de acesso criado`,
        storeToSave.cnpj,
        storeToSave.nomeFantasia
      );
    }

    // Synchronize client profile with the registered document
    if (isClient && user) {
      const docs = new Set<string>(user.clientDocuments || []);
      if (user.clientDocument) docs.add(user.clientDocument);
      docs.add(storeToSave.cnpj);
      const updatedUser: UserProfile = {
        ...user,
        clientDocument: user.clientDocument || storeToSave.cnpj,
        clientDocuments: Array.from(docs),
      };
      setUser(updatedUser);
      saveUser(updatedUser);
    }
  };

  const handleDeleteStore = (storeId: string) => {
    if (isClient) return;
    const target = stores.find(st => st.id === storeId);
    setStores(prev => prev.filter(st => st.id !== storeId));
    deleteCloudStore(storeId).catch(() => {});

    // Preserva serviÃ§os, obras, visitas e comprovantes como histÃ³rico da loja excluÃ­da.
    // O vÃ­nculo continua apontando para o storeId original e nunca Ã© transferido para outra loja.

    if (selectedStoreId === storeId) {
      setSelectedStoreId('todas');
    }
    if (target) {
      addNotificationRecord({
        title: 'Estabelecimento Removido',
        body: `O estabelecimento "${target.nomeFantasia}" foi removido. O perfil global e o histÃ³rico de serviÃ§os, obras e visitas foram preservados.`,
        type: 'aviso',
      });

      logAdminActionSync(
        'Cliente ExcluÃ­do',
        `Cliente "${target.nomeFantasia}" e todos os seus serviÃ§os e valores foram zerados e excluÃ­dos`,
        target.cnpj,
        target.nomeFantasia
      );
    }
  };

  const handleResetAllServices = () => {
    setServices([]);
    saveServices([]);
    addNotificationRecord({
      title: 'Dados Zerados ðŸ§¹',
      body: 'Todos os registros de serviÃ§os, valores cobrados, recebidos e dÃ©bitos foram zerados.',
      type: 'aviso',
    });

    logAdminActionSync(
      'Dados de ServiÃ§os Zerados',
      'Todos os registros de serviÃ§os, valores cobrados, recebidos e dÃ©bitos foram zerados no sistema'
    );
  };

  // --- Handlers: Obras Management ---
  const handleSaveObra = (obra: ObraRecord) => {
    if (isClient) return;
    setObras((prev) => {
      const exists = prev.findIndex(o => o.id === obra.id);
      let updated: ObraRecord[];
      if (exists >= 0) {
        updated = [...prev];
        updated[exists] = obra;
      } else {
        updated = [obra, ...prev];
      }
      saveObras(updated);
      return updated;
    });

    saveCloudObra(obra).catch(() => {});

    addNotificationRecord({
      title: 'Obra Atualizada ðŸ—ï¸',
      body: `Canteiro "${obra.title}" atualizado com sucesso (${obra.progressPercent}% concluÃ­da).`,
      type: 'status',
      storeId: obra.storeId,
    });
  };

  const handleDeleteObra = (id: string) => {
    if (isClient) return;
    setObras((prev) => {
      const updated = prev.filter(o => o.id !== id);
      saveObras(updated);
      return updated;
    });

    deleteCloudObra(id).catch(() => {});
  };

  // --- Handlers: Visitas Management ---
  const handleSaveVisita = (visita: VisitaRecord) => {
    if (isClient) return;

    const visitaAnterior = visitas.find(
      (item) => item.id === visita.id
    );

    setVisitas((prev) => {
      const exists = prev.findIndex((item) => item.id === visita.id);
      let updated: VisitaRecord[];

      if (exists >= 0) {
        updated = [...prev];
        updated[exists] = visita;
      } else {
        updated = [visita, ...prev];
      }

      saveVisitas(updated);
      return updated;
    });

    saveCloudVisita(visita).catch((error) => {
      console.warn('[Visitas] Falha ao salvar visita:', error);
    });

    const isClientRequest = visita.requestedByRole === 'client';
    const wasAwaitingConfirmation =
      visitaAnterior?.requestedByRole === 'client' &&
      visitaAnterior.status === 'agendada';

    // A solicitaÃ§Ã£o administrativa deixa de aparecer quando a visita
    // sai do estado pendente de confirmaÃ§Ã£o.
    if (isClientRequest && visita.status !== 'agendada') {
      const requestNotificationId = `visit_request_${visita.id}`;

      deleteCloudNotification(requestNotificationId).catch((error) => {
        console.warn('[Visitas] Falha ao remover solicitaÃ§Ã£o pendente:', error);
      });

      setNotifications((prev) => {
        const updated = prev.filter(
          (notification) => notification.id !== requestNotificationId
        );
        saveNotifications(updated);
        return updated;
      });
    }

    // NÃ£o notifica o cliente ao criar/editar uma visita comum nem ao receber
    // a solicitaÃ§Ã£o. SÃ³ envia aviso quando uma solicitaÃ§Ã£o pendente muda
    // efetivamente para confirmada ou cancelada.
    const statusFoiAlterado = visitaAnterior?.status !== visita.status;
    const foiConfirmadaOuCancelada =
      visita.status === 'confirmada' || visita.status === 'cancelada';

    if (
      isClientRequest &&
      wasAwaitingConfirmation &&
      statusFoiAlterado &&
      foiConfirmadaOuCancelada
    ) {
      const confirmada = visita.status === 'confirmada';

      void addNotificationRecord({
        title: confirmada
          ? 'Visita confirmada pelo administrador'
          : 'SolicitaÃ§Ã£o de visita nÃ£o aprovada',
        body: confirmada
          ? `Sua visita foi confirmada para ${visita.date} Ã s ${visita.time}.`
          : 'O administrador nÃ£o confirmou esta solicitaÃ§Ã£o. Entre em contato pelo WhatsApp para mais informaÃ§Ãµes.',
        type: 'status',
        storeId: visita.storeId,
      });
    }
  };

  const handleRequestVisita = async (visita: VisitaRecord): Promise<boolean> => {
    if (!isClient || !user?.id || !visita.storeId || !visibleStores.some((store) => store.id === visita.storeId)) return false;
    const request: VisitaRecord = { ...visita, requestedByUid: user.id, requestedByRole: 'client' };
    const saved = await saveCloudVisita(request);
    if (!saved) {
      window.alert('NÃ£o foi possÃ­vel enviar sua solicitaÃ§Ã£o. Verifique sua conexÃ£o e tente novamente.');
      return false;
    }
    setVisitas((prev) => {
      const next = [request, ...prev.filter((item) => item.id !== request.id)];
      saveVisitas(next);
      return next;
    });
    window.alert('SolicitaÃ§Ã£o enviada ao administrador. Aguarde a confirmaÃ§Ã£o da visita.');
    return true;
  };

  // Confirma somente o agendamento solicitado pelo cliente; nÃ£o marca a visita como realizada.
  const handleConfirmVisitFromNotification = async (notification: AppNotification) => {
    if (isClient || notification.type !== 'solicitacao_visita') return;

    const targetVisit = visitas.find(
      (visit) => notification.id === `visit_request_${visit.id}`
    );

    if (!targetVisit) {
      window.alert('NÃ£o foi possÃ­vel localizar esta solicitaÃ§Ã£o de visita.');
      return;
    }

    if (targetVisit.requestedByRole !== 'client' || targetVisit.status !== 'agendada') {
      window.alert('Esta solicitaÃ§Ã£o jÃ¡ foi tratada ou nÃ£o estÃ¡ mais aguardando confirmaÃ§Ã£o.');
      return;
    }

    const confirmedVisit: VisitaRecord = {
      ...targetVisit,
      status: 'confirmada',
      requestViewed: true,
      updatedAt: new Date().toISOString(),
    };

    try {
      const saved = await saveCloudVisita(confirmedVisit);
      if (!saved) {
        window.alert('NÃ£o foi possÃ­vel confirmar a visita. Verifique sua conexÃ£o e tente novamente.');
        return;
      }

      setVisitas((prev) => {
        const updated = prev.map((visit) =>
          visit.id === confirmedVisit.id ? confirmedVisit : visit
        );
        saveVisitas(updated);
        return updated;
      });

      const requestNotificationId = `visit_request_${confirmedVisit.id}`;
      deleteCloudNotification(requestNotificationId).catch((error) => {
        console.warn('[Visitas] Falha ao remover solicitaÃ§Ã£o confirmada:', error);
      });

      setNotifications((prev) => {
        const updated = prev.filter((item) => item.id !== requestNotificationId);
        saveNotifications(updated);
        return updated;
      });

      // Envia o aviso exclusivamente ao cliente vinculado Ã  loja da visita.
      await addNotificationRecord({
        title: 'Visita confirmada pelo administrador',
        body: `Sua visita foi confirmada para ${confirmedVisit.date} Ã s ${confirmedVisit.time}.`,
        type: 'status',
        storeId: confirmedVisit.storeId,
      });

      setActiveToastNotification(null);
      window.alert('Agendamento confirmado com sucesso!');
    } catch (error) {
      console.error('[Visitas] Erro ao confirmar agendamento:', error);
      window.alert('Ocorreu um erro ao confirmar a visita. Tente novamente.');
    }
  };

  const handleDeleteVisita = (id: string) => {
    if (isClient) return;
    setVisitas((prev) => {
      const updated = prev.filter(v => v.id !== id);
      saveVisitas(updated);
      return updated;
    });

    deleteCloudVisita(id).catch(() => {});
  };

  const handleEditStoreFromClientPage = (store: StoreProfile) => {
    setSelectedStoreId(store.id);
    setIsStoreModalOpen(true);
  };

  // --- Handlers: Notification Center & Monday Pix Reminder ---
  const handleMarkClientNotificationsAsRead = () => {
    if (!isClient) return;
    setNotifications((prev) => {
      const updated = prev.map((notification) => ({ ...notification, read: true }));
      updated.forEach((notification) => saveCloudNotification(notification).catch(() => {}));
      return updated;
    });
  };

  const handleMarkAllNotificationsAsRead = () => {
    if (isClient) return;
    setNotifications(prev => {
      const updated = prev.map(n => ({ ...n, read: true }));
      updated.forEach(n => saveCloudNotification(n).catch(() => {}));
      return updated;
    });
    setVisitas((prev) => {
      const updated = prev.map((v) => v.requestedByRole === 'client' && v.status === 'agendada' ? { ...v, requestViewed: true, updatedAt: new Date().toISOString() } : v);
      updated.filter((v) => v.requestViewed && v.requestedByRole === 'client').forEach((v) => saveCloudVisita(v).catch(() => {}));
      saveVisitas(updated);
      return updated;
    });
  };

  const handleClearAllNotifications = () => {
    if (isClient) return;
    notifications.forEach(n => deleteCloudNotification(n.id).catch(() => {}));
    setNotifications([]);
  };

  const handleNotificationClick = (notif: AppNotification) => {
    if (notif.type === 'solicitacao_visita') {
      setCurrentPage('visitas');
      const targetVisit = visitas.find((visit) => notif.id === `visit_request_${visit.id}`);
      if (targetVisit) {
        const viewed = { ...targetVisit, requestViewed: true, updatedAt: new Date().toISOString() };
        setVisitas((prev) => prev.map((visit) => visit.id === viewed.id ? viewed : visit));
        saveVisitas(visitas.map((visit) => visit.id === viewed.id ? viewed : visit));
        saveCloudVisita(viewed).catch(() => {});
      }
    }
    if (notif.serviceId) {
      const target = services.find(s => s.id === notif.serviceId);
      if (target) {
        setSelectedServiceForPhoto(target);
      }
    }
    // Mark as read in local state and Firestore
    const updated = { ...notif, read: true };
    saveCloudNotification(updated).catch(() => {});
    setNotifications(prev => prev.map(n => n.id === notif.id ? updated : n));
  };

  const handleUpdatePixConfig = (newCfg: MondayPixReminderConfig) => {
    if (isClient) return;
    setPixConfig(newCfg);
    saveMondayPixConfig(newCfg);
  };

  // Automatic Monday Check on startup or return
  useEffect(() => {
    if (!user || isClient) return;
    // Lembrete DiÃ¡rio: ConfirmaÃ§Ã£o de backup manual no Firestore
    checkAndTriggerDailyBackupReminder({
      user,
      onNewNotification: (newNotif) => {
        setNotifications(prev => (prev.some(n => n.id === newNotif.id) ? prev : [newNotif, ...prev]));
      }
    });
  }, [user]);

  // Aguarda o Firebase confirmar a identidade antes de renderizar qualquer Ã¡rea protegida.
  if (publicContractToken) return <ContratoCompartilhadoPage token={publicContractToken} />;

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Verificando sessÃ£o segura...
      </div>
    );
  }

  // Somente o observador Firebase pode restaurar a sessÃ£o administrativa.
  if (deviceAuthorizationError) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-slate-50 px-5">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <Smartphone className="mx-auto mb-3 h-10 w-10 text-amber-600" />
          <h1 className="text-lg font-extrabold text-slate-900">Aparelho não autorizado</h1>
          <p className="mt-2 text-sm text-slate-600">{deviceAuthorizationError}</p>
          <button
            type="button"
            onClick={() => {
              setDeviceAuthorizationError('');
              void executeGoogleLogout().catch((error) => console.warn('[Dispositivos] Falha ao sair:', error));
            }}
            className="mt-5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
          >
            Sair da conta
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate onLogin={(loggedInUser) => {
      const currentFirebaseUser = auth.currentUser;
    const sameVerifiedIdentity = Boolean(
      currentFirebaseUser && currentFirebaseUser.uid === loggedInUser.id &&
      currentFirebaseUser.email?.toLowerCase() === loggedInUser.email.toLowerCase() &&
      currentFirebaseUser.emailVerified === true
    );
    const validAdmin = loggedInUser.role === 'admin' && loggedInUser.status === 'active' &&
      currentFirebaseUser?.email?.toLowerCase() === 'empreiteirosaminesoficial@gmail.com';
    const validClient = loggedInUser.role === 'client' && loggedInUser.status === 'active';
    if (sameVerifiedIdentity && validAdmin) {
      setUser(loggedInUser);
    } else if (sameVerifiedIdentity && validClient) {
      // Evita exibir uma sessÃ£o cliente vazia enquanto a carga filtrada por storeId termina.
      void fetchAuthorizedClientData(loggedInUser.authorizedStoreIds || []).then((clientData) => {
        if (auth.currentUser?.uid !== loggedInUser.id) return;
        setStores(clientData.stores);
        setServices(clientData.services);
        setObras(clientData.obras);
        setVisitas(clientData.visitas);
        setNotifications([]);
        setUser(loggedInUser);
      }).catch((error) => console.warn('[ClientData] Falha ao abrir portal autorizado:', error));
    }
    }} stores={stores} />;
  }

  // Tela offline exclusiva do ADM: exibe somente o ícone de conexão.
  if (user?.role === 'admin' && syncStatus === 'offline') {
    return (
      <div className="min-h-[100dvh] w-full flex items-center justify-center bg-white">
        <WifiOff
          className="w-12 h-12 text-slate-500"
          aria-label="Sem conexão"
        />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-emerald-700 selection:text-white safe-padding-bottom">
      {/* Google PWA Install Banner & Status */}
      <InstallBanner />

      {/* Top Navbar */}
      <Navbar
        user={user}
        onLogout={() => {
          logoutUser();
          void executeGoogleLogout().catch((error) => console.warn('[Auth] Falha ao encerrar sessÃ£o Firebase:', error));
          setUser(null);
        }}
        stores={visibleStores}
        selectedStoreId={selectedStoreId}
        onSelectStore={setSelectedStoreId}
        notifications={isClient ? notifications : notifications.filter((n) => n.audience === 'admin' && n.type === 'solicitacao_visita')}
        syncStatus={syncStatus}
        currentPage={currentPage}
        onPageChange={setCurrentPage}
        onOpenAutoSync={() => setIsAutoSyncModalOpen(true)}
        onOpenFirebaseBackupSchedule={() => setIsFirebaseBackupModalOpen(true)}
        onOpenNewService={handleOpenNewService}
        onOpenStoresModal={() => setIsStoreModalOpen(true)}
        onOpenExportModal={() => setCurrentPage('relatorios')}
        onOpenPlayStoreApk={() => setIsPlayStoreApkModalOpen(true)}
        onOpenGoogleAuth={() => setIsGoogleAuthModalOpen(true)}
        onOpenNotifications={() => { setIsNotificationModalOpen(true); if (isClient) handleMarkClientNotificationsAsRead(); else handleMarkAllNotificationsAsRead(); }}
        onRequestPermission={handleRequestPermission}
        notificationPermission={notificationPermission}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-4 sm:space-y-5">

        {/* Navigation Tabs with Active Page Highlight Banner */}
        <AppNavigation
          currentPage={currentPage}
          onPageChange={setCurrentPage}
          counts={{
            services: countNewSinceViewed(userServices, sectionSeenAt.services),
            obras: isClient ? countNewSinceViewed(userObras, sectionSeenAt.obras) : userObras.length,
            visitas: isClient
              ? countNewSinceViewed(userVisitas, sectionSeenAt.visitas)
              : countNewSinceViewed(
                  userVisitas.filter((v) => v.requestedByRole === 'client' && v.status === 'agendada' && !v.requestViewed),
                  sectionSeenAt.visitas
                ),
            stores: visibleStores.length,
            comprovantes: totalComprovantesCount,
            contracts: pendingContractsCount,
          }}
          isClient={isClient}
        />

        {currentPage === 'dashboard' && pendingContractsCount > 0 && (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-amber-100 p-2 text-amber-800"><FileSpreadsheet className="h-5 w-5" /></div>
              <div>
                <h3 className="text-sm font-extrabold text-amber-950">{pendingContractsCount} contrato(s) aguardando assinatura</h3>
                <p className="mt-1 text-xs text-amber-800">Consulte o documento e conclua a assinatura dentro do prazo informado.</p>
              </div>
            </div>
            <button type="button" onClick={() => setCurrentPage('contratos')} className="rounded-xl bg-amber-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-800">Abrir contratos</button>
          </div>
        )}

        {/* Client Portal Status Banner */}
        {isClient && (
          visibleStores.length === 0 ? (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
              <div className="flex items-start gap-3.5">
                <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl mt-0.5">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-amber-900 text-sm">Nenhum estabelecimento ou CNPJ/CPF vinculado ainda</h3>
                  <p className="text-xs text-amber-700 mt-1 max-w-2xl leading-relaxed">
                    Para visualizar os relatÃ³rios, solicite ao gestor o vÃ­nculo do estabelecimento Ã  sua conta Google ({user.email}). O acesso sÃ³ Ã© liberado apÃ³s aprovaÃ§Ã£o individual; informar CPF/CNPJ nÃ£o concede autorizaÃ§Ã£o.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-emerald-900 shadow-2xs">
              <div className="flex items-center gap-2.5 font-medium flex-wrap">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>
                  Portal do Cliente: <strong>{user.name}</strong> ({user.email}) â€¢ Exibindo <strong>{visibleStores.length} loja(s)/obra(s)</strong> {user.clientDocument ? `[${formatDocument(user.clientDocument)}]` : ''}
                </span>
                <span className="bg-emerald-200/80 text-emerald-900 text-[10px] font-extrabold px-2 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                  Sincronizado com o Administrador
                </span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  onClick={() => setIsStoreModalOpen(true)}
                  className="text-emerald-700 hover:text-emerald-950 font-bold underline cursor-pointer"
                >
                  + Cadastrar CNPJ/CPF
                </button>
                <span className="text-emerald-300">|</span>
                <button
                  onClick={() => setIsGoogleAuthModalOpen(true)}
                  className="text-emerald-700 hover:text-emerald-950 font-bold underline cursor-pointer"
                >
                  Alternar Perfil
                </button>
              </div>
            </div>
          )
        )}

        {/* ================= PAGE 1: DASHBOARD ================= */}
        {currentPage === 'dashboard' && (
          <div className="space-y-5 animate-in fade-in duration-200">
            {/* Alerta administrativo quando algum cálculo financeiro foi isolado por inconsistência */}
            {!isClient && financeCalculationIssues.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-2xs"
              >
                <p className="font-extrabold">
                  {financeCalculationIssues.length} inconsistência(s) no cálculo financeiro detectada(s) e isolada(s)
                </p>
                <p className="mt-1 text-amber-900">
                  Os serviços e compras válidos continuam somados normalmente, mas os totais afetados não foram publicados automaticamente para os clientes até conferência.
                </p>
                <ul className="mt-1.5 list-disc pl-4 space-y-0.5 text-[11px] text-amber-900">
                  {financeCalculationIssues.slice(0, 5).map((issue, idx) => (
                    <li key={`${issue.serviceId}-${issue.purchaseId || 'svc'}-${idx}`}>
                      {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Dashboard Financial Summary KPIs */}
            <DashboardKPIs
              summary={summary}
              isClient={isClient}
              selectedStoreName={activeStore?.nomeFantasia}
              selectedMonthName={monthFilter !== 'todos' ? monthFilter : undefined}
              overduePendingCount={overduePendingSummary.count}
              onFilterOverduePending={() => {
                setCurrentPage('servicos');
                handleFilterOverduePending();
              }}
              onOpenConfiguracao={() => setCurrentPage('configuracao')}
            />

            {/* Analytics Charts: Monthly Evolution & Payment Status */}
            <AnalyticsCharts
              services={filteredServices}
              stores={visibleStores}
            />

            {/* RedundÃ¢ncia Google Drive: Backup DiÃ¡rio dos Clientes Ã s 04:00 AM */}
            {isClient && user && (
              <ClientGoogleDriveBackupCard
                user={user}
                services={userServices}
                stores={visibleStores}
                obras={userObras}
                visitas={userVisitas}
              />
            )}

            {/* Executive Quick Panels: Obras & Visitas Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Obras Preview Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-700 flex items-center justify-center font-bold">
                        <HardHat className="w-5 h-5 text-amber-600" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-slate-900 text-sm">Obras & Canteiros Recentes</h3>
                        <p className="text-xs text-slate-500">Andamento das frentes de engenharia ativas</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentPage('obras')}
                      className="text-xs font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1 cursor-pointer"
                    >
                      <span>Ver todas ({obras.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {obras.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-xs">
                      Nenhuma obra cadastrada ainda.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {obras.slice(0, 3).map((obra) => (
                        <div key={obra.id} className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/70 transition">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-bold text-xs text-slate-900 truncate">{obra.title}</h4>
                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                              obra.status === 'concluida' ? 'bg-emerald-100 text-emerald-800' :
                              obra.status === 'em_andamento' ? 'bg-sky-100 text-sky-800' :
                              obra.status === 'planejamento' ? 'bg-amber-100 text-amber-800' :
                              'bg-rose-100 text-rose-800'
                            }`}>
                              {obra.progressPercent}% concluÃ­da
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-1.5 mt-2 overflow-hidden">
                            <div
                              className="bg-amber-500 h-1.5 rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(0, obra.progressPercent))}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between">
                            <span>{obra.storeName}</span>
                            <span>Prazo: {obra.targetEndDate}</span>
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentPage('obras')}
                  className="mt-4 w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <HardHat className="w-4 h-4 text-amber-600" />
                  <span>Acessar Painel Completo de Obras</span>
                </button>
              </div>

              {/* Visitas Preview Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-700 flex items-center justify-center font-bold">
                        <CalendarClock className="w-5 h-5 text-purple-600" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-slate-900 text-sm">PrÃ³ximas Visitas TÃ©cnicas</h3>
                        <p className="text-xs text-slate-500">Agendamentos de mediÃ§Ã£o, vistorias e orÃ§amentos</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentPage('visitas')}
                      className="text-xs font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1 cursor-pointer"
                    >
                      <span>Ver todas ({visitas.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {visitas.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-xs">
                      Nenhuma visita tÃ©cnica agendada.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {visitas.slice(0, 3).map((visita) => (
                        <div key={visita.id} className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/70 transition flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="font-bold text-xs text-slate-900 truncate">{visita.clientName}</h4>
                            <p className="text-[11px] text-slate-500 truncate">{visita.address || 'EndereÃ§o a confirmar'}</p>
                            <span className="text-[10px] text-purple-700 font-semibold bg-purple-100/80 px-2 py-0.5 rounded-full inline-block mt-1">
                              {visita.purpose === 'orcamento' ? 'OrÃ§amento' :
                               visita.purpose === 'vistoria_previa' ? 'Vistoria PrÃ©via' :
                               visita.purpose === 'entrega_tecnica' ? 'Entrega TÃ©cnica' :
                               visita.purpose === 'emergencial' ? 'Emergencial' : 'Acompanhamento'}
                            </span>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-xs font-extrabold text-slate-800 block">{visita.date}</span>
                            <span className="text-[11px] text-slate-500 block">{visita.time}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentPage('visitas')}
                  className="mt-4 w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4 text-purple-600" />
                  <span>Acessar Painel de Visitas & Agendamentos</span>
                </button>
              </div>
            </div>


            {/* Quick access to ServiÃ§os table */}
            <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sky-950 text-sm">
                    GestÃ£o Completa de LanÃ§amentos & ServiÃ§os ({filteredServices.length})
                  </h4>
                  <p className="text-xs text-sky-700">
                    Acesse a tabela operacional com filtros por status, datas, abatimento de dÃ©bitos e anexos fotogrÃ¡ficos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCurrentPage('servicos')}
                className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shrink-0 transition cursor-pointer shadow-xs"
              >
                <span>Abrir PÃ¡gina de ServiÃ§os</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= PAGE PAGAMENTOS: RESUMO DO DASHBOARD ================= */}
        {currentPage === 'pagamentos' && !isClient && (
          <div className="space-y-5 animate-in fade-in duration-200">
            <header className="flex flex-col gap-1">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Pagamentos</h1>
              <p className="text-sm text-slate-500">
                Resumo dos valores cobrados, recebidos, pendentes e da Nota Fiscal.
              </p>
            </header>

            <DashboardKPIs
              summary={summary}
              isClient={false}
              selectedStoreName={activeStore?.nomeFantasia}
              selectedMonthName={monthFilter !== 'todos' ? monthFilter : undefined}
              filterContextLabel="Pagamentos"
              overduePendingCount={overduePendingSummary.count}
              onFilterOverduePending={() => {
                setCurrentPage('servicos');
                handleFilterOverduePending();
              }}
            />

            {financeDataLoading || !financeDataLoaded ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                Carregando os saldos financeiros privados para habilitar os recebimentos...
              </div>
            ) : financeDataError ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Não foi possível carregar os dados financeiros privados. Os recebimentos em lote estão bloqueados para evitar abatimentos incorretos.
              </div>
            ) : (
              <BatchPaymentsPanel
                services={batchPaymentOptions}
                onConfirm={handleConfirmBatchPayment}
              />
            )}
            <PaymentHistoryPanel services={services} payments={financialPayments} />
          </div>
        )}

        {/* ================= PAGE 2: OBRAS ================= */}
        {currentPage === 'obras' && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando pÃ¡gina...</div>}>
              <ObrasPage
              obras={userObras}
              onSaveObra={handleSaveObra}
              onDeleteObra={handleDeleteObra}
              stores={visibleStores}
              user={user}
              onOpenStoreModal={() => setIsStoreModalOpen(true)}
            />
            </React.Suspense>
          </div>
        )}

        {/* ================= PAGE 3: SERVIÃ‡OS ================= */}
        {currentPage === 'servicos' && (
          <div className="space-y-5 animate-in fade-in duration-200">
            {/* Top Control Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center gap-3 flex-wrap">
                {isClient && (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-sky-50 border border-sky-200 rounded-xl text-sky-950 text-xs font-bold shadow-2xs">
                    <ClipboardList className="w-4 h-4 text-sky-600" />
                    <span>ServiÃ§os Executados ({filteredServices.length})</span>
                  </div>
                )}

                {/* BotÃµes para exibir em: Detalhes, Lista, Calendario (apenas Ã­cones) */}
                <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setServiceViewMode('detalhes')}
                    className={`p-2 rounded-lg text-xs font-bold flex items-center justify-center transition cursor-pointer ${
                      serviceViewMode === 'detalhes'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                    title="Exibir em modo Detalhes (Cards com fotos e valores)"
                    aria-label="Exibir em modo Detalhes"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setServiceViewMode('lista')}
                    className={`p-2 rounded-lg text-xs font-bold flex items-center justify-center transition cursor-pointer ${
                      serviceViewMode === 'lista'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                    title="Exibir em modo Lista (Tabela com colunas)"
                    aria-label="Exibir em modo Lista"
                  >
                    <List className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setServiceViewMode('calendario')}
                    className={`p-2 rounded-lg text-xs font-bold flex items-center justify-center transition cursor-pointer ${
                      serviceViewMode === 'calendario'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                    title="Exibir em modo CalendÃ¡rio (Grade mensal com dias)"
                    aria-label="Exibir em modo CalendÃ¡rio"
                  >
                    <CalendarDays className="w-4 h-4" />
                  </button>
                </div>

                {/* Filtro por Status */}
                <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs text-xs">
                  <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-transparent text-slate-700 font-medium focus:outline-hidden cursor-pointer"
                  >
                    <option value="todos">Todos os Status</option>
                    <option value="pago">Pago</option>
                    <option value="pendente">Pendente</option>
                    <option value="pendente_30d">â³ Pendente (&gt; 30 dias)</option>
                    <option value="parcial">Parcial</option>
                    <option value="atrasado">Em Atraso</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                </div>

                {statusFilter !== 'todos' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('todos');
                    }}
                    className="px-2.5 py-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition text-xs font-medium cursor-pointer"
                  >
                    Limpar
                  </button>
                )}


                {/* BotÃµes de AÃ§Ã£o Administrativa (GestÃ£o) */}
                {!isClient && (
                  <>
                    {/* BotÃ£o de Novo serviÃ§o */}
                    <button
                      type="button"
                      id="btn-servicos-cadastrar-novo"
                      onClick={() => handleOpenNewService()}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs ml-auto"
                      title="Novo serviÃ§o"
                    >
                      <PlusCircle className="w-4 h-4 text-white" />
                      <span>Novo serviÃ§o</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('pago')}
                      className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                      title="Exibir somente serviÃ§os quitados"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>ServiÃ§os jÃ¡ pagos</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Overdue Pending Reminder */}
            

            {/* Main Services Table with Filters & Actions */}
            <div id="services-table-section">
              <ServicesTable
                services={filteredServices}
                stores={visibleStores}
                monthFilter={monthFilter}
                onMonthFilterChange={setMonthFilter}
                statusFilter={statusFilter}
                onStatusFilterChange={setStatusFilter}
                onViewPhotos={handleViewPhotos}
                onAddDebit={handleOpenDebitModal}
                onAddPayment={handleOpenPaymentModal}
                onEditService={handleEditService}
                onDeleteService={handleDeleteService}
                onStatusChange={handleStatusChange}
                onOpenNewService={handleOpenNewService}
                isClientReadOnly={isClient}
                viewMode={serviceViewMode}
                onViewModeChange={setServiceViewMode}
              />
            </div>
          </div>
        )}

        {/* ================= PAGE 4: VISITAS ================= */}
        {currentPage === 'visitas' && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando pÃ¡gina...</div>}>
              <VisitasPage
              visitas={userVisitas}
              onSaveVisita={handleSaveVisita}
              onRequestVisita={handleRequestVisita}
              onDeleteVisita={handleDeleteVisita}
              stores={visibleStores}
              user={user}
            />
            </React.Suspense>
          </div>
        )}

        {/* ================= PAGE 5: CLIENTES (Apenas GestÃ£o) ================= */}
        {currentPage === 'clientes' && !isClient && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando pÃ¡gina...</div>}>
              <ClientesPage
              stores={visibleStores}
              services={services}
              onOpenStoreModal={() => setIsStoreModalOpen(true)}
              onEditStore={handleEditStoreFromClientPage}
              onDeleteStore={handleDeleteStore}
              onAddServiceForStore={(st) => handleOpenNewService(st.id)}
              user={user}
            />
            </React.Suspense>
          </div>
        )}

        {/* ================= PAGE 6: COMPROVANTES ================= */}
        {currentPage === 'comprovantes' && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando pÃ¡gina...</div>}>
              <ComprovantesPage
              services={userServices}
              stores={visibleStores}
              onOpenPhotoModal={handleViewPhotos}
              onOpenGenerateReceipt={!isClient ? () => {
                setPreSelectedReceiptServiceId(undefined);
                setIsGenerateReceiptModalOpen(true);
              } : undefined}
            />
            </React.Suspense>
          </div>
        )}

        {/* ================= PAGE 7: NOSSA EMPRESA ================= */}
        {currentPage === 'empresa' && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando pÃ¡gina...</div>}>
              <EmpresaPage
              pixConfig={pixConfig}
              onUpdatePixConfig={handleUpdatePixConfig}
              onOpenStoreModal={() => setIsStoreModalOpen(true)}
              onOpenPlayStoreModal={() => setIsPlayStoreApkModalOpen(true)}
              user={user}
            />
            </React.Suspense>
          </div>
        )}

        {/* ================= PAGE 8: CONFIGURAÃ‡ÃƒO (Apenas GestÃ£o) ================= */}
        {currentPage === 'contratos' && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando contratos...</div>}>
              <ContratosPage user={user} stores={visibleStores} />
            </React.Suspense>
          </div>
        )}

        {currentPage === 'configuracao' && !isClient && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando pÃ¡gina...</div>}>
              <ConfiguracaoPage
              user={user}
              financeSettings={financeSettings}
              onSaveFinanceSettings={handleSaveFinanceSettings}
              servicesCount={userServices.length}
              storesCount={visibleStores.length}
              onOpenFirebaseBackupSchedule={(tab) => {
                setBackupScheduleTab(tab || 'schedule');
                setIsFirebaseBackupModalOpen(true);
              }}
              onOpenAutoSync={() => setIsAutoSyncModalOpen(true)}
              onOpenPlayStoreModal={() => setIsPlayStoreApkModalOpen(true)}
              onOpenGoogleAuth={() => setIsGoogleAuthModalOpen(true)}
              onBackupConfirmed={() => {
                setSyncStatus('synced');
              }}
            />
            </React.Suspense>
          </div>
        )}

        {/* PAGINA DE RELATORIOS */}
        {currentPage === 'relatorios' && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando relatorios...</div>}>
              <RelatoriosPage
                services={userServices}
                visits={userVisitas}
                stores={visibleStores}
                purchases={!isClient ? materialPurchases : []}
                payments={!isClient ? financialPayments : []}
                financeSettings={!isClient ? financeSettings : null}
                initialStoreFilter={selectedStoreId}
                isClient={isClient}
              />
            </React.Suspense>
          </div>
        )}

        {/* GERADOR PDF — SOMENTE ADM */}
        {currentPage === 'gerador-pdf' && !isClient && user?.role === 'admin' && user.status === 'active' && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando Gerador PDF...</div>}>
              <GeradorPDFPage user={user} stores={stores} services={services} visits={visitas} />
            </React.Suspense>
          </div>
        )}

        {/* PAINEL FINANCEIRO — SOMENTE ADM */}
        {currentPage === 'financeiro' && !isClient && user?.role === 'admin' && user.status === 'active' && (
          <div className="animate-in fade-in duration-200">
            <React.Suspense fallback={<div className="p-6 text-center text-sm text-slate-500">Carregando painel financeiro...</div>}>
              <FinanceiroPage
                services={services}
                stores={stores}
                purchases={materialPurchases}
                payments={financialPayments}
                settings={financeSettings}
                loading={financeDataLoading}
                loadError={financeDataError}
              />
            </React.Suspense>
          </div>
        )}
      </main>

      {/* BotÃ£o flutuante: contato direto com o WhatsApp oficial, sem API */}
      <a
        href="https://wa.me/556131421406"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Falar com Empreiteiro SaminÃªs pelo WhatsApp"
        title="Fale conosco pelo WhatsApp"
        className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl ring-4 ring-white/80 transition hover:scale-105 hover:bg-[#1ebe5d] focus:outline-none focus:ring-4 focus:ring-emerald-300"
      >
        <svg viewBox="0 0 32 32" className="h-8 w-8" fill="currentColor" aria-hidden="true">
          <path d="M16.02 3C8.85 3 3.02 8.78 3.02 15.9c0 2.28.61 4.5 1.77 6.44L3 29l6.85-1.78a13.1 13.1 0 0 0 6.17 1.55h.01c7.16 0 12.99-5.78 12.99-12.9A12.8 12.8 0 0 0 16.02 3Zm0 23.58h-.01a10.9 10.9 0 0 1-5.55-1.51l-.4-.24-4.07 1.06 1.09-3.94-.26-.41a10.65 10.65 0 0 1-1.66-5.64c0-5.97 4.88-10.82 10.87-10.82a10.8 10.8 0 0 1 10.83 10.82c0 5.97-4.87 10.68-10.84 10.68Zm5.96-8.1c-.33-.16-1.93-.95-2.23-1.06-.3-.11-.52-.16-.74.16-.22.32-.85 1.06-1.04 1.28-.19.21-.38.24-.71.08-.33-.16-1.39-.51-2.65-1.62-.98-.86-1.64-1.92-1.83-2.25-.19-.32-.02-.5.14-.66.15-.14.33-.38.49-.57.16-.19.22-.32.33-.54.11-.21.06-.4-.03-.57-.08-.16-.74-1.77-1.01-2.43-.27-.64-.54-.55-.74-.56h-.63c-.22 0-.57.08-.87.4-.3.32-1.14 1.11-1.14 2.71s1.17 3.14 1.33 3.36c.16.21 2.3 3.49 5.58 4.89.78.34 1.39.55 1.86.7.78.25 1.49.22 2.05.13.63-.09 1.93-.78 2.2-1.54.27-.76.27-1.41.19-1.54-.08-.14-.3-.22-.63-.38Z"/>
        </svg>
      </a>

      {/* Footer / System status */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-4 px-4 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-slate-700">Sistema Online & Sincronizado</span>
            <span className="text-slate-400">â€¢</span>
            <span>Conta: {user.email}</span>
          </div>
          <p className="text-slate-400 text-[11px]">
            Empreiteiro SaminÃªs â€¢ Suporte a PWA, NotificaÃ§Ãµes Mobile & ExportaÃ§Ã£o PDF/Excel
          </p>
        </div>
      </footer>

      {/* --- Modals Layer --- */}

      {/* 1. Add / Edit Service Modal */}
      <ServiceModal
        isOpen={isServiceModalOpen && !isClient}
        onClose={() => setIsServiceModalOpen(false)}
        onSave={handleSaveService}
        onDelete={handleDeleteService}
        serviceToEdit={serviceToEdit}
        stores={stores}
        initialStoreId={initialStoreIdForService}
        onOpenStoreModal={() => {
          setIsServiceModalOpen(false);
          setIsStoreModalOpen(true);
        }}
      />

      {/* 2. Quick Debit Addition Modal */}
      <QuickDebitModal
        isOpen={isDebitModalOpen && !isClient}
        onClose={() => setIsDebitModalOpen(false)}
        service={selectedServiceForDebit}
        onConfirm={handleConfirmDebit}
      />

      {/* 3. Quick Payment Liquidation Modal */}
      <QuickPaymentModal
        isOpen={isPaymentModalOpen && !isClient}
        onClose={() => setIsPaymentModalOpen(false)}
        service={selectedServiceForPayment}
        financialBalance={selectedPaymentFinancialBalance ?? undefined}
        isLoading={financeDataLoading}
        onConfirm={handleConfirmPayment}
      />

      {/* 4. Store Profiles & CNPJ Lookup Modal */}
      <StoreModal
        isOpen={isStoreModalOpen && !isClient}
        onClose={() => setIsStoreModalOpen(false)}
        stores={stores}
        services={services}
        onSaveStore={handleSaveStore}
        onDeleteStore={handleDeleteStore}
        onResetAllServices={handleResetAllServices}
        onSelectStoreToFilter={setSelectedStoreId}
        user={user}
      />

      {/* 5. Service Photo Gallery Modal */}
      <PhotoGalleryModal
        isOpen={isPhotoModalOpen}
        onClose={() => setIsPhotoModalOpen(false)}
        service={selectedServiceForPhoto}
        onAddPhotos={handleAddPhotosToService}
        onDeletePhoto={handleDeletePhotoFromService}
        readOnly={isClient}
      />

      {/* 6.1 Play Store & APK Generation Modal */}
      <PlayStoreApkModal
        isOpen={isPlayStoreApkModalOpen && !isClient}
        onClose={() => setIsPlayStoreApkModalOpen(false)}
      />

      {/* 7. Google Auth Profile Modal */}
      <GoogleAuthModal
        isOpen={isGoogleAuthModalOpen}
        onClose={() => setIsGoogleAuthModalOpen(false)}
        user={user}
        onUpdateUser={setUser}
        stores={stores}
        onUpdateStores={setStores}
        services={services}
        onOpenStoreModal={() => setIsStoreModalOpen(true)}
        onPageChange={setCurrentPage}
        onLogout={() => {
          logoutUser();
          void executeGoogleLogout().catch((error) => console.warn('[Auth] Falha ao encerrar sessÃ£o Firebase:', error));
          setUser(null);
          setIsGoogleAuthModalOpen(false);
        }}
      />

      {/* Central de notificaÃ§Ãµes do cliente: histÃ³rico prÃ³prio, sem controles administrativos */}
      {isClient && <ClientNotificationCenterModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        notifications={notifications}
        onMarkAllAsRead={handleMarkClientNotificationsAsRead}
      />}

      {/* 8. Mobile & Browser Notification Center Modal (apenas gestÃ£o/admin) */}
      {!isClient && (
        <NotificationCenterModal
          isOpen={isNotificationModalOpen && !isClient}
          onClose={() => setIsNotificationModalOpen(false)}
          notifications={notifications.filter((n) => n.audience === 'admin' && n.type === 'solicitacao_visita')}
          onMarkAllAsRead={handleMarkAllNotificationsAsRead}
          onClearAll={handleClearAllNotifications}
          onNotificationClick={handleNotificationClick}
          pixConfig={pixConfig}
        />
      )}

      {/* 9. Automatic Data Synchronization & Cloud Backup Modal */}
      <AutoSyncModal
        isOpen={isAutoSyncModalOpen && !isClient}
        onClose={() => setIsAutoSyncModalOpen(false)}
        syncStatus={syncStatus}
        syncSettings={syncSettings}
        onUpdateSettings={handleUpdateSyncSettings}
        syncLogs={syncLogs}
        onClearLogs={handleClearSyncLogs}
        onTriggerSync={handleTriggerManualSync}
        services={services}
        stores={stores}
        user={user}
        onReloadData={handleReloadAllData}
        onOpenFirebaseBackupSchedule={() => setIsFirebaseBackupModalOpen(true)}
      />

      {/* 10. Scheduled Firebase Backup & Cloud Redundancy Modal */}
      <FirebaseBackupScheduleModal
        isOpen={isFirebaseBackupModalOpen && !isClient}
        onClose={() => setIsFirebaseBackupModalOpen(false)}
        user={user}
        onReloadData={handleReloadAllData}
        initialTab={backupScheduleTab}
      />

      {/* 11. Modal para Gerar Comprovante com Valor Recebido e NotificaÃ§Ã£o ao Cliente */}
      <GenerateReceiptModal
        isOpen={isGenerateReceiptModalOpen && !isClient}
        onClose={() => {
          setIsGenerateReceiptModalOpen(false);
          setPreSelectedReceiptServiceId(undefined);
        }}
        services={services}
        stores={stores}
        currentUser={user}
        preSelectedServiceId={preSelectedReceiptServiceId}
        onReceiptGenerated={({ receipt, updatedService, notificationMessage }) => {
          const targetStore = stores.find((store) => store.id === receipt.storeId);
          let serviceToSave = updatedService;
          if (updatedService.paymentStatus === 'pago' && (!updatedService.consolidatedReceipt || Math.abs(updatedService.consolidatedReceipt.totalServiceCharged - (updatedService.valueCharged + (updatedService.valueDebit || 0))) >= 0.01 || (updatedService.consolidatedReceipt.paymentHistory?.length || 0) !== (updatedService.paymentHistory?.length || 0))) {
            const consolidatedReceipt = buildConsolidatedReceipt(
              updatedService,
              updatedService.paymentHistory || [],
              user?.email || 'Administrador',
              targetStore
            );
            serviceToSave = { ...updatedService, consolidatedReceipt };
            saveNewGeneratedReceipt(consolidatedReceipt);
          }

          setServices((previous) => {
            const next = previous.map((item) => item.id === serviceToSave.id ? serviceToSave : item);
            saveServices(next);
            return next;
          });
          saveCloudService(serviceToSave).catch((error) => console.warn('[Comprovantes] Falha ao sincronizar serviÃ§o com comprovante:', error));

          // Na quitaÃ§Ã£o, envia o consolidado com todas as parcelas; em pagamentos parciais, envia o recibo da parcela.
          const receiptToNotify = serviceToSave.consolidatedReceipt || receipt;
          const clientNotif = createClientReceiptNotification({ receipt: receiptToNotify, store: targetStore });
          const targetedClientNotification: AppNotification = {
            ...clientNotif,
            storeId: receipt.storeId,
            audience: 'client',
          };
          saveCloudNotification(targetedClientNotification).catch((error) => {
            console.warn('[Notifications] Falha ao enviar comprovante ao cliente:', error);
          });

          addSyncLog({
            timestamp: new Date().toISOString(),
            action: 'Comprovante Emitido & Notificado',
            itemCount: 1,
            status: 'success',
            details: `${notificationMessage} ${serviceToSave.consolidatedReceipt ? `Comprovante consolidado #${serviceToSave.consolidatedReceipt.receiptNumber} com ${serviceToSave.consolidatedReceipt.paymentHistory?.length || 0} parcela(s).` : ''}`,
          });
        }}
      />


      {/* Janela central de notificaÃ§Ã£o */}
      <InAppNotificationToast
        notification={activeToastNotification}
        onDismiss={() => setActiveToastNotification(null)}
        onActionClick={(notif) => {
          handleNotificationClick(notif);
          setActiveToastNotification(null);
        }}
        onConfirmVisit={handleConfirmVisitFromNotification}
      />

    </div>
  );
}


