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
export const AUDIO_LIBRARY_SYNC_EVENT = 'sweetheart:audio-library-sync';
export const PUSH_HISTORY_SYNC_EVENT = 'sweetheart:push-history-sync';

const LETTERS_STORAGE_KEY = 'sweetheartLetters_v1';
const LEGACY_LETTER_KEY = 'sweetheartLetter';

export interface LoveLetterSyncItem {
  id: string;
  title: string;
  body: string;
  signature: string;
}

export interface SharedAppStatePayload {
  version: number;
  updatedAt: number;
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

export async function verifyPinOnServer(
  pin: string,
): Promise<{ok: boolean; offline?: boolean; error?: string}> {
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
