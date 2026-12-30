import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  setDoc,
  writeBatch,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  getDocFromServer,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import {
  AuthSettings,
  CloudBackupItem,
  CloudDatabaseStatus,
  ServiceRecord,
  StoreProfile,
  SyncSettings,
  UserProfile,
  AppNotification,
  ObraRecord,
  VisitaRecord,
  MaterialPurchaseRecord,
  FinanceSettings,
  FinancialPaymentRecord
} from '../types';
import {
  loadAuthSettings,
  loadServices,
  loadStores,
  loadUser,
  saveAuthSettings,
  saveServices,
  saveStores,
  saveUser,
  loadAllUserProfiles,
  saveAllUserProfiles,
  loadDeletedUserEmails,
  loadNotifications,
  saveNotifications,
  loadObras,
  saveObras,
  loadVisitas,
  saveVisitas
} from './storage';
import { addSyncLog, loadSyncSettings, saveSyncSettings } from './sync';

const SETTINGS_DOC_ID = 'app_config';
const BRANDING_DOC_ID = 'public_branding';
const SETTINGS_COLLECTION = 'settings';
const BACKUPS_COLLECTION = 'backups';
const SERVICES_COLLECTION = 'services';
const STORES_COLLECTION = 'stores';
const PROFILES_COLLECTION = 'userProfiles';
const NOTIFICATIONS_COLLECTION = 'notifications';
const OBRAS_COLLECTION = 'obras';
const VISITAS_COLLECTION = 'visitas';
const FINANCIAL_RECORDS_COLLECTION = 'financialRecords';


// ============================================================
// REGISTROS FINANCEIROS INTERNOS - ACESSO EXCLUSIVO DO ADM
// ============================================================

const FINANCE_ADMIN_EMAIL = 'empreiteirosaminesoficial@gmail.com';
const FINANCE_SETTINGS_DOC_ID = 'finance_settings';

function isAuthorizedFinanceAdmin(): boolean {
  const currentUser = auth.currentUser;
  return Boolean(
    currentUser &&
    currentUser.email?.toLowerCase() === FINANCE_ADMIN_EMAIL &&
    currentUser.emailVerified
  );
}

/** Salva uma compra de material na coleção financeira privada. */
export async function saveCloudMaterialPurchase(
  purchase: MaterialPurchaseRecord
): Promise<boolean> {
  if (!isAuthorizedFinanceAdmin() || !purchase?.id || !purchase.storeId || !purchase.serviceId) {
    return false;
  }

  try {
    await setDoc(
      doc(db, FINANCIAL_RECORDS_COLLECTION, `material_${purchase.id}`),
      { recordType: 'material_purchase', ...purchase },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error('[Finance] Falha ao salvar compra de material:', error);
    return false;
  }
}

/** Consulta compras de material exclusivamente no servidor. */
export async function fetchCloudMaterialPurchases(
  storeIds?: string[]
): Promise<MaterialPurchaseRecord[]> {
  if (!isAuthorizedFinanceAdmin()) {
    throw new Error('Sessão administrativa não autorizada para consultar compras financeiras.');
  }

  try {
    const result = await getDocsFromServer(
      query(
        collection(db, FINANCIAL_RECORDS_COLLECTION),
        where('recordType', '==', 'material_purchase')
      )
    );

    const allowedStores = storeIds?.length ? new Set(storeIds) : null;

    return result.docs
      .map((item) => {
        const { recordType: _recordType, ...data } = item.data();
        return data as MaterialPurchaseRecord;
      })
      .filter((purchase) => !allowedStores || allowedStores.has(purchase.storeId));
  } catch (error) {
    console.error('[Finance] Falha ao consultar compras de material:', error);
    throw error;
  }
}

/** Exclui uma compra de material da coleção privada. */
export async function deleteCloudMaterialPurchase(id: string): Promise<boolean> {
  if (!isAuthorizedFinanceAdmin() || !id) return false;

  try {
    await deleteDoc(doc(db, FINANCIAL_RECORDS_COLLECTION, `material_${id}`));
    return true;
  } catch (error) {
    console.error('[Finance] Falha ao excluir compra de material:', error);
    return false;
  }
}

/** Salva um pagamento e seu rateio cronológico na coleção privada. */
export async function saveCloudFinancialPayment(
  payment: FinancialPaymentRecord
): Promise<boolean> {
  if (!isAuthorizedFinanceAdmin() || !payment?.id || !payment.storeId) {
    return false;
  }

  try {
    await setDoc(
      doc(db, FINANCIAL_RECORDS_COLLECTION, `payment_${payment.id}`),
      { recordType: 'payment', ...payment },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error('[Finance] Falha ao salvar pagamento:', error);
    return false;
  }
}

/** Grava todos os documentos de um recebimento distribuído em uma única operação atômica. */
export async function saveCloudFinancialPayments(
  payments: FinancialPaymentRecord[]
): Promise<boolean> {
  if (
    !isAuthorizedFinanceAdmin() ||
    !Array.isArray(payments) ||
    payments.length === 0 ||
    payments.length > 500 ||
    payments.some(payment =>
      !payment?.id ||
      !payment.storeId ||
      !Number.isFinite(payment.amount) ||
      payment.amount <= 0 ||
      !Array.isArray(payment.allocations) ||
      payment.allocations.length === 0
    )
  ) {
    return false;
  }

  try {
    const batch = writeBatch(db);
    for (const payment of payments) {
      batch.set(
        doc(db, FINANCIAL_RECORDS_COLLECTION, `payment_${payment.id}`),
        { recordType: 'payment', ...payment },
        { merge: true }
      );
    }
    await batch.commit();
    return true;
  } catch (error) {
    console.error('[Finance] Falha ao salvar recebimento distribuído em lote:', error);
    return false;
  }
}

/** Consulta pagamentos e rateios exclusivamente no servidor. */
export async function fetchCloudFinancialPayments(
  storeIds?: string[]
): Promise<FinancialPaymentRecord[]> {
  if (!isAuthorizedFinanceAdmin()) {
    throw new Error('Sessão administrativa não autorizada para consultar pagamentos financeiros.');
  }

  try {
    const result = await getDocsFromServer(
      query(
        collection(db, FINANCIAL_RECORDS_COLLECTION),
        where('recordType', '==', 'payment')
      )
    );

    const allowedStores = storeIds?.length ? new Set(storeIds) : null;

    return result.docs
      .map((item) => {
        const { recordType: _recordType, ...data } = item.data();
        return data as FinancialPaymentRecord;
      })
      .filter((payment) => !allowedStores || allowedStores.has(payment.storeId));
  } catch (error) {
    console.error('[Finance] Falha ao consultar pagamentos:', error);
    throw error;
  }
}

/** Carrega as configurações financeiras privadas do ADM. */
export async function loadCloudFinanceSettings(): Promise<FinanceSettings | null> {
  if (!isAuthorizedFinanceAdmin()) {
    throw new Error('Sessão administrativa não autorizada para consultar as configurações financeiras.');
  }

  try {
    const snapshot = await getDocFromServer(
      doc(db, FINANCIAL_RECORDS_COLLECTION, FINANCE_SETTINGS_DOC_ID)
    );

    if (!snapshot.exists()) return null;

    const { recordType: _recordType, ...settings } = snapshot.data();
    return settings as FinanceSettings;
  } catch (error) {
    console.error('[Finance] Falha ao carregar configurações financeiras:', error);
    throw error;
  }
}

/** Salva as configurações financeiras na coleção privada do ADM. */
export async function saveCloudFinanceSettings(
  settings: FinanceSettings
): Promise<boolean> {
  if (!isAuthorizedFinanceAdmin() || !settings) return false;

  try {
    await setDoc(
      doc(db, FINANCIAL_RECORDS_COLLECTION, FINANCE_SETTINGS_DOC_ID),
      { recordType: 'finance_settings', ...settings },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error('[Finance] Falha ao salvar configurações financeiras:', error);
    return false;
  }
}
/**
 * Verifica o status da conexão em tempo real com o banco de dados Firebase Firestore
 */
export async function checkCloudDatabaseStatus(): Promise<CloudDatabaseStatus> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      connected: false,
      lastChecked: new Date().toISOString(),
      databaseId: '(default)',
      error: 'Dispositivo em modo offline (dados seguros em cache local)',
    };
  }

  try {
    // Testa conectividade com documento de verificação com timeout seguro
    const fetchCheck = getDocFromServer(doc(db, 'test', 'connection'));
    const timeoutCheck = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), 3500)
    );
    // Uma falha no teste do servidor significa indisponibilidade real; não
    // podemos anunciar conexão ativa com base apenas no cache local.
    await Promise.race([fetchCheck, timeoutCheck]);

    // Busca contagem de backups existentes na nuvem
    let totalBackups = 0;
    let lastBackupAt: string | undefined;

    try {
      const backupsSnap = await getDocs(collection(db, BACKUPS_COLLECTION));
      totalBackups = backupsSnap.size;
      backupsSnap.forEach((d) => {
        const data = d.data();
        if (data.timestamp && (!lastBackupAt || data.timestamp > lastBackupAt)) {
          lastBackupAt = data.timestamp;
        }
      });
    } catch {
      // Não bloqueia caso ainda não haja coleção
    }

    return {
      connected: true,
      lastChecked: new Date().toISOString(),
      databaseId: '(default)',
      totalCloudBackups: totalBackups,
      lastBackupAt: lastBackupAt,
    };
  } catch (err: any) {
    console.warn('[CloudDatabase] Falha ao verificar status:', err?.message || err);
    return {
      connected: false,
      lastChecked: new Date().toISOString(),
      error: err?.message || 'Falha de comunicação com o Firestore',
    };
  }
}

/**
 * Salva as configurações atuais do aplicativo no Banco de Dados em Nuvem (Firestore)
 */
export async function saveCloudAppSettings(
  customSettings?: {
    syncSettings?: SyncSettings;
    authSettings?: AuthSettings;
    updatedBy?: string;
  }
): Promise<boolean> {
  try {
    const sync = customSettings?.syncSettings || loadSyncSettings();
    const auth = customSettings?.authSettings || loadAuthSettings();
    const currentUser = loadUser();

    const payload = {
      id: SETTINGS_DOC_ID,
      syncSettings: sync,
      authSettings: auth,
      updatedAt: new Date().toISOString(),
      updatedBy: customSettings?.updatedBy || currentUser?.email || 'empreiteirosaminesoficial@gmail.com',
    };

    await setDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID), payload, { merge: true });

    addSyncLog({
      timestamp: new Date().toISOString(),
      action: 'Configurações Salvas na Nuvem',
      itemCount: 1,
      status: 'success',
      details: 'Configurações de sincronização e autenticação gravadas no Firestore com sucesso.',
    });

    return true;
  } catch (err: any) {
    console.error('[CloudDatabase] Erro ao salvar configurações no Firestore:', err);
    addSyncLog({
      timestamp: new Date().toISOString(),
      action: 'Erro ao Salvar Configurações na Nuvem',
      itemCount: 0,
      status: 'error',
      details: err?.message || 'Falha ao gravar configurações no banco de dados.',
    });
    return false;
  }
}

/**
 * Carrega as configurações do aplicativo salvas no Banco de Dados em Nuvem
 */
export async function loadCloudAppSettings(): Promise<{
  syncSettings?: SyncSettings;
  authSettings?: AuthSettings;
  updatedAt?: string;
  updatedBy?: string;
} | null> {
  try {
    const docSnap = await getDocFromServer(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID));
    if (!docSnap.exists()) {
      return null;
    }

    const data = docSnap.data();

    if (data.syncSettings) {
      saveSyncSettings(data.syncSettings);
    }
    if (data.authSettings) {
      saveAuthSettings(data.authSettings);
    }

    return {
      syncSettings: data.syncSettings,
      authSettings: data.authSettings,
      updatedAt: data.updatedAt,
      updatedBy: data.updatedBy,
    };
  } catch (err) {
    console.warn('[CloudDatabase] Configurações não encontradas ou erro de leitura:', err);
    throw err;
  }
}

/**
 * Cria um Snapshot Completo de Backup de Dados no Firestore
 */
export async function createCloudBackup(notes?: string, userEmail?: string): Promise<CloudBackupItem | null> {
  try {
    const services = loadServices();
    const stores = loadStores();
    const profilesRecord = loadAllUserProfiles();
    const profiles = Object.values(profilesRecord);
    const currentUser = loadUser();

    const timestamp = new Date().toISOString();
    const dateFormatted = timestamp.replace(/[:.-]/g, '').substring(0, 15);
    const backupId = `backup_${dateFormatted}_${Math.random().toString(36).substring(2, 6)}`;

    // Remove imagens excessivamente pesadas apenas se excederem o tamanho seguro
    const sanitizedServices = services.map(s => {
      if (s.photos && s.photos.length > 5) {
        return { ...s, photos: s.photos.slice(0, 5) };
      }
      return s;
    });

    const backupData: CloudBackupItem = {
      id: backupId,
      timestamp,
      version: '2.0.0',
      createdBy: userEmail || currentUser?.email || 'empreiteirosaminesoficial@gmail.com',
      servicesCount: sanitizedServices.length,
      storesCount: stores.length,
      profilesCount: profiles.length,
      services: sanitizedServices,
      stores: stores,
      userProfiles: profiles,
      notes: notes || 'Backup em nuvem com preservação integral de dados',
    };

    // Grava o documento de backup no Firestore
    const docPayload = {
      id: backupData.id,
      timestamp: backupData.timestamp,
      version: backupData.version,
      createdBy: backupData.createdBy,
      servicesCount: backupData.servicesCount,
      storesCount: backupData.storesCount,
      profilesCount: backupData.profilesCount,
      notes: backupData.notes,
      services: JSON.stringify(backupData.services),
      stores: JSON.stringify(backupData.stores),
      userProfiles: JSON.stringify(backupData.userProfiles),
    };

    await setDoc(doc(db, BACKUPS_COLLECTION, backupId), docPayload);

    addSyncLog({
      timestamp: new Date().toISOString(),
      action: 'Backup em Nuvem Criado',
      itemCount: services.length + stores.length + profiles.length,
      status: 'success',
      details: `Backup #${backupId} gravado no Firestore (${services.length} serviços, ${stores.length} lojas, ${profiles.length} usuários).`,
    });

    return backupData;
  } catch (err: any) {
    console.error('[CloudDatabase] Erro ao criar backup na nuvem:', err);
    addSyncLog({
      timestamp: new Date().toISOString(),
      action: 'Falha na Criação de Backup em Nuvem',
      itemCount: 0,
      status: 'error',
      details: err?.message || 'Falha ao gravar backup no banco de dados Firestore.',
    });
    throw err;
  }
}

/**
 * Lista todos os backups armazenados no Banco de Dados em Nuvem
 */
export async function listCloudBackups(limitCount: number = 20): Promise<CloudBackupItem[]> {
  try {
    const backupsQuery = query(
      collection(db, BACKUPS_COLLECTION),
      orderBy('timestamp', 'desc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(backupsQuery).catch(async () => {
      // Fallback sem orderBy se índice ainda não criado
      return await getDocs(collection(db, BACKUPS_COLLECTION));
    });

    const backups: CloudBackupItem[] = [];

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      let parsedServices: ServiceRecord[] = [];
      let parsedStores: StoreProfile[] = [];
      let parsedProfiles: UserProfile[] = [];

      try {
        parsedServices = typeof data.services === 'string' ? JSON.parse(data.services) : data.services || [];
      } catch {
        parsedServices = [];
      }

      try {
        parsedStores = typeof data.stores === 'string' ? JSON.parse(data.stores) : data.stores || [];
      } catch {
        parsedStores = [];
      }

      try {
        parsedProfiles = typeof data.userProfiles === 'string' ? JSON.parse(data.userProfiles) : data.userProfiles || [];
      } catch {
        parsedProfiles = [];
      }

      backups.push({
        id: data.id || docSnap.id,
        timestamp: data.timestamp || new Date().toISOString(),
        version: data.version || '1.0.0',
        createdBy: data.createdBy || 'Sistema',
        servicesCount: data.servicesCount || parsedServices.length,
        storesCount: data.storesCount || parsedStores.length,
        profilesCount: data.profilesCount || parsedProfiles.length,
        notes: data.notes,
        services: parsedServices,
        stores: parsedStores,
        userProfiles: parsedProfiles,
      });
    });

    // Ordenação garantida por timestamp decrescente
    backups.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return backups;
  } catch (err) {
    console.warn('[CloudDatabase] Falha ao listar backups:', err);
    return [];
  }
}

/**
 * Restaura o aplicativo a partir de um backup na nuvem
 */
export async function restoreCloudBackup(backup: CloudBackupItem): Promise<{
  success: boolean;
  servicesCount: number;
  storesCount: number;
  profilesCount: number;
}> {
  try {
    if (backup.services && Array.isArray(backup.services) && backup.services.length > 0) {
      saveServices(backup.services);
    }

    if (backup.stores && Array.isArray(backup.stores) && backup.stores.length > 0) {
      saveStores(backup.stores);
    }

    if (backup.userProfiles && Array.isArray(backup.userProfiles) && backup.userProfiles.length > 0) {
      const profilesToSave: Record<string, UserProfile> = {};
      backup.userProfiles.forEach(p => {
        if (p.email) profilesToSave[p.email.toLowerCase()] = p;
      });
      saveAllUserProfiles(profilesToSave);
    }

    addSyncLog({
      timestamp: new Date().toISOString(),
      action: 'Restauração de Backup em Nuvem',
      itemCount: (backup.services?.length || 0) + (backup.stores?.length || 0),
      status: 'success',
      details: `Restauração concluída a partir do backup #${backup.id}.`,
    });

    return {
      success: true,
      servicesCount: backup.services?.length || 0,
      storesCount: backup.stores?.length || 0,
      profilesCount: backup.userProfiles?.length || 0,
    };
  } catch (err: any) {
    console.error('[CloudDatabase] Erro na restauração de backup:', err);
    throw err;
  }
}

/**
 * Exclui um backup armazenado na nuvem
 */
export async function deleteCloudBackup(backupId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, BACKUPS_COLLECTION, backupId));
    addSyncLog({
      timestamp: new Date().toISOString(),
      action: 'Backup em Nuvem Excluído',
      itemCount: 1,
      status: 'success',
      details: `Backup #${backupId} removido da nuvem.`,
    });
    return true;
  } catch (err: any) {
    console.error('[CloudDatabase] Erro ao excluir backup da nuvem:', err);
    return false;
  }
}

/**
 * Sincronização Inteligente Bidirecional de Dados com o Firestore:
 * - Salva alterações locais no banco de dados em nuvem
 * - Puxa atualizações recentes que foram salvas na nuvem
 */
export async function syncWithCloudDatabase(): Promise<{
  success: boolean;
  uploadedCount: number;
  downloadedCount: number;
  error?: string;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.email?.trim().toLowerCase() !== 'empreiteirosaminesoficial@gmail.com' || currentUser.emailVerified !== true) {
    return { success: false, uploadedCount: 0, downloadedCount: 0, error: 'Sincronização global permitida somente para o administrador Google verificado.' };
  }
  try {
    const localServices = loadServices();
    const localStores = loadStores();
    const localProfilesRecord = loadAllUserProfiles();
    const localProfiles = Object.values(localProfilesRecord);

    // 1. Sincroniza Configurações
    // Load remote settings before saving, so cloud values are not overwritten.
    await loadCloudAppSettings();
    const settingsSaved = await saveCloudAppSettings();
    if (!settingsSaved) {
      throw new Error('Unable to safely save application settings.');
    }

    // 2. Busca e Mescla Serviços da Nuvem
    let uploadedCount = 0;
    let downloadedCount = 0;

    // Busca serviços remotos da coleção /services
    const remoteServicesSnap = await getDocs(collection(db, SERVICES_COLLECTION)).catch(() => null);
    const remoteServicesMap = new Map<string, ServiceRecord>();

    if (remoteServicesSnap && !remoteServicesSnap.empty) {
      remoteServicesSnap.forEach((d) => {
        const s = d.data() as ServiceRecord;
        if (s.id) remoteServicesMap.set(s.id, s);
      });
    }

    // Mesclagem com regra de timestamp mais recente
    const mergedServices: ServiceRecord[] = [...localServices];

    // Verifica serviços remotos que não estão no local ou são mais novos
    remoteServicesMap.forEach((remoteService, id) => {
      const localIndex = mergedServices.findIndex((s) => s.id === id);
      if (localIndex === -1) {
        mergedServices.push(remoteService);
        downloadedCount++;
      } else {
        const localService = mergedServices[localIndex];
        const localTime = new Date(localService.updatedAt || localService.createdAt || 0).getTime();
        const remoteTime = new Date(remoteService.updatedAt || remoteService.createdAt || 0).getTime();
        if (remoteTime > localTime) {
          mergedServices[localIndex] = remoteService;
          downloadedCount++;
        }
      }
    });

    // Envia serviços locais para a nuvem
    for (const service of localServices) {
      const remote = remoteServicesMap.get(service.id);
      const localTime = new Date(service.updatedAt || service.createdAt || 0).getTime();
      const remoteTime = remote ? new Date(remote.updatedAt || remote.createdAt || 0).getTime() : 0;

      if (!remote || localTime > remoteTime) {
        // Envia para o Firestore
        await setDoc(doc(db, SERVICES_COLLECTION, service.id), {
          ...service,
          updatedAt: service.updatedAt || new Date().toISOString(),
        }, { merge: true });
        uploadedCount++;
      }
    }

    // Salva serviços consolidados localmente se houve novidades
    if (downloadedCount > 0) {
      saveServices(mergedServices);
    }

    // 3. Sincroniza Lojas / Clientes
    const remoteStoresSnap = await getDocs(collection(db, STORES_COLLECTION)).catch(() => null);
    const remoteStoresMap = new Map<string, StoreProfile>();

    if (remoteStoresSnap && !remoteStoresSnap.empty) {
      remoteStoresSnap.forEach((d) => {
        const s = d.data() as StoreProfile;
        if (s.id) remoteStoresMap.set(s.id, s);
      });
    }

    const mergedStores: StoreProfile[] = [...localStores];
    remoteStoresMap.forEach((remoteStore, id) => {
      const localIndex = mergedStores.findIndex((s) => s.id === id);
      if (localIndex === -1) {
        mergedStores.push(remoteStore);
        downloadedCount++;
      }
    });

    for (const store of localStores) {
      const remote = remoteStoresMap.get(store.id);
      if (!remote) {
        await setDoc(doc(db, STORES_COLLECTION, store.id), {
          ...store,
          updatedAt: store.updatedAt || new Date().toISOString(),
        }, { merge: true });
        uploadedCount++;
      }
    }

    if (downloadedCount > 0) {
      saveStores(mergedStores);
    }

    // 4. Sincroniza Perfis de Usuário
    const deletedEmailsList = loadDeletedUserEmails().map(e => e.toLowerCase());
    const remoteProfilesSnap = await getDocs(collection(db, PROFILES_COLLECTION)).catch(() => null);
    const remoteProfilesMap = new Map<string, UserProfile>();

    if (remoteProfilesSnap && !remoteProfilesSnap.empty) {
      for (const d of remoteProfilesSnap.docs) {
        const p = d.data() as UserProfile;
        const pEmail = (p.email || '').trim().toLowerCase();
        // Se o perfil remoto estiver na lista de excluídos pelo administrador, remove do Firestore
        if (pEmail && deletedEmailsList.includes(pEmail)) {
          await deleteDoc(d.ref).catch(() => {});
        } else if (pEmail) {
          remoteProfilesMap.set(pEmail, p);
        }
      }
    }

    const mergedProfiles = [...localProfiles].filter(p => !deletedEmailsList.includes(p.email.toLowerCase()));
    remoteProfilesMap.forEach((remoteProf, email) => {
      if (deletedEmailsList.includes(email)) return;
      const localIdx = mergedProfiles.findIndex(p => p.email.toLowerCase() === email);
      if (localIdx === -1) {
        mergedProfiles.push(remoteProf);
        downloadedCount++;
      } else {
        const localTime = new Date(mergedProfiles[localIdx].statusUpdatedAt || 0).getTime();
        const remoteTime = new Date(remoteProf.statusUpdatedAt || 0).getTime();
        if (remoteTime > localTime) {
          mergedProfiles[localIdx] = remoteProf;
        }
      }
    });

    for (const prof of localProfiles) {
      if (deletedEmailsList.includes(prof.email.toLowerCase())) continue;
      const safeDocId = prof.email.toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_');
      await setDoc(doc(db, PROFILES_COLLECTION, safeDocId), prof, { merge: true });
    }

    const profilesToSave: Record<string, UserProfile> = {};
    mergedProfiles.forEach((p) => {
      if (p.email && !deletedEmailsList.includes(p.email.toLowerCase())) {
        profilesToSave[p.email.toLowerCase()] = p;
      }
    });
    saveAllUserProfiles(profilesToSave);

    // 5. Sincroniza Notificações do Sistema
    const localNotifications = loadNotifications();
    const remoteNotifsSnap = await getDocs(collection(db, NOTIFICATIONS_COLLECTION)).catch(() => null);
    const remoteNotifsMap = new Map<string, AppNotification>();

    if (remoteNotifsSnap && !remoteNotifsSnap.empty) {
      remoteNotifsSnap.forEach((d) => {
        const notif = d.data() as AppNotification;
        if (notif.id) remoteNotifsMap.set(notif.id, notif);
      });
    }

    const mergedNotifs: AppNotification[] = [...localNotifications];
    remoteNotifsMap.forEach((remoteNotif, id) => {
      const localIdx = mergedNotifs.findIndex((n) => n.id === id);
      if (localIdx === -1) {
        mergedNotifs.push(remoteNotif);
        downloadedCount++;
      } else {
        if (remoteNotif.read && !mergedNotifs[localIdx].read) {
          mergedNotifs[localIdx] = remoteNotif;
        }
      }
    });

    for (const notif of localNotifications) {
      if (!remoteNotifsMap.has(notif.id)) {
        await setDoc(doc(db, NOTIFICATIONS_COLLECTION, notif.id), notif, { merge: true }).catch(() => {});
        uploadedCount++;
      }
    }

    mergedNotifs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    saveNotifications(mergedNotifs);

    // 6. Sincroniza Obras
    const localObras = loadObras();
    const remoteObrasSnap = await getDocs(collection(db, OBRAS_COLLECTION)).catch(() => null);
    const remoteObrasMap = new Map<string, ObraRecord>();

    if (remoteObrasSnap && !remoteObrasSnap.empty) {
      remoteObrasSnap.forEach((d) => {
        const obra = d.data() as ObraRecord;
        if (obra.id) remoteObrasMap.set(obra.id, obra);
      });
    }

    const mergedObras: ObraRecord[] = [...localObras];
    remoteObrasMap.forEach((remoteObra, id) => {
      const localIdx = mergedObras.findIndex((o) => o.id === id);
      if (localIdx === -1) {
        mergedObras.push(remoteObra);
        downloadedCount++;
      } else {
        const localTime = new Date(mergedObras[localIdx].updatedAt || 0).getTime();
        const remoteTime = new Date(remoteObra.updatedAt || 0).getTime();
        if (remoteTime > localTime) {
          mergedObras[localIdx] = remoteObra;
          downloadedCount++;
        }
      }
    });

    for (const obra of localObras) {
      const remote = remoteObrasMap.get(obra.id);
      const localTime = new Date(obra.updatedAt || 0).getTime();
      const remoteTime = remote ? new Date(remote.updatedAt || 0).getTime() : 0;
      if (!remote || localTime > remoteTime) {
        await setDoc(doc(db, OBRAS_COLLECTION, obra.id), obra, { merge: true }).catch(() => {});
        uploadedCount++;
      }
    }
    saveObras(mergedObras);

    // 7. Sincroniza Visitas Técnicas
    const localVisitas = loadVisitas();
    const remoteVisitasSnap = await getDocs(collection(db, VISITAS_COLLECTION)).catch(() => null);
    const remoteVisitasMap = new Map<string, VisitaRecord>();

    if (remoteVisitasSnap && !remoteVisitasSnap.empty) {
      remoteVisitasSnap.forEach((d) => {
        const visita = d.data() as VisitaRecord;
        if (visita.id) remoteVisitasMap.set(visita.id, visita);
      });
    }

    const mergedVisitas: VisitaRecord[] = [...localVisitas];
    remoteVisitasMap.forEach((remoteVisita, id) => {
      const localIdx = mergedVisitas.findIndex((v) => v.id === id);
      if (localIdx === -1) {
        mergedVisitas.push(remoteVisita);
        downloadedCount++;
      } else {
        const localTime = new Date(mergedVisitas[localIdx].updatedAt || 0).getTime();
        const remoteTime = new Date(remoteVisita.updatedAt || 0).getTime();
        if (remoteTime > localTime) {
          mergedVisitas[localIdx] = remoteVisita;
          downloadedCount++;
        }
      }
    });

    for (const visita of localVisitas) {
      const remote = remoteVisitasMap.get(visita.id);
      const localTime = new Date(visita.updatedAt || 0).getTime();
      const remoteTime = remote ? new Date(remote.updatedAt || 0).getTime() : 0;
      if (!remote || localTime > remoteTime) {
        await setDoc(doc(db, VISITAS_COLLECTION, visita.id), visita, { merge: true }).catch(() => {});
        uploadedCount++;
      }
    }
    saveVisitas(mergedVisitas);

    // Atualiza o registro de sincronização
    const now = new Date().toISOString();
    const currentSyncSettings = loadSyncSettings();
    saveSyncSettings({
      ...currentSyncSettings,
      lastSyncedAt: now,
    });

    addSyncLog({
      timestamp: now,
      action: 'Sincronização com Banco de Dados Nuvem',
      itemCount: uploadedCount + downloadedCount,
      status: 'success',
      details: `Firestore sincronizado: ${uploadedCount} enviados para a nuvem, ${downloadedCount} baixados/atualizados.`,
    });

    return {
      success: true,
      uploadedCount,
      downloadedCount,
    };
  } catch (err: any) {
    console.error('[CloudDatabase] Erro durante a sincronização em nuvem:', err);
    addSyncLog({
      timestamp: new Date().toISOString(),
      action: 'Erro na Sincronização em Nuvem',
      itemCount: 0,
      status: 'error',
      details: err?.message || 'Falha ao sincronizar dados com o Firestore.',
    });
    return {
      success: false,
      uploadedCount: 0,
      downloadedCount: 0,
      error: err?.message || 'Erro de comunicação',
    };
  }
}

/**
 * Remove um perfil de usuário do Firestore na nuvem imediatamente
 */
export async function deleteCloudUserProfile(email: string): Promise<boolean> {
  const normEmail = (email || '').trim().toLowerCase();
  if (!normEmail || normEmail === 'empreiteirosaminesoficial@gmail.com') return false;

  try {
    const safeDocId = normEmail.replace(/[^a-zA-Z0-9_-]/g, '_');
    await deleteDoc(doc(db, PROFILES_COLLECTION, safeDocId));
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso: Não foi possível deletar documento remoto no Firestore:', err);
    return false;
  }
}

/**
 * Salva ou atualiza um perfil de usuário no Firestore na nuvem imediatamente
 */
export async function saveCloudUserProfile(profile: UserProfile): Promise<boolean> {
  const normEmail = (profile.email || '').trim().toLowerCase();
  if (!normEmail) return false;

  try {
    const safeDocId = normEmail.replace(/[^a-zA-Z0-9_-]/g, '_');
    await setDoc(doc(db, PROFILES_COLLECTION, safeDocId), profile, { merge: true });
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao salvar perfil no Firestore:', err);
    return false;
  }
}

/**
 * Busca o perfil de um usuário específico diretamente do Firestore pelo e-mail
 */
export async function fetchCloudUserProfileByEmail(email: string): Promise<UserProfile | null> {
  const normEmail = (email || '').trim().toLowerCase();
  if (!normEmail) return null;
  try {
    const safeDocId = normEmail.replace(/[^a-zA-Z0-9_-]/g, '_');
    const docSnap = await getDoc(doc(db, PROFILES_COLLECTION, safeDocId));
    if (docSnap.exists()) {
      return docSnap.data() as UserProfile;
    }
    return null;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao buscar perfil por email:', err);
    return null;
  }
}

/**
 * Listener em tempo real para Perfis de Usuário no Firestore
 */
export function listenCloudUserProfiles(callback: (profilesMap: Record<string, UserProfile>) => void): Unsubscribe {
  return onSnapshot(collection(db, PROFILES_COLLECTION), (snapshot) => {
    const profiles: Record<string, UserProfile> = {};
    const deletedList = loadDeletedUserEmails().map(e => e.toLowerCase());
    snapshot.forEach((d) => {
      const p = d.data() as UserProfile;
      const email = (p.email || '').trim().toLowerCase();
      if (email && !deletedList.includes(email)) {
        profiles[email] = p;
      }
    });
    callback(profiles);
  }, (error) => {
    console.warn('[CloudDatabase] Erro no listener de perfis:', error);
  });
}

/**
 * Salva ou atualiza um cadastro de loja/cliente no Firestore imediatamente
 */
export async function saveCloudStore(store: StoreProfile): Promise<boolean> {
  if (!store || !store.id) return false;
  try {
    await setDoc(doc(db, STORES_COLLECTION, store.id), {
      ...store,
      updatedAt: store.updatedAt || new Date().toISOString(),
    }, { merge: true });
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao salvar estabelecimento no Firestore:', err);
    return false;
  }
}

/**
 * Exclui uma loja/estabelecimento do Firestore imediatamente
 */
export async function deleteCloudStore(storeId: string): Promise<boolean> {
  if (!storeId) return false;
  try {
    // Revoga apenas os vínculos deste estabelecimento, preservando o perfil global por UID.
    const requestsSnapshot = await getDocs(collection(db, 'accessRequests'));
    for (const requestSnapshot of requestsSnapshot.docs) {
      const requestData = requestSnapshot.data();
      const currentIds = Array.isArray(requestData.storeIds)
        ? requestData.storeIds.filter((id: unknown): id is string => typeof id === 'string')
        : [];
      if (!currentIds.includes(storeId)) continue;
      const remainingIds = currentIds.filter((id: string) => id !== storeId);
      await deleteDoc(doc(db, STORES_COLLECTION, storeId, 'members', requestSnapshot.id));
      await setDoc(doc(db, 'accessRequests', requestSnapshot.id), {
        storeIds: remainingIds,
        status: requestData.status === 'approved' ? 'approved' : (requestData.status || 'pending'),
        reviewedAt: new Date().toISOString(),
      }, { merge: true });
    }
    // Dados históricos de serviços, obras, visitas e comprovantes não são apagados.
    await deleteDoc(doc(db, STORES_COLLECTION, storeId));
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao revogar vínculos e excluir loja no Firestore:', err);
    return false;
  }
}

/**
 * Busca todas as lojas do Firestore
 */
export async function fetchCloudStores(): Promise<StoreProfile[]> {
  try {
    const snap = await getDocs(collection(db, STORES_COLLECTION));
    const stores: StoreProfile[] = [];
    snap.forEach((d) => {
      const s = d.data() as StoreProfile;
      if (s.id) stores.push(s);
    });
    return stores;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao buscar lojas do Firestore:', err);
    return [];
  }
}

/**
 * Listener em tempo real para Lojas/Clientes no Firestore
 */
export function listenCloudStores(callback: (stores: StoreProfile[]) => void): Unsubscribe {
  return onSnapshot(collection(db, STORES_COLLECTION), (snapshot) => {
    const stores: StoreProfile[] = [];
    snapshot.forEach((d) => {
      const s = d.data() as StoreProfile;
      if (s.id) stores.push(s);
    });
    callback(stores);
  }, (error) => {
    console.warn('[CloudDatabase] Erro no listener de lojas:', error);
  });
}

/**
 * Salva ou atualiza um serviço no Firestore imediatamente
 */
/**
 * Publica somente o total final da Nota Fiscal no documento do serviço.
 * A base, os juros e os rateios continuam exclusivamente em financialRecords.
 * O cliente recebe apenas o total agregado, sem acesso à composição interna.
 */
export async function saveCloudServicePublicNotaFiscalTotal(
  serviceId: string,
  storeId: string,
  total: number
): Promise<boolean> {
  if (!isAuthorizedFinanceAdmin() || !serviceId || !storeId || !Number.isFinite(total) || total < 0) {
    return false;
  }
  try {
    await setDoc(doc(db, SERVICES_COLLECTION, serviceId), {
      id: serviceId,
      storeId,
      publicNotaFiscalTotal: Math.round((total + Number.EPSILON) * 100) / 100,
    }, { merge: true });
    return true;
  } catch (error) {
    console.error('[Finance] Falha ao atualizar total público da Nota Fiscal:', error);
    return false;
  }
}

export async function saveCloudService(service: ServiceRecord): Promise<boolean> {
  if (!service || !service.id || !service.storeId) return false;
  try {
    await setDoc(doc(db, SERVICES_COLLECTION, service.id), {
      ...service,
      updatedAt: service.updatedAt || new Date().toISOString(),
    }, { merge: true });
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao salvar serviço no Firestore:', err);
    return false;
  }
}

/**
 * Exclui um serviço do Firestore
 */
export async function deleteCloudService(serviceId: string): Promise<boolean> {
  if (!serviceId) return false;
  try {
    await deleteDoc(doc(db, SERVICES_COLLECTION, serviceId));
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao excluir serviço no Firestore:', err);
    return false;
  }
}

/**
 * Busca todos os serviços do Firestore
 */
export async function fetchCloudServices(): Promise<ServiceRecord[]> {
  try {
    const snap = await getDocs(collection(db, SERVICES_COLLECTION));
    const services: ServiceRecord[] = [];
    snap.forEach((d) => {
      const s = d.data() as ServiceRecord;
      if (s.id) services.push(s);
    });
    return services;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao buscar serviços do Firestore:', err);
    return [];
  }
}

/**
 * Listener em tempo real para Serviços no Firestore
 */
export function listenCloudServices(callback: (services: ServiceRecord[]) => void): Unsubscribe {
  return onSnapshot(collection(db, SERVICES_COLLECTION), (snapshot) => {
    const services: ServiceRecord[] = [];
    snapshot.forEach((d) => {
      const s = d.data() as ServiceRecord;
      if (s.id) services.push(s);
    });
    callback(services);
  }, (error) => {
    console.warn('[CloudDatabase] Erro no listener de serviços:', error);
  });
}

/**
 * Salva uma notificação no Firestore na nuvem imediatamente
 */
export async function saveCloudNotification(notification: AppNotification): Promise<boolean> {
  if (!notification || !notification.id) return false;
  try {
    await setDoc(doc(db, NOTIFICATIONS_COLLECTION, notification.id), notification, { merge: true });
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao salvar notificação no Firestore:', err);
    return false;
  }
}

/**
 * Exclui uma notificação do Firestore
 */
export async function deleteCloudNotification(notificationId: string): Promise<boolean> {
  if (!notificationId) return false;
  try {
    await deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, notificationId));
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao excluir notificação no Firestore:', err);
    return false;
  }
}

/**
 * Busca todas as notificações salvas no Firestore
 */
export async function fetchCloudNotifications(): Promise<AppNotification[]> {
  try {
    const snap = await getDocs(collection(db, NOTIFICATIONS_COLLECTION));
    const notifs: AppNotification[] = [];
    snap.forEach((d) => {
      const n = d.data() as AppNotification;
      if (n.id && n.audience !== 'client') notifs.push(n);
    });
    notifs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return notifs;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao buscar notificações do Firestore:', err);
    return [];
  }
}

/**
 * Listener em tempo real para Notificações no Firestore
 */
export function listenCloudNotifications(callback: (notifications: AppNotification[]) => void): Unsubscribe {
  return onSnapshot(collection(db, NOTIFICATIONS_COLLECTION), (snapshot) => {
    const notifs: AppNotification[] = [];
    snapshot.forEach((d) => {
      const n = d.data() as AppNotification;
      if (n.id && n.audience !== 'client') notifs.push(n);
    });
    notifs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    callback(notifs);
  }, (error) => {
    console.warn('[CloudDatabase] Erro no listener de notificações:', error);
  });
}

/**
 * Escuta somente notificações destinadas aos estabelecimentos autorizados do cliente.
 * A consulta é filtrada por storeId e audience para corresponder às regras do Firestore.
 */
export function listenClientNotifications(
  storeIds: string[],
  callback: (notifications: AppNotification[]) => void
): Unsubscribe {
  const uniqueStoreIds = [...new Set(storeIds.filter((id) => typeof id === 'string' && id.trim()))];
  if (uniqueStoreIds.length === 0) {
    callback([]);
    return () => {};
  }

  const notificationsById = new Map<string, AppNotification>();
  const unsubscribers = uniqueStoreIds.map((storeId) =>
    onSnapshot(
      query(
        collection(db, NOTIFICATIONS_COLLECTION),
        where('storeId', '==', storeId),
        where('audience', '==', 'client')
      ),
      (snapshot) => {
        snapshot.forEach((d) => {
          const notification = d.data() as AppNotification;
          if (notification.id && notification.storeId === storeId && notification.audience === 'client') {
            notificationsById.set(notification.id, notification);
          }
        });
        const merged = [...notificationsById.values()].sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        callback(merged);
      },
      (error) => {
        console.warn(`[CloudDatabase] Erro ao receber notificações do estabelecimento ${storeId}:`, error);
      }
    )
  );

  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}


/**
 * Salva uma Obra no Firestore
 */
export async function saveCloudObra(obra: ObraRecord): Promise<boolean> {
  if (!obra || !obra.id || !obra.storeId) return false;
  try {
    await setDoc(doc(db, OBRAS_COLLECTION, obra.id), {
      ...obra,
      updatedAt: obra.updatedAt || new Date().toISOString(),
    }, { merge: true });
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao salvar obra no Firestore:', err);
    return false;
  }
}

/**
 * Listener em tempo real para Obras no Firestore
 */
export function listenCloudObras(callback: (obras: ObraRecord[]) => void): Unsubscribe {
  return onSnapshot(collection(db, OBRAS_COLLECTION), (snapshot) => {
    const obras: ObraRecord[] = [];
    snapshot.forEach((d) => {
      const o = d.data() as ObraRecord;
      if (o.id) obras.push(o);
    });
    callback(obras);
  }, (error) => {
    console.warn('[CloudDatabase] Erro no listener de obras:', error);
  });
}

/**
 * Salva uma Visita Técnica no Firestore
 */
export async function saveCloudVisita(visita: VisitaRecord): Promise<boolean> {
  if (!visita || !visita.id || !visita.storeId) return false;
  try {
    await setDoc(doc(db, VISITAS_COLLECTION, visita.id), {
      ...visita,
      updatedAt: visita.updatedAt || new Date().toISOString(),
    }, { merge: true });
    return true;
  } catch (err) {
    const firebaseError = err as { code?: string; message?: string };
    console.error("[DIAGNOSTICO UID VISITA] requestedByUid:", visita.requestedByUid, "| authUid:", auth.currentUser?.uid, "| iguais:", visita.requestedByUid === auth.currentUser?.uid);
    console.error('[CloudDatabase] FALHA AO SALVAR VISITA:', {
      code: firebaseError?.code || 'sem código',
      message: firebaseError?.message || String(err),
      visitaId: visita.id,
      storeId: visita.storeId,
      requestedByUid: visita.requestedByUid,
      authUid: auth.currentUser?.uid,
      error: err,
    });
    return false;
  }
}

/**
 * Listener em tempo real para Visitas Técnicas no Firestore
 */
export function listenCloudVisitas(callback: (visitas: VisitaRecord[]) => void): Unsubscribe {
  return onSnapshot(collection(db, VISITAS_COLLECTION), (snapshot) => {
    const visitas: VisitaRecord[] = [];
    snapshot.forEach((d) => {
      const v = d.data() as VisitaRecord;
      if (v.id) visitas.push(v);
    });
    callback(visitas);
  }, (error) => {
    console.warn('[CloudDatabase] Erro no listener de visitas:', error);
  });
}

/** Escuta somente serviços dos estabelecimentos autorizados do cliente. */
export function listenClientServices(storeIds: string[], callback: (services: ServiceRecord[]) => void): Unsubscribe {
  const uniqueStoreIds = [...new Set(storeIds.filter((id) => typeof id === 'string' && id.trim()))];
  if (uniqueStoreIds.length === 0) { callback([]); return () => {}; }
  const byStore = new Map<string, Map<string, ServiceRecord>>();
  const readyStores = new Set<string>();
  const unsubscribers = uniqueStoreIds.map((storeId) => onSnapshot(
    query(collection(db, SERVICES_COLLECTION), where('storeId', '==', storeId)),
    (snapshot) => {
      const current = new Map<string, ServiceRecord>();
      snapshot.forEach((d) => { const item = d.data() as ServiceRecord; if (item.id) current.set(item.id, item); });
      byStore.set(storeId, current);
      readyStores.add(storeId);
      if (readyStores.size === uniqueStoreIds.length) callback(Array.from(byStore.values()).flatMap((items) => Array.from(items.values())));
    },
    (error) => console.warn('[CloudDatabase] Erro ao ouvir serviços do cliente:', error)
  ));
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}

/** Escuta obras/OS somente dos estabelecimentos autorizados do cliente. */
export function listenClientObras(storeIds: string[], callback: (obras: ObraRecord[]) => void): Unsubscribe {
  const uniqueStoreIds = [...new Set(storeIds.filter((id) => typeof id === 'string' && id.trim()))];
  if (uniqueStoreIds.length === 0) { callback([]); return () => {}; }
  const byStore = new Map<string, Map<string, ObraRecord>>();
  const readyStores = new Set<string>();
  const unsubscribers = uniqueStoreIds.map((storeId) => onSnapshot(
    query(collection(db, OBRAS_COLLECTION), where('storeId', '==', storeId)),
    (snapshot) => {
      const current = new Map<string, ObraRecord>();
      snapshot.forEach((d) => { const item = d.data() as ObraRecord; if (item.id) current.set(item.id, item); });
      byStore.set(storeId, current);
      readyStores.add(storeId);
      if (readyStores.size === uniqueStoreIds.length) callback(Array.from(byStore.values()).flatMap((items) => Array.from(items.values())));
    },
    (error) => console.warn('[CloudDatabase] Erro ao ouvir obras do cliente:', error)
  ));
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}

/** Escuta visitas somente dos estabelecimentos autorizados do cliente. */
export function listenClientVisitas(storeIds: string[], callback: (visitas: VisitaRecord[]) => void): Unsubscribe {
  const uniqueStoreIds = [...new Set(storeIds.filter((id) => typeof id === 'string' && id.trim()))];
  if (uniqueStoreIds.length === 0) { callback([]); return () => {}; }
  const byStore = new Map<string, Map<string, VisitaRecord>>();
  const readyStores = new Set<string>();
  const unsubscribers = uniqueStoreIds.map((storeId) => onSnapshot(
    query(collection(db, VISITAS_COLLECTION), where('storeId', '==', storeId)),
    (snapshot) => {
      const currentStoreVisits = new Map<string, VisitaRecord>();
      snapshot.forEach((d) => { const visita = d.data() as VisitaRecord; if (visita.id) currentStoreVisits.set(visita.id, visita); });
      byStore.set(storeId, currentStoreVisits);
      readyStores.add(storeId);
      if (readyStores.size === uniqueStoreIds.length) {
        callback(Array.from(byStore.values()).flatMap((items) => Array.from(items.values())));
      }
    },
    (error) => console.warn('[CloudDatabase] Erro ao ouvir visitas do cliente:', error)
  ));
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}

/**
 * Remove uma Obra do Firestore
 */
export async function deleteCloudObra(obraId: string): Promise<boolean> {
  if (!obraId) return false;
  try {
    await deleteDoc(doc(db, OBRAS_COLLECTION, obraId));
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao deletar obra no Firestore:', err);
    return false;
  }
}

/**
 * Busca todas as Obras salvas no Firestore
 */
export async function fetchCloudObras(): Promise<ObraRecord[]> {
  try {
    const snap = await getDocs(collection(db, OBRAS_COLLECTION));
    const obras: ObraRecord[] = [];
    snap.forEach((d) => {
      const o = d.data() as ObraRecord;
      if (o.id) obras.push(o);
    });
    return obras;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao buscar obras do Firestore:', err);
    return [];
  }
}

/**
 * Remove uma Visita do Firestore
 */
export async function deleteCloudVisita(visitaId: string): Promise<boolean> {
  if (!visitaId) return false;
  try {
    await deleteDoc(doc(db, VISITAS_COLLECTION, visitaId));
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Aviso ao deletar visita no Firestore:', err);
    return false;
  }
}

/**
 * Busca todas as Visitas salvas no Firestore
 */
export async function fetchCloudVisitas(): Promise<VisitaRecord[]> {
  try {
    const snap = await getDocs(collection(db, VISITAS_COLLECTION));
    const visitas: VisitaRecord[] = [];
    snap.forEach((d) => {
      const v = d.data() as VisitaRecord;
      if (v.id) visitas.push(v);
    });
    return visitas;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao buscar visitas do Firestore:', err);
    return [];
  }
}

/**
 * Busca todos os perfis de clientes salvos no Firestore
 */
export async function fetchCloudUserProfiles(): Promise<UserProfile[]> {
  try {
    const remoteProfilesSnap = await getDocs(collection(db, PROFILES_COLLECTION));
    if (!remoteProfilesSnap || remoteProfilesSnap.empty) return [];
    const profiles: UserProfile[] = [];
    const deletedList = loadDeletedUserEmails().map(e => e.toLowerCase());
    remoteProfilesSnap.forEach((d) => {
      const p = d.data() as UserProfile;
      const email = (p.email || '').trim().toLowerCase();
      if (email && !deletedList.includes(email)) {
        profiles.push(p);
      }
    });
    return profiles;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao buscar perfis remotos do Firestore:', err);
    return [];
  }
}

/**
 * Salva o logotipo do aplicativo no Firestore para sincronização em tempo real entre todas as contas e dispositivos
 */
export async function saveCloudAppLogo(logoDataUrl: string): Promise<boolean> {
  try {
    const payload = {
      customLogoUrl: logoDataUrl,
      logoUpdatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, SETTINGS_COLLECTION, BRANDING_DOC_ID), payload, { merge: true });
    return true;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao salvar logotipo na nuvem:', err);
    return false;
  }
}

/**
 * Busca o logotipo oficial do sistema gravado no Firestore
 */
export async function fetchCloudAppLogo(): Promise<string | null> {
  try {
    const docSnap = await getDoc(doc(db, SETTINGS_COLLECTION, BRANDING_DOC_ID));
    if (docSnap.exists()) {
      const data = docSnap.data();
      if (data?.customLogoUrl) {
        return data.customLogoUrl;
      }
    }
    return null;
  } catch (err) {
    console.warn('[CloudDatabase] Erro ao buscar logotipo na nuvem:', err);
    return null;
  }
}

/**
 * Ouvinte em tempo real para sincronizar o logotipo entre todos os navegadores, celulares e contas conectadas
 */
export function listenCloudAppLogo(callback: (logoUrl: string | null) => void): Unsubscribe {
  return onSnapshot(doc(db, SETTINGS_COLLECTION, BRANDING_DOC_ID), (snap) => {
    if (snap.exists()) {
      const data = snap.data();
      callback(data?.customLogoUrl || null);
    } else {
      callback(null);
    }
  }, (err) => {
    console.warn('[CloudDatabase] Erro no ouvinte de logotipo da nuvem:', err);
  });
}

/** Carrega somente os documentos dos estabelecimentos explicitamente aprovados para o UID atual. */
export async function fetchAuthorizedClientData(storeIds: string[]): Promise<{
  stores: StoreProfile[];
  services: ServiceRecord[];
  obras: ObraRecord[];
  visitas: VisitaRecord[];
}> {
  const ids = Array.from(new Set(storeIds.filter((id) => typeof id === 'string' && id.length > 0)));
  if (!auth.currentUser || ids.length === 0) return { stores: [], services: [], obras: [], visitas: [] };

  // Leituras de autorização precisam vir do servidor; cache local nunca concede acesso.
  const storeResults = await Promise.all(ids.map(async (storeId) => {
    const snap = await getDocFromServer(doc(db, STORES_COLLECTION, storeId));
    return snap.exists() ? ({ ...snap.data(), id: snap.id } as StoreProfile) : null;
  }));
  const authorizedStores = storeResults.filter((store): store is StoreProfile => Boolean(store));
  const validIds = new Set(authorizedStores.map((store) => store.id));

  const loadByStore = async <T,>(collectionName: string): Promise<T[]> => {
    const groups = await Promise.all(Array.from(validIds).map(async (storeId) => {
      const result = await getDocsFromServer(query(collection(db, collectionName), where('storeId', '==', storeId)));
      return result.docs.map((item) => ({ ...item.data(), id: item.id } as T));
    }));
    return groups.flat();
  };

  const [services, obras, visitas] = await Promise.all([
    loadByStore<ServiceRecord>(SERVICES_COLLECTION),
    loadByStore<ObraRecord>(OBRAS_COLLECTION),
    loadByStore<VisitaRecord>(VISITAS_COLLECTION),
  ]);
  return { stores: authorizedStores, services, obras, visitas };
}

/** Observa o pedido, os vínculos e os estabelecimentos do cliente para revogar/atualizar a sessão em tempo real.
 * Reconciliamos os ouvintes quando a lista aprovada muda, incluindo estabelecimentos adicionados após o login.
 * Qualquer remoção, bloqueio ou erro de leitura falha de forma segura e invalida a sessão de dados do cliente.
 */
export function listenClientAccessChanges(uid: string, initialStoreIds: string[], onAccessChange: (latestStoreIds: string[], approved: boolean) => void): Unsubscribe {
  const requestRef = doc(db, 'accessRequests', uid);
  const membershipUnsubscribers = new Map<string, Unsubscribe>();
  let latestStoreIds = Array.from(new Set(initialStoreIds.filter((id) => typeof id === 'string' && id.length > 0))).sort();
  let stopped = false;
  const failClosed = () => { if (!stopped) onAccessChange([], false); };

  const reconcileMembershipListeners = (ids: string[]) => {
    const nextIds = new Set(ids);
    for (const [storeId, unsubscribe] of membershipUnsubscribers) {
      if (!nextIds.has(storeId)) { unsubscribe(); membershipUnsubscribers.delete(storeId); }
    }
    for (const storeId of nextIds) {
      if (membershipUnsubscribers.has(storeId)) continue;
      const memberRef = doc(db, STORES_COLLECTION, storeId, 'members', uid);
      const storeRef = doc(db, STORES_COLLECTION, storeId);
      let previousMemberState: string | null = null;
      let previousStoreState: string | null = null;
      const unsubscribeMember = onSnapshot(memberRef, (snapshot) => {
        if (!snapshot.exists()) { failClosed(); return; }
        const member = snapshot.data();
        const state = `${member.status || ''}|${member.uid || ''}|${member.storeId || ''}`;
        const valid = member.status === 'active' && member.uid === uid && member.storeId === storeId;
        if (!valid) { failClosed(); return; }
        if (previousMemberState !== null && previousMemberState !== state) onAccessChange(latestStoreIds, true);
        previousMemberState = state;
      }, failClosed);
      const unsubscribeStore = onSnapshot(storeRef, (snapshot) => {
        if (!snapshot.exists()) { failClosed(); return; }
        const store = snapshot.data();
        const state = store.status === undefined ? '__legacy_active__' : String(store.status);
        if (store.status !== undefined && store.status !== 'active') { failClosed(); return; }
        if (previousStoreState !== null && previousStoreState !== state) onAccessChange(latestStoreIds, true);
        previousStoreState = state;
      }, failClosed);
      membershipUnsubscribers.set(storeId, () => { unsubscribeMember(); unsubscribeStore(); });
    }
  };

  reconcileMembershipListeners(latestStoreIds);
  const unsubscribeRequest = onSnapshot(requestRef, (snapshot) => {
    if (!snapshot.exists()) { latestStoreIds = []; reconcileMembershipListeners([]); failClosed(); return; }
    const data = snapshot.data();
    const nextIds = data.status === 'approved' && Array.isArray(data.storeIds)
      ? Array.from(new Set(data.storeIds.filter((value: unknown): value is string => typeof value === 'string' && value.length > 0))).sort()
      : [];
    if (data.status !== 'approved') {
      latestStoreIds = []; reconcileMembershipListeners([]); failClosed(); return;
    }
    if (nextIds.length === 0) {
      latestStoreIds = []; reconcileMembershipListeners([]);
      onAccessChange([], true);
      return;
    }
    const changed = nextIds.join('|') !== latestStoreIds.join('|');
    latestStoreIds = nextIds;
    reconcileMembershipListeners(nextIds);
    if (changed) onAccessChange(nextIds, true);
  }, failClosed);

  return () => {
    stopped = true;
    unsubscribeRequest();
    membershipUnsubscribers.forEach((unsubscribe) => unsubscribe());
    membershipUnsubscribers.clear();
  };
}
