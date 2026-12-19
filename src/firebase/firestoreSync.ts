import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type {SharedAppStatePatch, SharedAppStatePayload} from '../utils/appSync';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';

export const SHARED_STATE_COLLECTION = 'appState';
export const SHARED_STATE_DOC_ID = 'shared';
export const SHARED_STATE_PATH = `${SHARED_STATE_COLLECTION}/${SHARED_STATE_DOC_ID}`;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'helixarafat@gmail.com';

const NOTIFICATION_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

export function isFirebaseAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
}

export function getCurrentFirebaseUser(): User | null {
  return auth.currentUser;
}

export function subscribeToFirebaseAuth(
  cb: (user: User | null, isCloudAdmin: boolean) => void,
): Unsubscribe {
  return onAuthStateChanged(auth, (user) => {
    cb(user, isFirebaseAdminUser(user));
  });
}

export async function signInCloudAdminWithGoogle(): Promise<{
  ok: boolean;
  user?: User;
  isCloudAdmin?: boolean;
  error?: string;
}> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const user = cred.user;
    if (!isFirebaseAdminUser(user)) {
      await signOut(auth).catch(() => {});
      return {
        ok: false,
        error: `Please sign in with the owner Google account (${BOOTSTRAPPED_ADMIN_EMAIL}) to enable live cross-device sync.`,
      };
    }
    return {ok: true, user, isCloudAdmin: true};
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Google sign-in failed.';
    if (message.includes('popup-closed-by-user')) {
      return {ok: false, error: 'Google sign-in popup was closed.'};
    }
    if (message.includes('unauthorized-domain')) {
      const host =
        typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return {
        ok: false,
        error: `Domain "${host}" is not authorized in Firebase Auth yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`,
      };
    }
    return {ok: false, error: message};
  }
}

export async function signInCloudAdminWithEmailPassword(
  email: string,
  password: string,
): Promise<{
  ok: boolean;
  user?: User;
  isCloudAdmin?: boolean;
  error?: string;
}> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    return {ok: false, error: 'Please enter both email and app password.'};
  }
  if (cleanEmail.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return {
      ok: false,
      error: `Only the owner email (${BOOTSTRAPPED_ADMIN_EMAIL}) can sign in to the Admin Panel.`,
    };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const user = cred.user;
    if (!user.emailVerified) {
      await sendEmailVerification(user).catch(() => {});
      await signOut(auth).catch(() => {});
      return {
        ok: false,
        error:
          'Verification email sent! Please click the link in your inbox once, then sign in again.',
      };
    }
    return {ok: true, user, isCloudAdmin: true};
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Email sign-in failed.';
    if (message.includes('operation-not-allowed')) {
      return {
        ok: false,
        error:
          'Enable "Email/Password" in Firebase Console → Authentication → Sign-in method first.',
      };
    }
    if (
      message.includes('invalid-credential') ||
      message.includes('wrong-password') ||
      message.includes('user-not-found')
    ) {
      return {
        ok: false,
        error:
          'Invalid email or app password. Set an app password for your owner email in Firebase Console → Authentication → Users.',
      };
    }
    if (message.includes('too-many-requests')) {
      return {
        ok: false,
        error: 'Too many attempts. Please wait a few minutes and try again.',
      };
    }
    return {ok: false, error: message};
  }
}

export async function signOutCloudAdmin(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors
  }
}

function sanitizePatchForFirestore(
  patch: SharedAppStatePatch,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  if (patch.homeConfig) {
    out.homeConfig = {
      eyebrow: clampString(patch.homeConfig.eyebrow, 120),
      heading: clampString(patch.homeConfig.heading, 160),
      subtitle: clampString(patch.homeConfig.subtitle, 600),
    };
  }

  if (patch.welcomeCelebrationConfig) {
    out.welcomeCelebrationConfig = {
      eyebrow: clampString(patch.welcomeCelebrationConfig.eyebrow, 120),
      heading: clampString(patch.welcomeCelebrationConfig.heading, 160),
      subtitle: clampString(patch.welcomeCelebrationConfig.subtitle, 600),
      buttonLabel: clampString(patch.welcomeCelebrationConfig.buttonLabel, 80),
    };
  }

  if (patch.secretGiftConfig) {
    const gifts = Array.isArray(patch.secretGiftConfig.gifts)
      ? patch.secretGiftConfig.gifts.slice(0, 50).map((g, idx) => ({
          id: clampString(g?.id || `gift-${idx + 1}`, 120),
          title: clampString(g?.title, 120),
          teaser: clampString(g?.teaser, 240),
          message: clampString(g?.message, 1200),
        }))
      : [];
    out.secretGiftConfig = {
      title: clampString(patch.secretGiftConfig.title, 120),
      teaser: clampString(patch.secretGiftConfig.teaser, 240),
      message: clampString(patch.secretGiftConfig.message, 1200),
      gifts,
    };
  }

  if (Array.isArray(patch.questions)) {
    out.questions = patch.questions.slice(0, 50).map((q, idx) => ({
      id: typeof q?.id === 'number' && Number.isFinite(q.id) ? Math.trunc(q.id) : idx,
      prompt: clampString(q?.prompt, 240),
      yesLabel: clampString(q?.yesLabel, 80),
      noLabel: clampString(q?.noLabel, 80),
      yesReply: clampString(q?.yesReply, 300),
      noReply: clampString(q?.noReply, 300),
    }));
  }

  if (patch.specialDaysSettings) {
    const rawTime = clampString(patch.specialDaysSettings.notificationTime, 5);
    const notificationTime = NOTIFICATION_TIME_PATTERN.test(rawTime)
      ? rawTime
      : '09:00';
    const wishes = Array.isArray(patch.specialDaysSettings.anniversaryWishes)
      ? patch.specialDaysSettings.anniversaryWishes
          .slice(0, 50)
          .map((w) => clampString(w, 300))
          .filter((w) => w.length > 0)
      : [];
    out.specialDaysSettings = {
      birthdayTitle: clampString(patch.specialDaysSettings.birthdayTitle, 160),
      birthdayMessage: clampString(
        patch.specialDaysSettings.birthdayMessage,
        1200,
      ),
      anniversaryTitle: clampString(
        patch.specialDaysSettings.anniversaryTitle,
        160,
      ),
      anniversaryWishes: wishes,
      notificationsEnabled: Boolean(
        patch.specialDaysSettings.notificationsEnabled,
      ),
      notificationTime,
    };
  }

  if (Array.isArray(patch.loveLetters)) {
    out.loveLetters = patch.loveLetters.slice(0, 100).map((l, idx) => ({
      id: clampString(l?.id || `letter-${idx + 1}`, 120),
      title: clampString(l?.title, 160),
      body: clampString(l?.body, 4000),
      signature: clampString(l?.signature, 160),
    }));
  }

  if (Array.isArray(patch.diaryPages)) {
    out.diaryPages = patch.diaryPages.slice(0, 200).map((p, idx) => ({
      id: clampString(p?.id || `page-${idx + 1}`, 120),
      pageNumber:
        typeof p?.pageNumber === 'number' && Number.isFinite(p.pageNumber)
          ? Math.max(1, Math.trunc(p.pageNumber))
          : idx + 1,
      title: clampString(p?.title, 160),
      date: clampString(p?.date, 60),
      content: clampString(p?.content, 5000),
      updatedAt:
        typeof p?.updatedAt === 'number' && Number.isFinite(p.updatedAt)
          ? Math.trunc(p.updatedAt)
          : Date.now(),
    }));
  }

  if (
    typeof patch.forceRefreshVersion === 'number' &&
    Number.isFinite(patch.forceRefreshVersion)
  ) {
    out.forceRefreshVersion = Math.max(0, Math.trunc(patch.forceRefreshVersion));
  }

  if (
    typeof patch.forceLockVersion === 'number' &&
    Number.isFinite(patch.forceLockVersion)
  ) {
    out.forceLockVersion = Math.max(0, Math.trunc(patch.forceLockVersion));
  }

  if (
    typeof patch.lockPinHash === 'string' &&
    /^[a-f0-9]{64}$/.test(patch.lockPinHash)
  ) {
    out.lockPinHash = patch.lockPinHash;
  }

  if (Array.isArray(patch.deletedPhotoIds)) {
    const validIds = Array.from(
      new Set(
        patch.deletedPhotoIds
          .filter(
            (id): id is string =>
              typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id),
          ),
      ),
    ).slice(-200);
    out.deletedPhotoIds = validIds;
  }

  return out;
}

export async function pushPatchToFirestore(
  patch: SharedAppStatePatch,
  currentKnownVersion: number,
): Promise<{ok: boolean; version?: number; error?: string}> {
  const user = auth.currentUser;
  if (!isFirebaseAdminUser(user)) {
    return {
      ok: false,
      error: 'Connect the owner Google account in Admin Panel to sync across all devices.',
    };
  }

  const sanitized = sanitizePatchForFirestore(patch);
  if (Object.keys(sanitized).length === 0) {
    return {ok: false, error: 'Nothing to sync.'};
  }

  const docRef = doc(db, SHARED_STATE_COLLECTION, SHARED_STATE_DOC_ID);
  try {
    const snap = await getDoc(docRef);
    const existingData = snap.exists()
      ? (snap.data() as Record<string, unknown>)
      : null;
    const existingVersion =
      existingData && typeof existingData.version === 'number'
        ? Math.max(1, Math.trunc(existingData.version))
        : 0;
    const nextVersion =
      Math.max(existingVersion, Math.max(0, currentKnownVersion)) + 1;

    const payload: Record<string, unknown> = {...sanitized};
    if (typeof payload.forceRefreshVersion === 'number') {
      const existingRefresh =
        existingData && typeof existingData.forceRefreshVersion === 'number'
          ? Math.max(0, Math.trunc(existingData.forceRefreshVersion))
          : 0;
      payload.forceRefreshVersion = Math.max(
        payload.forceRefreshVersion,
        existingRefresh,
      );
    }
    if (typeof payload.forceLockVersion === 'number') {
      const existingLock =
        existingData && typeof existingData.forceLockVersion === 'number'
          ? Math.max(0, Math.trunc(existingData.forceLockVersion))
          : 0;
      payload.forceLockVersion = Math.max(
        payload.forceLockVersion,
        existingLock,
      );
    }

    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        version: nextVersion,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...payload,
        version: nextVersion,
        updatedAt: serverTimestamp(),
      });
    }
    return {ok: true, version: nextVersion};
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, SHARED_STATE_PATH);
    } catch (wrapped) {
      return {
        ok: false,
        error:
          wrapped instanceof Error
            ? wrapped.message
            : 'Failed to sync to Firebase.',
      };
    }
  }
}

export function subscribeToSharedAppState(
  onRemoteState: (state: SharedAppStatePayload) => void,
): Unsubscribe {
  const docRef = doc(db, SHARED_STATE_COLLECTION, SHARED_STATE_DOC_ID);
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() as Record<string, unknown>;
      const rawUpdatedAt = data.updatedAt as
        | {toMillis?: () => number}
        | number
        | undefined;
      const updatedAtMs =
        typeof rawUpdatedAt === 'number'
          ? rawUpdatedAt
          : rawUpdatedAt && typeof rawUpdatedAt.toMillis === 'function'
            ? rawUpdatedAt.toMillis()
            : Date.now();
      const payload: SharedAppStatePayload = {
        version:
          typeof data.version === 'number' ? Math.trunc(data.version) : 1,
        updatedAt: updatedAtMs,
        forceRefreshVersion:
          typeof data.forceRefreshVersion === 'number'
            ? Math.max(0, Math.trunc(data.forceRefreshVersion))
            : undefined,
        forceLockVersion:
          typeof data.forceLockVersion === 'number'
            ? Math.max(0, Math.trunc(data.forceLockVersion))
            : undefined,
        lockPinHash:
          typeof data.lockPinHash === 'string' &&
          /^[a-f0-9]{64}$/.test(data.lockPinHash)
            ? data.lockPinHash
            : undefined,
        deletedPhotoIds: Array.isArray(data.deletedPhotoIds)
          ? data.deletedPhotoIds.filter(
              (id): id is string =>
                typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id),
            )
          : undefined,
        homeConfig: data.homeConfig as SharedAppStatePayload['homeConfig'],
        welcomeCelebrationConfig:
          data.welcomeCelebrationConfig as SharedAppStatePayload['welcomeCelebrationConfig'],
        secretGiftConfig:
          data.secretGiftConfig as SharedAppStatePayload['secretGiftConfig'],
        questions: data.questions as SharedAppStatePayload['questions'],
        specialDaysSettings:
          data.specialDaysSettings as SharedAppStatePayload['specialDaysSettings'],
        loveLetters: data.loveLetters as SharedAppStatePayload['loveLetters'],
        diaryPages: data.diaryPages as SharedAppStatePayload['diaryPages'],
      };
      onRemoteState(payload);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, SHARED_STATE_PATH);
      } catch {
        // Error already logged with full FirestoreErrorInfo context
      }
    },
  );
}
