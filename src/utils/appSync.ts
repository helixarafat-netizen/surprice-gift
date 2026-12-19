import {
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
  saveSpecialDaysSettings,
  type SpecialDaysSettings,
} from './loveCalendar';
import {PHOTO_LIBRARY_CHANGED_EVENT} from './photoDb';
import {
  getCurrentFirebaseUser,
  isFirebaseAdminUser,
  pushPatchToFirestore,
  subscribeToSharedAppState,
} from '../firebase/firestoreSync';

export const APP_STATE_SYNCED_EVENT = 'sweetheart:app-state-synced';
export const APP_FORCE_LOCK_EVENT = 'sweetheart:app-force-lock';
export const APP_REMOTE_NOTICE_EVENT = 'sweetheart:app-remote-notice';
export const AUDIO_LIBRARY_SYNC_EVENT = 'sweetheart:audio-library-sync';
export const PUSH_HISTORY_SYNC_EVENT = 'sweetheart:push-history-sync';

const LETTERS_STORAGE_KEY = 'sweetheartLetters_v1';
const LEGACY_LETTER_KEY = 'sweetheartLetter';
const HANDLED_FORCE_REFRESH_KEY = 'sweetheartHandledForceRefresh_v1';
const HANDLED_FORCE_LOCK_KEY = 'sweetheartHandledForceLock_v1';
const REMOTE_PIN_HASH_KEY = 'sweetheartRemotePinHash_v1';
const DELETED_PHOTO_IDS_KEY = 'sweetheartDeletedPhotoIds_v1';
const PIN_HASH_REGEX = /^[a-f0-9]{64}$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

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
    const cloudRes = await pushPatchToFirestore(
      {deletedPhotoIds: list},
      Math.max(0, lastKnownFirestoreVersion),
    );
    if (cloudRes.ok && typeof cloudRes.version === 'number') {
      lastKnownFirestoreVersion = Math.max(
        lastKnownFirestoreVersion,
        cloudRes.version,
      );
    }
  }
}

export interface LoveLetterSyncItem {
  id: string;
  title: string;
  body: string;
  signature: string;
}

export interface SharedAppStatePayload {
  version: number;
  updatedAt: number;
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

let currentAdminToken = '';
let lastKnownServerVersion = -1;
let lastKnownFirestoreVersion = -1;
let lastKnownFirestoreUpdatedAt = -1;
let lastKnownForceRefreshVersion = 0;
let lastKnownForceLockVersion = 0;
let pendingSelfRefreshVersion = 0;
let pendingSelfLockVersion = 0;
let remoteReloadScheduled = false;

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

export async function hardRefreshCurrentDevice(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Continue reloading even if Cache Storage is restricted
  }
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
    }
  } catch {
    // Continue reloading even if Service Worker API is unavailable
  }
  window.location.reload();
}

function handleIncomingRemoteControl(state: SharedAppStatePayload): void {
  if (typeof window === 'undefined') return;

  if (typeof state.forceLockVersion === 'number') {
    const incomingLock = Math.max(0, Math.trunc(state.forceLockVersion));
    lastKnownForceLockVersion = Math.max(lastKnownForceLockVersion, incomingLock);
    const storedLock = readStoredCounter(HANDLED_FORCE_LOCK_KEY);
    if (storedLock === null) {
      writeStoredCounter(HANDLED_FORCE_LOCK_KEY, incomingLock);
    } else if (
      incomingLock > storedLock &&
      incomingLock !== pendingSelfLockVersion
    ) {
      writeStoredCounter(HANDLED_FORCE_LOCK_KEY, incomingLock);
      if (typeof state.forceRefreshVersion === 'number') {
        const incomingRefresh = Math.max(0, Math.trunc(state.forceRefreshVersion));
        lastKnownForceRefreshVersion = Math.max(
          lastKnownForceRefreshVersion,
          incomingRefresh,
        );
        writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, incomingRefresh);
      }
      if (!remoteReloadScheduled) {
        remoteReloadScheduled = true;
        dispatchRemoteNotice('Admin locked all devices — refreshing...');
        window.dispatchEvent(new Event(APP_FORCE_LOCK_EVENT));
        window.setTimeout(() => {
          void hardRefreshCurrentDevice();
        }, 500);
      }
      return;
    }
  }

  if (typeof state.forceRefreshVersion === 'number') {
    const incomingRefresh = Math.max(0, Math.trunc(state.forceRefreshVersion));
    lastKnownForceRefreshVersion = Math.max(
      lastKnownForceRefreshVersion,
      incomingRefresh,
    );
    const storedRefresh = readStoredCounter(HANDLED_FORCE_REFRESH_KEY);
    if (storedRefresh === null) {
      writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, incomingRefresh);
    } else if (
      incomingRefresh > storedRefresh &&
      incomingRefresh !== pendingSelfRefreshVersion
    ) {
      writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, incomingRefresh);
      if (!remoteReloadScheduled) {
        remoteReloadScheduled = true;
        dispatchRemoteNotice('New update applied — hard refreshing...');
        window.setTimeout(() => {
          void hardRefreshCurrentDevice();
        }, 450);
      }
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

function getAuthHeaders(): Record<string, string> {
  return getAdminAuthHeaders();
}

export async function applyRemoteSharedState(
  state: SharedAppStatePayload,
  source: 'server' | 'firestore' = 'server',
): Promise<void> {
  if (!state || typeof state !== 'object') return;
  if (source === 'firestore') {
    const incomingVer = typeof state.version === 'number' ? state.version : 0;
    const incomingTs = typeof state.updatedAt === 'number' ? state.updatedAt : 0;
    if (
      incomingVer < lastKnownFirestoreVersion ||
      (incomingVer === lastKnownFirestoreVersion &&
        incomingTs <= lastKnownFirestoreUpdatedAt)
    ) {
      return;
    }
    lastKnownFirestoreVersion = incomingVer;
    lastKnownFirestoreUpdatedAt = incomingTs;
  } else if (typeof state.version === 'number') {
    if (state.version < lastKnownServerVersion) return;
    lastKnownServerVersion = state.version;
  }

  let diaryChanged = false;
  let lettersChanged = false;

  if (state.homeConfig) {
    saveHomeScreenConfig(state.homeConfig);
  }
  let photosChanged = false;
  if (Array.isArray(state.deletedPhotoIds)) {
    const existingIds = getDeletedPhotoIds();
    const prevSize = existingIds.size;
    for (const id of state.deletedPhotoIds) {
      if (typeof id === 'string' && SAFE_ID_REGEX.test(id)) {
        existingIds.add(id);
      }
    }
    if (existingIds.size !== prevSize) {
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

  if (source === 'firestore') {
    handleIncomingRemoteControl(state);
  }
}

export async function fetchAndApplySharedState(): Promise<SharedAppStatePayload | null> {
  try {
    const res = await fetch('/api/app-state', {cache: 'no-store'});
    if (!res.ok || !isJsonContentType(res)) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      state?: SharedAppStatePayload;
    };
    if (!data?.ok || !data.state) return null;
    await applyRemoteSharedState(data.state, 'server');
    return data.state;
  } catch {
    return null;
  }
}

export async function pushSharedStatePatch(
  patch: SharedAppStatePatch,
): Promise<{ok: boolean; synced: boolean; cloudSynced?: boolean; error?: string}> {
  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  const hasServerAdmin = Boolean(currentAdminToken);

  if (!hasCloudAdmin && !hasServerAdmin) {
    return {ok: false, synced: false, error: 'Admin session not active.'};
  }

  let cloudOk = false;
  let cloudError: string | undefined;
  if (hasCloudAdmin) {
    const cloudRes = await pushPatchToFirestore(
      patch,
      Math.max(0, lastKnownFirestoreVersion),
    );
    if (cloudRes.ok) {
      cloudOk = true;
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

  let serverOk = false;
  let serverError: string | undefined;
  if (hasServerAdmin) {
    try {
      const res = await fetch('/api/app-state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(patch),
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
          }
        } else {
          serverError = data?.error || 'Could not sync update to server.';
        }
      }
    } catch {
      serverError = 'Saved locally — server unavailable right now.';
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

export async function triggerForceRefreshAllDevices(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  if (!hasCloudAdmin) {
    return {
      ok: false,
      error:
        'Sign in with the owner account (Google or Email & App Password) first to refresh all devices.',
    };
  }
  const previousStored = readStoredCounter(HANDLED_FORCE_REFRESH_KEY) ?? 0;
  const nextRefresh =
    Math.max(lastKnownForceRefreshVersion, previousStored) + 1;
  pendingSelfRefreshVersion = nextRefresh;
  writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, nextRefresh);

  const res = await pushPatchToFirestore(
    {forceRefreshVersion: nextRefresh},
    Math.max(0, lastKnownFirestoreVersion),
  );
  if (!res.ok) {
    pendingSelfRefreshVersion = 0;
    writeStoredCounter(HANDLED_FORCE_REFRESH_KEY, previousStored);
    return {ok: false, error: res.error || 'Could not send refresh signal.'};
  }
  lastKnownForceRefreshVersion = nextRefresh;
  if (typeof res.version === 'number') {
    lastKnownFirestoreVersion = Math.max(lastKnownFirestoreVersion, res.version);
  }
  return {ok: true};
}

export async function triggerForceLockAllDevices(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const hasCloudAdmin = isFirebaseAdminUser(getCurrentFirebaseUser());
  if (!hasCloudAdmin) {
    return {
      ok: false,
      error:
        'Sign in with the owner account (Google or Email & App Password) first to lock all devices.',
    };
  }
  const previousLockStored = readStoredCounter(HANDLED_FORCE_LOCK_KEY) ?? 0;
  const nextLock = Math.max(lastKnownForceLockVersion, previousLockStored) + 1;
  pendingSelfLockVersion = nextLock;
  writeStoredCounter(HANDLED_FORCE_LOCK_KEY, nextLock);

  const res = await pushPatchToFirestore(
    {forceLockVersion: nextLock},
    Math.max(0, lastKnownFirestoreVersion),
  );
  if (!res.ok) {
    pendingSelfLockVersion = 0;
    writeStoredCounter(HANDLED_FORCE_LOCK_KEY, previousLockStored);
    return {ok: false, error: res.error || 'Could not send lock signal.'};
  }
  lastKnownForceLockVersion = nextLock;
  if (typeof res.version === 'number') {
    lastKnownFirestoreVersion = Math.max(lastKnownFirestoreVersion, res.version);
  }
  return {ok: true};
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
    const res = await fetch('/api/auth/admin/setup', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({password, pin}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      error?: string;
    };
    if (!res.ok || !data?.ok || !data.token) {
      return {ok: false, error: data?.error || 'Could not complete setup.'};
    }
    setAdminToken(data.token);
    return {ok: true};
  } catch {
    return {ok: false, error: 'Server unavailable right now.'};
  }
}

export async function loginAdminOnServer(
  password: string,
): Promise<{ok: boolean; offline?: boolean; error?: string}> {
  try {
    const res = await fetch('/api/auth/admin/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({password}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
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

const STATIC_DEFAULT_PIN = '7890';
const STATIC_PIN_STORAGE_KEY = 'sweetheartStaticPin_v1';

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
      const cloudRes = await pushPatchToFirestore(
        {lockPinHash: pinHash},
        Math.max(0, lastKnownFirestoreVersion),
      );
      if (cloudRes.ok) {
        cloudSynced = true;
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
      // Static hosts (e.g., GitHub Pages) have no /api backend and return HTML/404/405.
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
    // Offline or static host where /api/auth/verify-pin is unreachable
    return verifyStaticFallbackPin(pin);
  }
}

export async function fetchPinFromServer(): Promise<string | null> {
  if (!currentAdminToken) return null;
  try {
    const res = await fetch('/api/auth/pin', {
      headers: getAuthHeaders(),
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
      headers: {'Content-Type': 'application/json', ...getAuthHeaders()},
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
      headers: {'Content-Type': 'application/json', ...getAuthHeaders()},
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
  let serverSyncAvailable = true;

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
  const unsubscribeFirestore = subscribeToSharedAppState((remoteState) => {
    void applyRemoteSharedState(remoteState, 'firestore');
  });

  const connect = () => {
    if (stopped || !serverSyncAvailable || typeof EventSource === 'undefined') {
      return;
    }
    try {
      eventSource = new EventSource('/api/sync/stream');
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            type?: string;
            version?: number;
            state?: SharedAppStatePayload;
          };
          if (payload.type === 'state') {
            if (payload.state) {
              void applyRemoteSharedState(payload.state, 'server');
            } else {
              void fetchAndApplySharedState();
            }
          } else if (payload.type === 'connected') {
            if (
              typeof payload.version === 'number' &&
              payload.version > lastKnownServerVersion
            ) {
              void fetchAndApplySharedState();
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

  const syncAllOnFocus = () => {
    if (document.visibilityState === 'visible' && serverSyncAvailable) {
      void fetchAndApplySharedState();
      triggerPhotoRefresh();
      triggerAudioRefresh();
    }
  };

  // Probe server once; only open SSE if backend exists (avoids error spam on GitHub Pages)
  void fetchAndApplySharedState().then((state) => {
    if (stopped) return;
    if (state) {
      connect();
    } else {
      serverSyncAvailable = false;
    }
  });

  window.addEventListener('online', syncAllOnFocus);
  document.addEventListener('visibilitychange', syncAllOnFocus);

  return () => {
    stopped = true;
    unsubscribeFirestore();
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    eventSource?.close();
    eventSource = null;
    window.removeEventListener('online', syncAllOnFocus);
    document.removeEventListener('visibilitychange', syncAllOnFocus);
  };
}
