import {
  DEFAULT_HOME_SCREEN_CONFIG,
  DEFAULT_QUESTIONS,
  DEFAULT_SECRET_GIFT_CONFIG,
  DEFAULT_WELCOME_CELEBRATION_CONFIG,
  saveHomeScreenConfig,
  saveQuestions,
  saveSecretGiftConfig,
  saveWelcomeCelebrationConfig,
  type HomeScreenConfig,
  type QuestionItem,
  type SecretGiftConfig,
  type WelcomeCelebrationConfig,
} from './adminAuth';
import {type DiaryPage, saveAllDiaryPages} from './diaryDb';
import {
  DEFAULT_SPECIAL_DAYS_SETTINGS,
  saveSpecialDaysSettings,
  type SpecialDaysSettings,
} from './loveCalendar';
import {PHOTO_LIBRARY_CHANGED_EVENT} from './photoDb';
import {
  deleteDeviceFromFirestore,
  fetchSharedAppStateOnceFromFirestore,
  getCurrentFirebaseUser,
  getFirebaseOwnerIdToken,
  isFirebaseAdminUser,
  listActiveDevicesFromFirestore,
  pushPatchToFirestore,
  registerDeviceHeartbeatInFirestore,
  signOutCloudAdmin,
  subscribeToSharedAppState,
} from '../firebase/firestoreSync';

export const APP_STATE_SYNCED_EVENT = 'sweetheart:app-state-synced';
export const APP_FORCE_LOCK_EVENT = 'sweetheart:app-force-lock';
export const APP_REMOTE_NOTICE_EVENT = 'sweetheart:app-remote-notice';
export const AUDIO_LIBRARY_SYNC_EVENT = 'sweetheart:audio-library-sync';
export const PUSH_HISTORY_SYNC_EVENT = 'sweetheart:push-history-sync';
export const SYNC_STATUS_CHANGED_EVENT = 'sweetheart:sync-status-changed';

const LETTERS_STORAGE_KEY = 'sweetheartLetters_v1';
const LEGACY_LETTER_KEY = 'sweetheartLetter';
const DEVICE_ID_KEY = 'sweetheartDeviceId_v1';
const HANDLED_FORCE_REFRESH_KEY = 'sweetheartHandledForceRefresh_v1';
const HANDLED_FORCE_LOCK_KEY = 'sweetheartHandledForceLock_v1';
const HANDLED_GLOBAL_RESET_KEY = 'sweetheartHandledGlobalReset_v1';
const HANDLED_SESSION_VERSION_KEY = 'sweetheartHandledSessionVersion_v1';
const HANDLED_CLEAR_CACHE_KEY = 'sweetheartHandledClearCache_v1';
const HANDLED_FORCE_UPDATE_KEY = 'sweetheartHandledForceUpdate_v1';
const HANDLED_CONTENT_RESET_KEY = 'sweetheartHandledContentReset_v1';
const REMOTE_PIN_HASH_KEY = 'sweetheartRemotePinHash_v1';
const DELETED_PHOTO_IDS_KEY = 'sweetheartDeletedPhotoIds_v1';
const STATIC_DEFAULT_PIN = '7890';
const STATIC_PIN_STORAGE_KEY = 'sweetheartStaticPin_v1';

const PIN_HASH_REGEX = /^[a-f0-9]{64}$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

const ADMIN_CONTENT_LOCAL_KEYS = [
  'sweetheartHomeScreenConfig_v1',
  'sweetheartWelcomeCelebrationConfig_v1',
  'sweetheartSecretGiftConfig_v1',
  'sweetheartSecretGiftMessage_v1',
  'sweetheartQuestions_v1',
  LETTERS_STORAGE_KEY,
  LEGACY_LETTER_KEY,
  'sweetheartDiaryPages_v1',
  'sweetheartSpecialDaysSettings_v1',
  'sweetheartMonthlyWishMap_v1',
  'sweetheartNotifHistory_v1',
  'sweetheartDismissedNotifKeys_v1',
  'sweetheartActiveTrackId_v1',
  'sweetheartWelcomeActiveTrackId_v1',
];

const DEFAULT_LOVE_LETTERS: LoveLetterSyncItem[] = [
  {
    id: 'letter-1',
    title: 'A Little Love Letter',
    body: "My Sweetheart,\n\nYou make ordinary days feel special. Thank you for every smile, every little memory, and every moment we share. No matter how simple the day is, it becomes beautiful with you in it.\n\nThis little gift is just a reminder that you are loved, appreciated, and truly special. Here's to making many more lovely memories together. 💗",
    signature: 'With lots of love, always ♡',
  },
];

function buildDefaultDiaryPages(): DiaryPage[] {
  return [
    {
      id: 'page-default-1',
      pageNumber: 1,
      title: 'Our First Diary Page',
      date: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      content:
        'Dear Diary,\n\nToday is the start of our own little diary — with unlimited pages to fill with every laugh, secret, and memory together. 💗',
      updatedAt: Date.now(),
    },
  ];
}

export interface LoveLetterSyncItem {
  id: string;
  title: string;
  body: string;
  signature: string;
}

export interface GlobalVersionState {
  version: number;
  app_config_version: number;
  content_version: number;
  global_reset_version: number;
  session_version: number;
  clear_cache_version: number;
  force_update_version: number;
  content_reset_version: number;
  forceRefreshVersion: number;
  forceLockVersion: number;
}

export interface SharedAppStatePayload {
  version: number;
  updatedAt: number;
  app_config_version?: number;
  content_version?: number;
  global_reset_version?: number;
  session_version?: number;
  clear_cache_version?: number;
  force_update_version?: number;
  content_reset_version?: number;
  forceRefreshVersion?: number;
  forceLockVersion?: number;
  lockPinHash?: string;
  deletedPhotoIds?: string[];
  homeConfig?: HomeScreenConfig;
  welcomeCelebrationConfig?: WelcomeCelebrationConfig;
  secretGiftConfig?: SecretGiftConfig;
  questions?: QuestionItem[];
  specialDaysSettings?: SpecialDaysSettings;
  loveLetters?: LoveLetterSyncItem[];
  diaryPages?: DiaryPage[];
}

export type SharedAppStatePatch = Partial<
  Pick<
    SharedAppStatePayload,
    | 'app_config_version'
    | 'content_version'
    | 'global_reset_version'
    | 'session_version'
    | 'clear_cache_version'
    | 'force_update_version'
    | 'content_reset_version'
    | 'forceRefreshVersion'
    | 'forceLockVersion'
    | 'lockPinHash'
    | 'deletedPhotoIds'
    | 'homeConfig'
    | 'welcomeCelebrationConfig'
    | 'secretGiftConfig'
    | 'questions'
    | 'specialDaysSettings'
    | 'loveLetters'
    | 'diaryPages'
  >
>;

export type SyncHealth = 'live' | 'syncing' | 'offline' | 'stale' | 'error';

export interface SyncStatusSnapshot {
  status: SyncHealth;
  isOnline: boolean;
  lastSyncedAt: number | null;
  lastSource: 'firestore' | 'server' | 'none';
  serverAvailable: boolean;
  versions: GlobalVersionState;
}

export interface ActiveDeviceInfo {
  deviceId: string;
  label: string;
  platform: string;
  role: 'admin' | 'viewer';
  sessionVersion: number;
  appVersion: number;
  lastSeenAt: number;
  isOnline: boolean;
  source: 'server' | 'firestore' | 'both';
}

export interface ActiveSessionInfo {
  sessionId: string;
  deviceId: string;
  label: string;
  platform: string;
  sessionVersion: number;
  createdAt: number;
  lastActiveAt: number;
  expiresAt: number;
}

export interface DevicesAndSessionsResponse {
  ok: boolean;
  activeDevices: ActiveDeviceInfo[];
  allDevices: ActiveDeviceInfo[];
  activeSessions: ActiveSessionInfo[];
  versions: GlobalVersionState;
  lastSyncAt: number | null;
  connectedStreams: number;
  error?: string;
}

// Keep custom server session token strictly in memory (never localStorage/sessionStorage)
let currentAdminToken = '';
let lastKnownServerVersion = -1;
let lastKnownFirestoreVersion = -1;
let lastKnownFirestoreUpdatedAt = -1;
let serverSyncAvailable = true;
let lastSyncedAt: number | null = null;
let lastSyncSource: 'firestore' | 'server' | 'none' = 'none';
let currentSyncHealth: SyncHealth =
  typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'syncing';

let globalVersions: GlobalVersionState = {
  version: 0,
  app_config_version: 0,
  content_version: 0,
  global_reset_version: 0,
  session_version: 1,
  clear_cache_version: 0,
  force_update_version: 0,
  content_reset_version: 0,
  forceRefreshVersion: 0,
  forceLockVersion: 0,
};

const pendingSelfCounters: Partial<Record<keyof GlobalVersionState, number>> = {};
let remoteReloadScheduled = false;
const syncStatusListeners = new Set<(snap: SyncStatusSnapshot) => void>();

export function getSyncStatusSnapshot(): SyncStatusSnapshot {
  return {
    status: currentSyncHealth,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    lastSyncedAt,
    lastSource: lastSyncSource,
    serverAvailable: serverSyncAvailable,
    versions: {...globalVersions},
  };
}

function emitSyncStatus(): void {
  const snap = getSyncStatusSnapshot();
  for (const listener of syncStatusListeners) {
    try {
      listener(snap);
    } catch {
      // Ignore subscriber errors
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_STATUS_CHANGED_EVENT, {detail: snap}));
  }
}

export function subscribeToSyncStatus(
  cb: (snap: SyncStatusSnapshot) => void,
): () => void {
  syncStatusListeners.add(cb);
  cb(getSyncStatusSnapshot());
  return () => {
    syncStatusListeners.delete(cb);
  };
}

function updateSyncMeta(patch: {
  status?: SyncHealth;
  lastSyncedAt?: number;
  lastSource?: 'firestore' | 'server' | 'none';
  serverAvailable?: boolean;
}): void {
  if (patch.status) currentSyncHealth = patch.status;
  if (typeof patch.lastSyncedAt === 'number') lastSyncedAt = patch.lastSyncedAt;
  if (patch.lastSource) lastSyncSource = patch.lastSource;
  if (typeof patch.serverAvailable === 'boolean') {
    serverSyncAvailable = patch.serverAvailable;
  }
  emitSyncStatus();
}

function mergeVersionsFromPayload(state: Partial<SharedAppStatePayload>): void {
  const keys: Array<keyof GlobalVersionState> = [
    'version',
    'app_config_version',
    'content_version',
    'global_reset_version',
    'session_version',
    'clear_cache_version',
    'force_update_version',
    'content_reset_version',
    'forceRefreshVersion',
    'forceLockVersion',
  ];
  for (const key of keys) {
    const val = state[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      globalVersions[key] = Math.max(globalVersions[key], Math.max(0, Math.trunc(val)));
    }
  }
}

export function getDeviceIdentity(): {
  deviceId: string;
  label: string;
  platform: string;
} {
  let platform = 'Browser';
  let label = 'Web Browser';
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('android')) {
      platform = 'Android';
      label = ua.includes('mobile') ? 'Android Phone' : 'Android Tablet';
    } else if (ua.includes('iphone')) {
      platform = 'iOS';
      label = 'iPhone';
    } else if (ua.includes('ipad')) {
      platform = 'iOS';
      label = 'iPad';
    } else if (ua.includes('windows')) {
      platform = 'Windows';
      label = 'Windows PC';
    } else if (ua.includes('macintosh') || ua.includes('mac os')) {
      platform = 'macOS';
      label = 'Mac';
    } else if (ua.includes('linux')) {
      platform = 'Linux';
      label = 'Linux PC';
    }
    if (ua.includes('edg/')) label += ' · Edge';
    else if (ua.includes('chrome/') && !ua.includes('edg/')) label += ' · Chrome';
    else if (ua.includes('safari/') && !ua.includes('chrome/')) label += ' · Safari';
    else if (ua.includes('firefox/')) label += ' · Firefox';
  }

  let deviceId = '';
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(DEVICE_ID_KEY);
      if (saved && SAFE_ID_REGEX.test(saved)) {
        deviceId = saved;
      }
    } catch {
      // Ignore storage errors
    }
  }
  if (!deviceId) {
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    deviceId = `dev_${rand}`;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(DEVICE_ID_KEY, deviceId);
      } catch {
        // Ignore storage errors
      }
    }
  }
  return {deviceId, label: label.slice(0, 80), platform: platform.slice(0, 40)};
}

export function getDeletedPhotoIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DELETED_PHOTO_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter(
        (id): id is string => typeof id === 'string' && SAFE_ID_REGEX.test(id),
      ),
    );
  } catch {
    return new Set();
  }
}

function saveDeletedPhotoIds(ids: Set<string>): string[] {
  const list = Array.from(ids)
    .filter((id) => SAFE_ID_REGEX.test(id))
    .slice(-200);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DELETED_PHOTO_IDS_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage errors
    }
  }
  return list;
}

export async function markPhotoDeletedLocallyAndCloud(
  uid: string,
): Promise<void> {
  if (!SAFE_ID_REGEX.test(uid)) return;
  const ids = getDeletedPhotoIds();
  ids.add(uid);
  const list = saveDeletedPhotoIds(ids);
  if (isFirebaseAdminUser(getCurrentFirebaseUser())) {
    const nextConfigVer = globalVersions.app_config_version + 1;
    const cloudRes = await pushPatchToFirestore(
      {deletedPhotoIds: list, app_config_version: nextConfigVer},
      Math.max(0, lastKnownFirestoreVersion),
    );
    if (cloudRes.ok && typeof cloudRes.version === 'number') {
      globalVersions.app_config_version = Math.max(
        globalVersions.app_config_version,
        nextConfigVer,
      );
      lastKnownFirestoreVersion = Math.max(
        lastKnownFirestoreVersion,
        cloudRes.version,
      );
    }
  }
  if (serverSyncAvailable) {
    try {
      const headers = await getAuthorizedAdminHeaders();
      if (headers.Authorization) {
        await fetch('/api/app-state', {
          method: 'PUT',
          headers: {'Content-Type': 'application/json', ...headers},
          body: JSON.stringify({deletedPhotoIds: list}),
        });
      }
    } catch {
      // Ignore backend sync error when offline/static
    }
  }
}

function readStoredCounter(key: string): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return null;
  }
}

function writeStoredCounter(key: string, value: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, String(Math.max(0, Math.trunc(value))));
  } catch {
    // Ignore storage errors
  }
}

function dispatchRemoteNotice(message: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(APP_REMOTE_NOTICE_EVENT, {detail: {message}}),
  );
}

function deleteIndexedDbDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve();
      return;
    }
    try {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
      window.setTimeout(resolve, 600);
    } catch {
      resolve();
    }
  });
}

export async function clearOutdatedLocalCaches(options?: {
  clearContent?: boolean;
  clearDeletedPhotos?: boolean;
  clearCachesApi?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  const clearContent = Boolean(options?.clearContent);
  const clearDeletedPhotos = Boolean(options?.clearDeletedPhotos);
  const clearCachesApi = options?.clearCachesApi !== false;

  try {
    for (const key of ADMIN_CONTENT_LOCAL_KEYS) {
      window.localStorage.removeItem(key);
    }
    if (clearDeletedPhotos) {
      window.localStorage.removeItem(DELETED_PHOTO_IDS_KEY);
    }
  } catch {
    // Ignore storage errors
  }

  if (clearContent) {
    await Promise.all([
      deleteIndexedDbDatabase('SweetheartDiaryDB'),
      deleteIndexedDbDatabase('SweetheartGiftDB'),
    ]);
  }

  if (clearCachesApi) {
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((key) => window.caches.delete(key)));
      }
    } catch {
      // Continue even if Cache Storage is unavailable
    }
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
      }
    } catch {
      // Continue even if Service Worker API is unavailable
    }
  }
}

export async function hardRefreshCurrentDevice(): Promise<void> {
  if (typeof window === 'undefined') return;
  await clearOutdatedLocalCaches({clearContent: false, clearCachesApi: true});
  window.location.reload();
}

function acknowledgeAllKnownCounters(state: Partial<SharedAppStatePayload>): void {
  const pairs: Array<[keyof GlobalVersionState, string]> = [
    ['global_reset_version', HANDLED_GLOBAL_RESET_KEY],
    ['session_version', HANDLED_SESSION_VERSION_KEY],
    ['clear_cache_version', HANDLED_CLEAR_CACHE_KEY],
    ['force_update_version', HANDLED_FORCE_UPDATE_KEY],
    ['content_reset_version', HANDLED_CONTENT_RESET_KEY],
    ['forceRefreshVersion', HANDLED_FORCE_REFRESH_KEY],
    ['forceLockVersion', HANDLED_FORCE_LOCK_KEY],
  ];
  for (const [field, storageKey] of pairs) {
    const val = state[field];
    if (typeof val === 'number' && Number.isFinite(val)) {
      writeStoredCounter(storageKey, Math.max(0, Math.trunc(val)));
    }
  }
}

function handleIncomingRemoteControl(state: SharedAppStatePayload): void {
  if (typeof window === 'undefined') return;

  const checkCounter = (
    field: keyof GlobalVersionState,
    storageKey: string,
  ): {isNew: boolean; value: number} => {
    const raw = state[field];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return {isNew: false, value: globalVersions[field]};
    }
    const incoming = Math.max(0, Math.trunc(raw));
    globalVersions[field] = Math.max(globalVersions[field], incoming);
    const stored = readStoredCounter(storageKey);
    if (stored === null) {
      // First load on a brand-new device: initialize silently without reloading
      writeStoredCounter(storageKey, incoming);
      return {isNew: false, value: incoming};
    }
    if (incoming > stored && incoming !== pendingSelfCounters[field]) {
      writeStoredCounter(storageKey, incoming);
      return {isNew: true, value: incoming};
    }
    return {isNew: false, value: incoming};
  };

  const resetCheck = checkCounter('global_reset_version', HANDLED_GLOBAL_RESET_KEY);
  const sessionCheck = checkCounter('session_version', HANDLED_SESSION_VERSION_KEY);
  const contentResetCheck = checkCounter('content_reset_version', HANDLED_CONTENT_RESET_KEY);
  const lockCheck = checkCounter('forceLockVersion', HANDLED_FORCE_LOCK_KEY);
  const cacheCheck = checkCounter('clear_cache_version', HANDLED_CLEAR_CACHE_KEY);
  const updateCheck = checkCounter('force_update_version', HANDLED_FORCE_UPDATE_KEY);
  const refreshCheck = checkCounter('forceRefreshVersion', HANDLED_FORCE_REFRESH_KEY);

  if (resetCheck.isNew) {
    acknowledgeAllKnownCounters(state);
    if (!remoteReloadScheduled) {
      remoteReloadScheduled = true;
      dispatchRemoteNotice('Admin reset all devices — clearing cache & locking...');
      clearAdminToken();
      void signOutCloudAdmin();
      window.dispatchEvent(new Event(APP_FORCE_LOCK_EVENT));
      void clearOutdatedLocalCaches({
        clearContent: true,
        clearDeletedPhotos: contentResetCheck.isNew,
        clearCachesApi: true,
      }).finally(() => {
        window.setTimeout(() => window.location.reload(), 350);
      });
    }
    return;
  }

  if (sessionCheck.isNew || lockCheck.isNew) {
    acknowledgeAllKnownCounters(state);
    if (!remoteReloadScheduled) {
      remoteReloadScheduled = true;
      dispatchRemoteNotice('All sessions were logged out by admin — please sign in again.');
      clearAdminToken();
      void signOutCloudAdmin();
      window.dispatchEvent(new Event(APP_FORCE_LOCK_EVENT));
      void clearOutdatedLocalCaches({
        clearContent: contentResetCheck.isNew,
        clearCachesApi: true,
      }).finally(() => {
        window.setTimeout(() => window.location.reload(), 450);
      });
    }
    return;
  }

  if (contentResetCheck.isNew) {
    if (!remoteReloadScheduled) {
      remoteReloadScheduled = true;
      dispatchRemoteNotice('Old admin content removed — syncing fresh version...');
      void clearOutdatedLocalCaches({
        clearContent: true,
        clearCachesApi: true,
      }).finally(() => {
        window.setTimeout(() => window.location.reload(), 400);
      });
    }
    return;
  }

  if (cacheCheck.isNew || updateCheck.isNew || refreshCheck.isNew) {
    if (!remoteReloadScheduled) {
      remoteReloadScheduled = true;
      dispatchRemoteNotice(
        cacheCheck.isNew
          ? 'Global cache cleared by admin — reloading...'
          : 'New update applied — refreshing device...',
      );
      void clearOutdatedLocalCaches({
        clearContent: false,
        clearCachesApi: true,
      }).finally(() => {
        window.setTimeout(() => window.location.reload(), 400);
      });
    }
  }
}

export function getAdminToken(): string {
  return currentAdminToken;
}

export function setAdminToken(token: string): void {
  currentAdminToken = token;
}

export function clearAdminToken(): void {
  currentAdminToken = '';
}

export function getAdminAuthHeaders(): Record<string, string> {
  return currentAdminToken
    ? {Authorization: `Bearer ${currentAdminToken}`}
    : {};
}

export async function getAuthorizedAdminHeaders(): Promise<Record<string, string>> {
  if (currentAdminToken) {
    return {Authorization: `Bearer ${currentAdminToken}`};
  }
  const idToken = await getFirebaseOwnerIdToken();
  return idToken ? {Authorization: `Bearer ${idToken}`} : {};
}

export async function applyRemoteSharedState(
  state: SharedAppStatePayload,
  source: 'server' | 'firestore' = 'server',
  options?: {forceApply?: boolean},
): Promise<void> {
  if (!state || typeof state !== 'object') return;
  const forceApply = Boolean(options?.forceApply);

  if (source === 'firestore') {
    const incomingVer = typeof state.version === 'number' ? state.version : 0;
    const incomingTs = typeof state.updatedAt === 'number' ? state.updatedAt : 0;
    if (
      !forceApply &&
      (incomingVer < lastKnownFirestoreVersion ||
        (incomingVer === lastKnownFirestoreVersion &&
          incomingTs <= lastKnownFirestoreUpdatedAt))
    ) {
      return;
    }
    lastKnownFirestoreVersion = incomingVer;
    lastKnownFirestoreUpdatedAt = incomingTs;
  } else if (typeof state.version === 'number') {
    if (!forceApply && state.version < lastKnownServerVersion) return;
    lastKnownServerVersion = state.version;
  }

  mergeVersionsFromPayload(state);
  updateSyncMeta({
    status:
      typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'live',
    lastSyncedAt: Date.now(),
    lastSource: source,
  });

  let diaryChanged = false;
  let lettersChanged = false;
  let photosChanged = false;

  if (state.homeConfig) {
    saveHomeScreenConfig(state.homeConfig);
  }
  if (Array.isArray(state.deletedPhotoIds)) {
    // Authoritative replace on content reset, union otherwise so deletions never resurrect
    const existingIds =
      typeof state.content_reset_version === 'number' &&
      state.content_reset_version > (readStoredCounter(HANDLED_CONTENT_RESET_KEY) ?? 0)
        ? new Set<string>()
        : getDeletedPhotoIds();
    const prevList = Array.from(getDeletedPhotoIds()).sort().join(',');
    for (const id of state.deletedPhotoIds) {
      if (typeof id === 'string' && SAFE_ID_REGEX.test(id)) {
        existingIds.add(id);
      }
    }
    const nextList = Array.from(existingIds).sort().join(',');
    if (nextList !== prevList) {
      saveDeletedPhotoIds(existingIds);
      photosChanged = true;
    }
  }
  if (
    typeof state.lockPinHash === 'string' &&
    PIN_HASH_REGEX.test(state.lockPinHash)
  ) {
    try {
      localStorage.setItem(REMOTE_PIN_HASH_KEY, state.lockPinHash);
    } catch {
      // Ignore storage errors
    }
  }
  if (state.welcomeCelebrationConfig) {
    saveWelcomeCelebrationConfig(state.welcomeCelebrationConfig);
  }
  if (state.secretGiftConfig) {
    saveSecretGiftConfig(state.secretGiftConfig);
  }
  if (Array.isArray(state.questions) && state.questions.length > 0) {
    saveQuestions(state.questions);
  }
  if (state.specialDaysSettings) {
    saveSpecialDaysSettings(state.specialDaysSettings);
  }
  if (Array.isArray(state.loveLetters) && state.loveLetters.length > 0) {
    try {
      localStorage.setItem(
        LETTERS_STORAGE_KEY,
        JSON.stringify(state.loveLetters),
      );
      if (state.loveLetters[0]?.body) {
        localStorage.setItem(LEGACY_LETTER_KEY, state.loveLetters[0].body);
      }
      lettersChanged = true;
    } catch {
      // Ignore storage quota errors
    }
  }
  if (Array.isArray(state.diaryPages) && state.diaryPages.length > 0) {
    await saveAllDiaryPages(state.diaryPages);
    diaryChanged = true;
  }

  if (typeof window !== 'undefined') {
    if (photosChanged) {
      window.dispatchEvent(new Event(PHOTO_LIBRARY_CHANGED_EVENT));
    }
    window.dispatchEvent(
      new CustomEvent(APP_STATE_SYNCED_EVENT, {
        detail: {
          state,
          diaryChanged,
          lettersChanged,
        },
      }),
    );
  }

  handleIncomingRemoteControl(state);
}

export async function fetchAndApplySharedState(options?: {
  forceApply?: boolean;
}): Promise<SharedAppStatePayload | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateSyncMeta({status: 'offline'});
    return null;
  }
  try {
    const res = await fetch('/api/app-state', {cache: 'no-store'});
    if (!res.ok || !isJsonContentType(res)) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      state?: SharedAppStatePayload;
    };
    if (!data?.ok || !data.state) return null;
    updateSyncMeta({serverAvailable: true});
    await applyRemoteSharedState(data.state, 'server', options);
    return data.state;
  } catch {
    return null;
  }
}

export async function checkServerVersions(): Promise<GlobalVersionState | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateSyncMeta({status: 'offline'});
    return null;
  }
  try {
    const res = await fetch('/api/sync/versions', {cache: 'no-store'});
    if (!res.ok || !isJsonContentType(res)) return null;
    const data = (await res.json()) as Partial<GlobalVersionState> & {
      ok?: boolean;
    };
    if (!data?.ok) return null;
    updateSyncMeta({serverAvailable: true});

    const isOutdated =
      (typeof data.version === 'number' && data.version > globalVersions.version) ||
      (typeof data.app_config_version === 'number' &&
        data.app_config_version > globalVersions.app_config_version) ||
      (typeof data.content_version === 'number' &&
        data.content_version > globalVersions.content_version) ||
      (typeof data.global_reset_version === 'number' &&
        data.global_reset_version > globalVersions.global_reset_version) ||
      (typeof data.session_version === 'number' &&
        data.session_version > globalVersions.session_version) ||
      (typeof data.clear_cache_version === 'number' &&
        data.clear_cache_version > globalVersions.clear_cache_version) ||
      (typeof data.force_update_version === 'number' &&
        data.force_update_version > globalVersions.force_update_version) ||
      (typeof data.content_reset_version === 'number' &&
        data.content_reset_version > globalVersions.content_reset_version);

    if (isOutdated) {
      updateSyncMeta({status: 'syncing'});
      await fetchAndApplySharedState({forceApply: true});
    } else {
      updateSyncMeta({status: 'live', lastSyncedAt: Date.now()});
    }
    return {...globalVersions};
  } catch {
    return null;
  }
}

export async function sendDeviceHeartbeat(isOnlineOverride?: boolean): Promise<void> {
  const isOnline =
    typeof isOnlineOverride === 'boolean'
      ? isOnlineOverride
      : typeof navigator !== 'undefined'
        ? navigator.onLine
        : true;
  if (!isOnline) return;
  const meta = getDeviceIdentity();
  const sessionVersion = globalVersions.session_version || 1;
  const appVersion = globalVersions.version || 0;

  // Send non-PII heartbeat to Firestore (works on all hosts including GitHub Pages)
  void registerDeviceHeartbeatInFirestore({
    ...meta,
    sessionVersion,
    appVersion,
    isOnline,
  });

  // Also send to Express backend if available
  if (serverSyncAvailable) {
    try {
      const headers = await getAuthorizedAdminHeaders();
      const res = await fetch('/api/devices/heartbeat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...headers},
        body: JSON.stringify({
          ...meta,
          sessionVersion,
          appVersion,
          isOnline,
        }),
      });
      if (res.ok && isJsonContentType(res)) {
        const data = (await res.json()) as {
          ok?: boolean;
          versions?: Partial<SharedAppStatePayload>;
        };
        if (data?.ok && data.versions) {
          handleIncomingRemoteControl({
            version: data.versions.version ?? globalVersions.version,
            updatedAt: Date.now(),
            ...data.versions,
          });
        }
      }
    } catch {
      // Ignore heartbeat error on static hosts
    }
  }
}

export async function syncNowFromAuthority(): Promise<{
  ok: boolean;
  source: string;
  versions: GlobalVersionState;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateSyncMeta({status: 'offline'});
    return {
      ok: false,
      source: 'offline',
      versions: {...globalVersions},
      error: 'Device is offline. Connect to the internet to synchronize.',
    };
  }
  updateSyncMeta({status: 'syncing'});
  const [cloudState, serverState] = await Promise.all([
    fetchSharedAppStateOnceFromFirestore(),
    fetchAndApplySharedState({forceApply: true}),
  ]);
  if (cloudState) {
    await applyRemoteSharedState(cloudState, 'firestore', {forceApply: true});
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PHOTO_LIBRARY_CHANGED_EVENT));
    window.dispatchEvent(new Event(AUDIO_LIBRARY_SYNC_EVENT));
    window.dispatchEvent(new Event(PUSH_HISTORY_SYNC_EVENT));
  }
  void sendDeviceHeartbeat(true);
  if (cloudState || serverState) {
    updateSyncMeta({
      status: 'live',
      lastSyncedAt: Date.now(),
      lastSource: cloudState ? 'firestore' : 'server',
    });
    return {
      ok: true,
      source: cloudState && serverState ? 'cloud + server' : cloudState ? 'cloud' : 'server',
      versions: {...globalVersions},
    };
  }
  updateSyncMeta({status: 'error'});
  return {
    ok: false,
    source: 'none',
    versions: {...globalVersions},
    error: 'Could not reach the sync server or cloud database.',
  };
}

export async function pushSharedStatePatch(
  patch: SharedAppStatePatch,
): Promise<{ok: boolean; synced: boolean; cloudSynced?: boolean; error?: string}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateSyncMeta({status: 'offline'});
    return {
      ok: false,
      synced: false,
      error:
        'You are offline. Reconnect before saving so newer server data is not overwritten.',
    };
  }

  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  const hasServerAdmin = Boolean(currentAdminToken);

  if (!hasCloudAdmin && !hasServerAdmin) {
    return {ok: false, synced: false, error: 'Admin session not active.'};
  }

  const configChanged = Boolean(
    patch.homeConfig ||
      patch.welcomeCelebrationConfig ||
      patch.specialDaysSettings ||
      Array.isArray(patch.deletedPhotoIds) ||
      typeof patch.lockPinHash === 'string',
  );
  const contentChanged = Boolean(
    patch.secretGiftConfig ||
      Array.isArray(patch.questions) ||
      Array.isArray(patch.loveLetters) ||
      Array.isArray(patch.diaryPages),
  );
  const versionedPatch: SharedAppStatePatch = {
    ...patch,
    ...(configChanged
      ? {app_config_version: globalVersions.app_config_version + 1}
      : {}),
    ...(contentChanged
      ? {content_version: globalVersions.content_version + 1}
      : {}),
  };

  let cloudOk = false;
  let cloudError: string | undefined;
  if (hasCloudAdmin) {
    const cloudRes = await pushPatchToFirestore(
      versionedPatch,
      Math.max(0, lastKnownFirestoreVersion),
    );
    if (cloudRes.ok) {
      cloudOk = true;
      if (configChanged) {
        globalVersions.app_config_version = Math.max(
          globalVersions.app_config_version,
          versionedPatch.app_config_version ?? 0,
        );
      }
      if (contentChanged) {
        globalVersions.content_version = Math.max(
          globalVersions.content_version,
          versionedPatch.content_version ?? 0,
        );
      }
      if (typeof cloudRes.version === 'number') {
        lastKnownFirestoreVersion = Math.max(
          lastKnownFirestoreVersion,
          cloudRes.version,
        );
        globalVersions.version = Math.max(globalVersions.version, cloudRes.version);
      }
      updateSyncMeta({status: 'live', lastSyncedAt: Date.now(), lastSource: 'firestore'});
    } else {
      cloudError = cloudRes.error;
    }
  }

  let serverOk = false;
  let serverError: string | undefined;
  const authHeaders = await getAuthorizedAdminHeaders();
  if (authHeaders.Authorization && serverSyncAvailable) {
    try {
      const res = await fetch('/api/app-state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify(versionedPatch),
      });
      if (isJsonContentType(res)) {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          state?: SharedAppStatePayload;
          error?: string;
        };
        if (res.ok && data?.ok) {
          serverOk = true;
          if (data.state && typeof data.state.version === 'number') {
            lastKnownServerVersion = Math.max(
              lastKnownServerVersion,
              data.state.version,
            );
            mergeVersionsFromPayload(data.state);
          }
          updateSyncMeta({status: 'live', lastSyncedAt: Date.now(), lastSource: 'server'});
        } else {
          serverError = data?.error || 'Could not sync update to server.';
        }
      }
    } catch {
      serverError = 'Server unavailable right now.';
    }
  }

  if (cloudOk || serverOk) {
    return {ok: true, synced: true, cloudSynced: cloudOk};
  }
  return {
    ok: false,
    synced: false,
    cloudSynced: false,
    error: cloudError || serverError || 'Could not sync update.',
  };
}

function buildCleanDefaultContentPatch(resetDeletedPhotos: boolean): SharedAppStatePatch {
  return {
    homeConfig: {...DEFAULT_HOME_SCREEN_CONFIG},
    welcomeCelebrationConfig: {...DEFAULT_WELCOME_CELEBRATION_CONFIG},
    secretGiftConfig: {
      ...DEFAULT_SECRET_GIFT_CONFIG,
      gifts: DEFAULT_SECRET_GIFT_CONFIG.gifts.map((g) => ({...g})),
    },
    questions: DEFAULT_QUESTIONS.map((q) => ({...q})),
    specialDaysSettings: {
      ...DEFAULT_SPECIAL_DAYS_SETTINGS,
      anniversaryWishes: [...DEFAULT_SPECIAL_DAYS_SETTINGS.anniversaryWishes],
    },
    loveLetters: DEFAULT_LOVE_LETTERS.map((l) => ({...l})),
    diaryPages: buildDefaultDiaryPages(),
    ...(resetDeletedPhotos ? {deletedPhotoIds: []} : {}),
  };
}

async function callProtectedAdminEndpoint(
  endpoint: string,
  body?: Record<string, unknown>,
): Promise<{ok: boolean; data?: Record<string, unknown>; error?: string}> {
  if (!serverSyncAvailable) return {ok: false, error: 'Backend unavailable on static host.'};
  const headers = await getAuthorizedAdminHeaders();
  if (!headers.Authorization) {
    return {ok: false, error: 'Admin sign-in required.'};
  }
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', ...headers},
      body: JSON.stringify(body || {}),
    });
    if (!isJsonContentType(res)) {
      return {ok: false, error: 'Server endpoint unavailable.'};
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: typeof data.error === 'string' ? data.error : 'Request failed.',
      };
    }
    if (data.versions && typeof data.versions === 'object') {
      mergeVersionsFromPayload(data.versions as Partial<SharedAppStatePayload>);
      emitSyncStatus();
    }
    return {ok: true, data};
  } catch {
    return {ok: false, error: 'Could not reach server.'};
  }
}

export async function triggerGlobalUpdateAllDevices(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {ok: false, error: 'Cannot push global update while offline.'};
  }
  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  const nextForceUpdate =
    Math.max(
      globalVersions.force_update_version,
      readStoredCounter(HANDLED_FORCE_UPDATE_KEY) ?? 0,
    ) + 1;
  const nextRefresh =
    Math.max(
      globalVersions.forceRefreshVersion,
      readStoredCounter(HANDLED_FORCE_REFRESH_KEY) ?? 0,
    ) + 1;
  const nextConfig = globalVersions.app_config_version + 1;

  pendingSelfCounters.force_update_version = nextForceUpdate;
  pendingSelfCounters.forceRefreshVersion = nextRefresh;
  const prevUpdate = readStoredCounter(HANDLED_FORCE_UPDATE_KEY) ?? 0;
  const prevRefresh = readStoredCounter(HANDLED_FORCE_REFRESH_KEY) ?? 0;
  writeStoredCounter(HANDLED_FORCE_UPDATE_KEY, nextForceUpdate);
  writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, nextRefresh);

  const serverRes = await callProtectedAdminEndpoint('/api/admin/update-all-devices');
  let cloudOk = false;
  let cloudError: string | undefined;
  if (hasCloudAdmin) {
    const res = await pushPatchToFirestore(
      {
        app_config_version: nextConfig,
        force_update_version: nextForceUpdate,
        forceRefreshVersion: nextRefresh,
      },
      Math.max(0, lastKnownFirestoreVersion),
    );
    cloudOk = res.ok;
    cloudError = res.error;
    if (res.ok && typeof res.version === 'number') {
      lastKnownFirestoreVersion = Math.max(lastKnownFirestoreVersion, res.version);
    }
  }

  if (!serverRes.ok && !cloudOk) {
    pendingSelfCounters.force_update_version = undefined;
    pendingSelfCounters.forceRefreshVersion = undefined;
    writeStoredCounter(HANDLED_FORCE_UPDATE_KEY, prevUpdate);
    writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, prevRefresh);
    return {
      ok: false,
      error: cloudError || serverRes.error || 'Could not trigger global update.',
    };
  }
  globalVersions.force_update_version = Math.max(globalVersions.force_update_version, nextForceUpdate);
  globalVersions.forceRefreshVersion = Math.max(globalVersions.forceRefreshVersion, nextRefresh);
  globalVersions.app_config_version = Math.max(globalVersions.app_config_version, nextConfig);
  emitSyncStatus();
  return {ok: true};
}

export async function triggerGlobalCacheClear(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {ok: false, error: 'Cannot clear global cache while offline.'};
  }
  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  const nextCacheVer =
    Math.max(
      globalVersions.clear_cache_version,
      readStoredCounter(HANDLED_CLEAR_CACHE_KEY) ?? 0,
    ) + 1;
  const prevCache = readStoredCounter(HANDLED_CLEAR_CACHE_KEY) ?? 0;
  pendingSelfCounters.clear_cache_version = nextCacheVer;
  writeStoredCounter(HANDLED_CLEAR_CACHE_KEY, nextCacheVer);

  const serverRes = await callProtectedAdminEndpoint('/api/admin/clear-global-cache');
  let cloudOk = false;
  let cloudError: string | undefined;
  if (hasCloudAdmin) {
    const res = await pushPatchToFirestore(
      {clear_cache_version: nextCacheVer},
      Math.max(0, lastKnownFirestoreVersion),
    );
    cloudOk = res.ok;
    cloudError = res.error;
    if (res.ok && typeof res.version === 'number') {
      lastKnownFirestoreVersion = Math.max(lastKnownFirestoreVersion, res.version);
    }
  }

  if (!serverRes.ok && !cloudOk) {
    pendingSelfCounters.clear_cache_version = undefined;
    writeStoredCounter(HANDLED_CLEAR_CACHE_KEY, prevCache);
    return {
      ok: false,
      error: cloudError || serverRes.error || 'Could not clear global cache.',
    };
  }
  globalVersions.clear_cache_version = Math.max(
    globalVersions.clear_cache_version,
    nextCacheVer,
  );
  await clearOutdatedLocalCaches({clearContent: false, clearCachesApi: true});
  emitSyncStatus();
  return {ok: true};
}

export async function triggerRemoveOldContentGlobally(options?: {
  resetDeletedPhotos?: boolean;
}): Promise<{ok: boolean; error?: string}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {ok: false, error: 'Cannot remove global content while offline.'};
  }
  const resetDeletedPhotos = Boolean(options?.resetDeletedPhotos);
  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  const nextContentReset =
    Math.max(
      globalVersions.content_reset_version,
      readStoredCounter(HANDLED_CONTENT_RESET_KEY) ?? 0,
    ) + 1;
  const nextContentVer = globalVersions.content_version + 1;
  const nextConfigVer = globalVersions.app_config_version + 1;
  const nextCacheVer = globalVersions.clear_cache_version + 1;
  const nextForceUpdate = globalVersions.force_update_version + 1;
  const nextRefresh = globalVersions.forceRefreshVersion + 1;

  pendingSelfCounters.content_reset_version = nextContentReset;
  pendingSelfCounters.clear_cache_version = nextCacheVer;
  pendingSelfCounters.force_update_version = nextForceUpdate;
  pendingSelfCounters.forceRefreshVersion = nextRefresh;

  const defaultsPatch = buildCleanDefaultContentPatch(resetDeletedPhotos);
  const serverRes = await callProtectedAdminEndpoint(
    '/api/admin/remove-old-content',
    {resetDeletedPhotos},
  );
  let cloudOk = false;
  let cloudError: string | undefined;
  if (hasCloudAdmin) {
    const res = await pushPatchToFirestore(
      {
        ...defaultsPatch,
        app_config_version: nextConfigVer,
        content_version: nextContentVer,
        content_reset_version: nextContentReset,
        clear_cache_version: nextCacheVer,
        force_update_version: nextForceUpdate,
        forceRefreshVersion: nextRefresh,
      },
      Math.max(0, lastKnownFirestoreVersion),
    );
    cloudOk = res.ok;
    cloudError = res.error;
    if (res.ok && typeof res.version === 'number') {
      lastKnownFirestoreVersion = Math.max(lastKnownFirestoreVersion, res.version);
    }
  }

  if (!serverRes.ok && !cloudOk) {
    pendingSelfCounters.content_reset_version = undefined;
    pendingSelfCounters.clear_cache_version = undefined;
    pendingSelfCounters.force_update_version = undefined;
    pendingSelfCounters.forceRefreshVersion = undefined;
    return {
      ok: false,
      error: cloudError || serverRes.error || 'Could not remove old content globally.',
    };
  }

  writeStoredCounter(HANDLED_CONTENT_RESET_KEY, nextContentReset);
  writeStoredCounter(HANDLED_CLEAR_CACHE_KEY, nextCacheVer);
  writeStoredCounter(HANDLED_FORCE_UPDATE_KEY, nextForceUpdate);
  writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, nextRefresh);

  globalVersions.content_reset_version = Math.max(globalVersions.content_reset_version, nextContentReset);
  globalVersions.content_version = Math.max(globalVersions.content_version, nextContentVer);
  globalVersions.app_config_version = Math.max(globalVersions.app_config_version, nextConfigVer);
  globalVersions.clear_cache_version = Math.max(globalVersions.clear_cache_version, nextCacheVer);
  globalVersions.force_update_version = Math.max(globalVersions.force_update_version, nextForceUpdate);
  globalVersions.forceRefreshVersion = Math.max(globalVersions.forceRefreshVersion, nextRefresh);

  await clearOutdatedLocalCaches({
    clearContent: true,
    clearDeletedPhotos: resetDeletedPhotos,
    clearCachesApi: true,
  });
  await applyRemoteSharedState(
    {
      version: Math.max(globalVersions.version, 1) + 1,
      updatedAt: Date.now(),
      ...defaultsPatch,
    },
    'server',
    {forceApply: true},
  );
  emitSyncStatus();
  return {ok: true};
}

export async function triggerForceLogoutAllUsers(): Promise<{
  ok: boolean;
  revokedSessions?: number;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {ok: false, error: 'Cannot force logout while offline.'};
  }
  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  const nextSessionVer =
    Math.max(
      globalVersions.session_version,
      readStoredCounter(HANDLED_SESSION_VERSION_KEY) ?? 0,
    ) + 1;
  const nextLockVer =
    Math.max(
      globalVersions.forceLockVersion,
      readStoredCounter(HANDLED_FORCE_LOCK_KEY) ?? 0,
    ) + 1;
  const prevSession = readStoredCounter(HANDLED_SESSION_VERSION_KEY) ?? 0;
  const prevLock = readStoredCounter(HANDLED_FORCE_LOCK_KEY) ?? 0;
  pendingSelfCounters.session_version = nextSessionVer;
  pendingSelfCounters.forceLockVersion = nextLockVer;
  writeStoredCounter(HANDLED_SESSION_VERSION_KEY, nextSessionVer);
  writeStoredCounter(HANDLED_FORCE_LOCK_KEY, nextLockVer);

  const serverRes = await callProtectedAdminEndpoint('/api/admin/force-logout-all');
  let cloudOk = false;
  let cloudError: string | undefined;
  if (hasCloudAdmin) {
    const res = await pushPatchToFirestore(
      {
        session_version: nextSessionVer,
        forceLockVersion: nextLockVer,
      },
      Math.max(0, lastKnownFirestoreVersion),
    );
    cloudOk = res.ok;
    cloudError = res.error;
    if (res.ok && typeof res.version === 'number') {
      lastKnownFirestoreVersion = Math.max(lastKnownFirestoreVersion, res.version);
    }
  }

  if (!serverRes.ok && !cloudOk) {
    pendingSelfCounters.session_version = undefined;
    pendingSelfCounters.forceLockVersion = undefined;
    writeStoredCounter(HANDLED_SESSION_VERSION_KEY, prevSession);
    writeStoredCounter(HANDLED_FORCE_LOCK_KEY, prevLock);
    return {
      ok: false,
      error: cloudError || serverRes.error || 'Could not log out all devices.',
    };
  }
  globalVersions.session_version = Math.max(globalVersions.session_version, nextSessionVer);
  globalVersions.forceLockVersion = Math.max(globalVersions.forceLockVersion, nextLockVer);
  emitSyncStatus();
  return {
    ok: true,
    revokedSessions:
      typeof serverRes.data?.revokedSessions === 'number'
        ? serverRes.data.revokedSessions
        : undefined,
  };
}

export async function triggerResetAllDevices(options?: {
  resetContent?: boolean;
}): Promise<{ok: boolean; revokedSessions?: number; error?: string}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {ok: false, error: 'Cannot run RESET ALL DEVICES while offline.'};
  }
  const resetContent = Boolean(options?.resetContent);
  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  const nextResetVer =
    Math.max(
      globalVersions.global_reset_version,
      readStoredCounter(HANDLED_GLOBAL_RESET_KEY) ?? 0,
    ) + 1;
  const nextSessionVer =
    Math.max(
      globalVersions.session_version,
      readStoredCounter(HANDLED_SESSION_VERSION_KEY) ?? 0,
    ) + 1;
  const nextCacheVer =
    Math.max(
      globalVersions.clear_cache_version,
      readStoredCounter(HANDLED_CLEAR_CACHE_KEY) ?? 0,
    ) + 1;
  const nextForceUpdate =
    Math.max(
      globalVersions.force_update_version,
      readStoredCounter(HANDLED_FORCE_UPDATE_KEY) ?? 0,
    ) + 1;
  const nextRefresh =
    Math.max(
      globalVersions.forceRefreshVersion,
      readStoredCounter(HANDLED_FORCE_REFRESH_KEY) ?? 0,
    ) + 1;
  const nextLock =
    Math.max(
      globalVersions.forceLockVersion,
      readStoredCounter(HANDLED_FORCE_LOCK_KEY) ?? 0,
    ) + 1;
  const nextConfigVer = globalVersions.app_config_version + 1;
  const nextContentVer = resetContent
    ? globalVersions.content_version + 1
    : globalVersions.content_version;
  const nextContentResetVer = resetContent
    ? globalVersions.content_reset_version + 1
    : globalVersions.content_reset_version;

  // Call Firestore FIRST while the admin is still authenticated!
  let cloudOk = false;
  let cloudError: string | undefined;
  if (hasCloudAdmin) {
    const cloudPatch: SharedAppStatePatch = {
      ...(resetContent ? buildCleanDefaultContentPatch(true) : {}),
      app_config_version: nextConfigVer,
      content_version: nextContentVer,
      global_reset_version: nextResetVer,
      session_version: nextSessionVer,
      clear_cache_version: nextCacheVer,
      force_update_version: nextForceUpdate,
      content_reset_version: nextContentResetVer,
      forceRefreshVersion: nextRefresh,
      forceLockVersion: nextLock,
    };
    const res = await pushPatchToFirestore(
      cloudPatch,
      Math.max(0, lastKnownFirestoreVersion),
    );
    cloudOk = res.ok;
    cloudError = res.error;
    if (res.ok && typeof res.version === 'number') {
      lastKnownFirestoreVersion = Math.max(lastKnownFirestoreVersion, res.version);
    }
  }

  // Call backend Express API next (revokes all server session tokens!)
  const serverRes = await callProtectedAdminEndpoint(
    '/api/admin/reset-all-devices',
    {resetContent},
  );

  if (!serverRes.ok && !cloudOk) {
    return {
      ok: false,
      error: cloudError || serverRes.error || 'Could not reset all devices.',
    };
  }

  // Acknowledge versions on this device, clear local caches, sign out & force lock screen reload
  writeStoredCounter(HANDLED_GLOBAL_RESET_KEY, nextResetVer);
  writeStoredCounter(HANDLED_SESSION_VERSION_KEY, nextSessionVer);
  writeStoredCounter(HANDLED_CLEAR_CACHE_KEY, nextCacheVer);
  writeStoredCounter(HANDLED_FORCE_UPDATE_KEY, nextForceUpdate);
  writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, nextRefresh);
  writeStoredCounter(HANDLED_FORCE_LOCK_KEY, nextLock);
  if (resetContent) {
    writeStoredCounter(HANDLED_CONTENT_RESET_KEY, nextContentResetVer);
  }

  clearAdminToken();
  await signOutCloudAdmin();
  await clearOutdatedLocalCaches({
    clearContent: true,
    clearDeletedPhotos: resetContent,
    clearCachesApi: true,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(APP_FORCE_LOCK_EVENT));
    window.setTimeout(() => {
      window.location.reload();
    }, 350);
  }

  return {
    ok: true,
    revokedSessions:
      typeof serverRes.data?.revokedSessions === 'number'
        ? serverRes.data.revokedSessions
        : undefined,
  };
}

// Backwards-compatible aliases
export const triggerForceRefreshAllDevices = triggerGlobalUpdateAllDevices;
export const triggerForceLockAllDevices = triggerForceLogoutAllUsers;

export async function getActiveDevicesAndSessions(): Promise<DevicesAndSessionsResponse> {
  const mergedMap = new Map<string, ActiveDeviceInfo>();
  let activeSessions: ActiveSessionInfo[] = [];
  let connectedStreams = 0;
  let serverLastSyncAt: number | null = lastSyncedAt;
  let anySuccess = false;
  let errorMsg: string | undefined;

  // Fetch from Firestore devices collection (admin-only rules)
  if (isFirebaseAdminUser(getCurrentFirebaseUser())) {
    const cloudDevices = await listActiveDevicesFromFirestore();
    if (cloudDevices.length > 0) anySuccess = true;
    for (const d of cloudDevices) {
      mergedMap.set(d.deviceId, {
        ...d,
        source: 'firestore',
      });
    }
  }

  // Fetch from Express backend /api/admin/devices (admin-only)
  if (serverSyncAvailable) {
    try {
      const headers = await getAuthorizedAdminHeaders();
      if (headers.Authorization) {
        const res = await fetch('/api/admin/devices', {
          headers,
          cache: 'no-store',
        });
        if (isJsonContentType(res)) {
          const data = (await res.json()) as {
            ok?: boolean;
            allDevices?: Array<Omit<ActiveDeviceInfo, 'source'>>;
            activeSessions?: ActiveSessionInfo[];
            versions?: Partial<GlobalVersionState>;
            lastSyncAt?: number;
            connectedStreams?: number;
            error?: string;
          };
          if (res.ok && data?.ok) {
            anySuccess = true;
            if (Array.isArray(data.allDevices)) {
              for (const d of data.allDevices) {
                const existing = mergedMap.get(d.deviceId);
                if (existing) {
                  mergedMap.set(d.deviceId, {
                    ...d,
                    lastSeenAt: Math.max(existing.lastSeenAt, d.lastSeenAt),
                    role:
                      existing.role === 'admin' || d.role === 'admin'
                        ? 'admin'
                        : 'viewer',
                    source: 'both',
                  });
                } else {
                  mergedMap.set(d.deviceId, {...d, source: 'server'});
                }
              }
            }
            if (Array.isArray(data.activeSessions)) {
              activeSessions = data.activeSessions;
            }
            if (typeof data.connectedStreams === 'number') {
              connectedStreams = data.connectedStreams;
            }
            if (typeof data.lastSyncAt === 'number') {
              serverLastSyncAt = Math.max(serverLastSyncAt ?? 0, data.lastSyncAt);
            }
            if (data.versions) {
              mergeVersionsFromPayload(data.versions);
            }
          } else {
            errorMsg = data?.error;
          }
        }
      }
    } catch {
      // Static host or offline
    }
  }

  const now = Date.now();
  const activeWindowMs = 5 * 60 * 1000;
  const allDevices = Array.from(mergedMap.values()).sort(
    (a, b) => b.lastSeenAt - a.lastSeenAt,
  );
  const activeDevices = allDevices.filter(
    (d) => d.isOnline && now - d.lastSeenAt <= activeWindowMs,
  );

  return {
    ok: anySuccess || isFirebaseAdminUser(getCurrentFirebaseUser()) || Boolean(currentAdminToken),
    activeDevices,
    allDevices,
    activeSessions,
    versions: {...globalVersions},
    lastSyncAt: serverLastSyncAt,
    connectedStreams,
    error: anySuccess ? undefined : errorMsg,
  };
}

export async function removeDeviceRecord(deviceId: string): Promise<boolean> {
  if (!SAFE_ID_REGEX.test(deviceId)) return false;
  let ok = false;
  if (isFirebaseAdminUser(getCurrentFirebaseUser())) {
    ok = (await deleteDeviceFromFirestore(deviceId)) || ok;
  }
  if (serverSyncAvailable) {
    try {
      const headers = await getAuthorizedAdminHeaders();
      if (headers.Authorization) {
        const res = await fetch(
          `/api/admin/devices/${encodeURIComponent(deviceId)}`,
          {method: 'DELETE', headers},
        );
        if (res.ok) ok = true;
      }
    } catch {
      // Ignore
    }
  }
  return ok;
}

export async function checkAdminSetupStatus(): Promise<{
  needsSetup: boolean;
}> {
  try {
    const res = await fetch('/api/auth/admin/status', {cache: 'no-store'});
    if (!res.ok) return {needsSetup: false};
    const data = (await res.json()) as {needsSetup?: boolean};
    return {needsSetup: Boolean(data?.needsSetup)};
  } catch {
    return {needsSetup: false};
  }
}

export async function setupFirstRunAdmin(
  password: string,
  pin: string,
): Promise<{ok: boolean; error?: string}> {
  try {
    const meta = getDeviceIdentity();
    const res = await fetch('/api/auth/admin/setup', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({password, pin, ...meta}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      sessionVersion?: number;
      error?: string;
    };
    if (!res.ok || !data?.ok || !data.token) {
      return {ok: false, error: data?.error || 'Could not complete setup.'};
    }
    setAdminToken(data.token);
    if (typeof data.sessionVersion === 'number') {
      globalVersions.session_version = Math.max(
        globalVersions.session_version,
        data.sessionVersion,
      );
      writeStoredCounter(HANDLED_SESSION_VERSION_KEY, data.sessionVersion);
    }
    void sendDeviceHeartbeat(true);
    return {ok: true};
  } catch {
    return {ok: false, error: 'Server unavailable right now.'};
  }
}

export async function loginAdminOnServer(
  password: string,
): Promise<{ok: boolean; offline?: boolean; error?: string}> {
  try {
    const meta = getDeviceIdentity();
    const res = await fetch('/api/auth/admin/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({password, ...meta}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      sessionVersion?: number;
      error?: string;
    };
    if (!res.ok || !data?.ok || !data.token) {
      return {
        ok: false,
        error:
          data?.error ||
          (res.status === 429
            ? 'Too many attempts. Please wait a few minutes and try again.'
            : 'Wrong admin password.'),
      };
    }
    setAdminToken(data.token);
    if (typeof data.sessionVersion === 'number') {
      globalVersions.session_version = Math.max(
        globalVersions.session_version,
        data.sessionVersion,
      );
      writeStoredCounter(HANDLED_SESSION_VERSION_KEY, data.sessionVersion);
    }
    void sendDeviceHeartbeat(true);
    return {ok: true};
  } catch {
    return {
      ok: false,
      offline: true,
      error: 'Could not reach the server to verify your password.',
    };
  }
}

export async function logoutAdminOnServer(): Promise<void> {
  const token = currentAdminToken;
  clearAdminToken();
  if (!token) return;
  try {
    await fetch('/api/auth/admin/logout', {
      method: 'POST',
      headers: {Authorization: `Bearer ${token}`},
    });
  } catch {
    // Ignore network logout error
  }
}

function isJsonContentType(res: Response): boolean {
  const contentType = res.headers.get('content-type') || '';
  return contentType.toLowerCase().includes('application/json');
}

function verifyStaticFallbackPin(pin: string): {ok: boolean} {
  let expectedPin = STATIC_DEFAULT_PIN;
  try {
    const saved = localStorage.getItem(STATIC_PIN_STORAGE_KEY);
    if (saved && /^\d{4}$/.test(saved)) {
      expectedPin = saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return {ok: pin.trim() === expectedPin};
}

function getStoredRemotePinHash(): string | null {
  try {
    const raw = localStorage.getItem(REMOTE_PIN_HASH_KEY);
    return raw && PIN_HASH_REGEX.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

export async function hashAppPin(pin: string): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const data = new TextEncoder().encode(`sweetheart-pin-v1:${pin.trim()}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export async function saveAppLockPin(pin: string): Promise<{
  ok: boolean;
  cloudSynced?: boolean;
  serverSynced?: boolean;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'You are offline. Reconnect before changing the lock screen PIN.',
    };
  }
  const cleanPin = pin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return {ok: false, error: 'App unlock PIN must be exactly 4 digits.'};
  }

  try {
    localStorage.setItem(STATIC_PIN_STORAGE_KEY, cleanPin);
  } catch {
    // Ignore storage errors
  }

  let serverSynced = false;
  let serverError: string | undefined;
  if (currentAdminToken) {
    const serverRes = await updatePinOnServer(cleanPin);
    if (serverRes.ok) {
      serverSynced = true;
    } else if (!serverRes.offline) {
      serverError = serverRes.error;
    }
  }

  let cloudSynced = false;
  let cloudError: string | undefined;
  if (isFirebaseAdminUser(getCurrentFirebaseUser())) {
    const pinHash = await hashAppPin(cleanPin);
    if (pinHash) {
      try {
        localStorage.setItem(REMOTE_PIN_HASH_KEY, pinHash);
      } catch {
        // Ignore storage errors
      }
      const nextConfigVer = globalVersions.app_config_version + 1;
      const cloudRes = await pushPatchToFirestore(
        {lockPinHash: pinHash, app_config_version: nextConfigVer},
        Math.max(0, lastKnownFirestoreVersion),
      );
      if (cloudRes.ok) {
        cloudSynced = true;
        globalVersions.app_config_version = Math.max(
          globalVersions.app_config_version,
          nextConfigVer,
        );
        if (typeof cloudRes.version === 'number') {
          lastKnownFirestoreVersion = Math.max(
            lastKnownFirestoreVersion,
            cloudRes.version,
          );
        }
      } else {
        cloudError = cloudRes.error;
      }
    }
  }

  if (cloudSynced || serverSynced) {
    return {ok: true, cloudSynced, serverSynced};
  }
  if (cloudError || serverError) {
    return {
      ok: true,
      cloudSynced: false,
      serverSynced: false,
      error: cloudError || serverError,
    };
  }
  return {ok: true, cloudSynced: false, serverSynced: false};
}

export async function verifyPinOnServer(
  pin: string,
): Promise<{ok: boolean; offline?: boolean; error?: string}> {
  const remoteHash = getStoredRemotePinHash();
  if (remoteHash) {
    const candidateHash = await hashAppPin(pin);
    if (candidateHash) {
      return {ok: candidateHash === remoteHash};
    }
  }

  try {
    const res = await fetch('/api/auth/verify-pin', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({pin}),
    });
    if (res.status === 429) {
      const data = (await res.json().catch(() => ({}))) as {error?: string};
      return {
        ok: false,
        error:
          data?.error ||
          'Too many wrong PIN attempts. Please wait a few minutes.',
      };
    }
    if (
      !isJsonContentType(res) ||
      res.status === 404 ||
      res.status === 405 ||
      res.status === 501
    ) {
      return verifyStaticFallbackPin(pin);
    }
    if (!res.ok) {
      return {
        ok: false,
        offline: true,
        error: 'Unable to verify PIN right now. Please try again.',
      };
    }
    const data = (await res.json()) as {ok?: boolean};
    return {ok: Boolean(data?.ok)};
  } catch {
    return verifyStaticFallbackPin(pin);
  }
}

export async function fetchPinFromServer(): Promise<string | null> {
  if (!currentAdminToken) return null;
  try {
    const res = await fetch('/api/auth/pin', {
      headers: getAdminAuthHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {ok?: boolean; pin?: string};
    return data?.ok && typeof data.pin === 'string' ? data.pin : null;
  } catch {
    return null;
  }
}

export async function updatePinOnServer(
  pin: string,
): Promise<{ok: boolean; offline?: boolean; error?: string}> {
  if (!currentAdminToken) return {ok: false, offline: true};
  try {
    const res = await fetch('/api/auth/pin', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', ...getAdminAuthHeaders()},
      body: JSON.stringify({pin}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    if (!res.ok || !data?.ok) {
      return {ok: false, error: data?.error || 'Could not update PIN.'};
    }
    return {ok: true};
  } catch {
    return {ok: false, offline: true};
  }
}

export async function updateAdminPasswordOnServer(
  currentPassword: string,
  nextPassword: string,
): Promise<{ok: boolean; offline?: boolean; error?: string}> {
  if (!currentAdminToken) return {ok: false, offline: true};
  try {
    const res = await fetch('/api/auth/admin-password', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', ...getAdminAuthHeaders()},
      body: JSON.stringify({currentPassword, nextPassword}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Could not update password.',
      };
    }
    return {ok: true};
  } catch {
    return {ok: false, offline: true};
  }
}

export function startRealtimeSync(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let stopped = false;
  let eventSource: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let versionPollTimer: number | null = null;
  let heartbeatTimer: number | null = null;

  const triggerPhotoRefresh = () => {
    window.dispatchEvent(new Event(PHOTO_LIBRARY_CHANGED_EVENT));
  };

  const triggerAudioRefresh = () => {
    window.dispatchEvent(new Event(AUDIO_LIBRARY_SYNC_EVENT));
  };

  const triggerPushHistoryRefresh = () => {
    window.dispatchEvent(new Event(PUSH_HISTORY_SYNC_EVENT));
  };

  // Real-time Firebase Firestore cross-device listener (works on ALL hosts, including GitHub Pages!)
  const unsubscribeFirestore = subscribeToSharedAppState(
    (remoteState) => {
      void applyRemoteSharedState(remoteState, 'firestore');
    },
    () => {
      if (!navigator.onLine) {
        updateSyncMeta({status: 'offline'});
      } else {
        updateSyncMeta({status: 'stale'});
      }
    },
  );

  const connect = () => {
    if (stopped || !serverSyncAvailable || typeof EventSource === 'undefined') {
      return;
    }
    try {
      eventSource = new EventSource('/api/sync/stream');
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as Partial<SharedAppStatePayload> & {
            type?: string;
            state?: SharedAppStatePayload;
          };
          if (payload.type === 'state') {
            if (payload.state) {
              void applyRemoteSharedState(payload.state, 'server', {
                forceApply: true,
              });
            } else {
              void fetchAndApplySharedState({forceApply: true});
            }
          } else if (payload.type === 'control' || payload.type === 'reset') {
            handleIncomingRemoteControl({
              version: payload.version ?? globalVersions.version,
              updatedAt: Date.now(),
              ...payload,
            });
            void fetchAndApplySharedState({forceApply: true});
          } else if (payload.type === 'connected') {
            mergeVersionsFromPayload(payload);
            updateSyncMeta({status: 'live', lastSyncedAt: Date.now()});
            handleIncomingRemoteControl({
              version: payload.version ?? globalVersions.version,
              updatedAt: Date.now(),
              ...payload,
            });
            if (
              typeof payload.version === 'number' &&
              payload.version > lastKnownServerVersion
            ) {
              void fetchAndApplySharedState({forceApply: true});
            }
          } else if (payload.type === 'photos') {
            triggerPhotoRefresh();
          } else if (payload.type === 'audio') {
            triggerAudioRefresh();
          } else if (payload.type === 'push-history') {
            triggerPushHistoryRefresh();
          }
        } catch {
          // Ignore malformed SSE frames
        }
      };
      eventSource.onerror = () => {
        eventSource?.close();
        eventSource = null;
        if (!stopped && serverSyncAvailable && !reconnectTimer) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 3000);
        }
      };
    } catch {
      // EventSource unsupported or blocked
    }
  };

  const handleOnline = () => {
    updateSyncMeta({status: 'syncing'});
    void syncNowFromAuthority();
    if (serverSyncAvailable && !eventSource) {
      connect();
    }
  };

  const handleOffline = () => {
    updateSyncMeta({status: 'offline'});
  };

  const syncAllOnFocus = () => {
    if (document.visibilityState === 'visible') {
      if (!navigator.onLine) {
        updateSyncMeta({status: 'offline'});
        return;
      }
      if (serverSyncAvailable) {
        void checkServerVersions();
        triggerPhotoRefresh();
        triggerAudioRefresh();
      }
      void sendDeviceHeartbeat(true);
    }
  };

  // Probe backend server once; open SSE + periodic polling only if backend exists
  void fetchAndApplySharedState().then((state) => {
    if (stopped) return;
    if (state) {
      serverSyncAvailable = true;
      updateSyncMeta({serverAvailable: true});
      connect();
    } else {
      serverSyncAvailable = false;
      updateSyncMeta({serverAvailable: false});
    }
    void sendDeviceHeartbeat();
  });

  // Periodic version check fallback every 30s (catches missed SSE events & offline reconnects)
  versionPollTimer = window.setInterval(() => {
    if (stopped || document.visibilityState !== 'visible') return;
    if (!navigator.onLine) {
      updateSyncMeta({status: 'offline'});
      return;
    }
    if (serverSyncAvailable) {
      void checkServerVersions();
    }
  }, 30_000);

  // Periodic active device heartbeat every 60s
  heartbeatTimer = window.setInterval(() => {
    if (stopped || document.visibilityState !== 'visible' || !navigator.onLine) {
      return;
    }
    void sendDeviceHeartbeat(true);
  }, 60_000);

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  document.addEventListener('visibilitychange', syncAllOnFocus);

  return () => {
    stopped = true;
    unsubscribeFirestore();
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (versionPollTimer) {
      window.clearInterval(versionPollTimer);
      versionPollTimer = null;
    }
    if (heartbeatTimer) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    eventSource?.close();
    eventSource = null;
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    document.removeEventListener('visibilitychange', syncAllOnFocus);
  };
}
