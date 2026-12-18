import {getAdminAuthHeaders, getAdminToken} from './appSync';
import {
  getDhakaNow,
  getMonthlyAnniversaryWish,
  getTodaySpecialDay,
  SpecialDaysSettings,
  SpecialDayType,
} from './loveCalendar';

const NOTIF_HISTORY_KEY = 'sweetheartNotifHistory_v1';
const DISMISSED_NOTIF_SESSION_KEY = 'sweetheartDismissedNotifKeys_v1';
export const NOTIF_HISTORY_CHANGED_EVENT = 'sweetheart-notif-history-changed';

export interface NotificationHistoryEntry {
  key: string;
  type: SpecialDayType | 'test';
  title: string;
  body: string;
  sentAt: string;
  channel: 'service-worker' | 'web-notification' | 'web-push';
}

export interface NotificationStatusInfo {
  notificationsSupported: boolean;
  serviceWorkerSupported: boolean;
  pushManagerSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  isSubscribedToPush: boolean;
  backendPushAvailable: boolean;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function emitHistoryChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIF_HISTORY_CHANGED_EVENT));
  }
}

export function getNotificationHistory(): NotificationHistoryEntry[] {
  try {
    const raw = localStorage.getItem(NOTIF_HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as NotificationHistoryEntry[];
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function getDismissedSessionKeys(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(DISMISSED_NOTIF_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as string[];
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {
    // Ignore storage read errors
  }
  return new Set();
}

function markKeyDismissedForSession(key: string): void {
  try {
    const set = getDismissedSessionKeys();
    set.add(key);
    window.sessionStorage.setItem(
      DISMISSED_NOTIF_SESSION_KEY,
      JSON.stringify(Array.from(set)),
    );
  } catch {
    // Ignore storage write errors
  }
}

export function hasSentSpecialDayNotification(key: string): boolean {
  return (
    getNotificationHistory().some((entry) => entry.key === key) ||
    getDismissedSessionKeys().has(key)
  );
}

function writeNotificationHistory(entries: NotificationHistoryEntry[]): void {
  try {
    localStorage.setItem(NOTIF_HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage write errors
  }
  emitHistoryChanged();
}

function recordNotificationHistory(entry: NotificationHistoryEntry): void {
  const existing = getNotificationHistory().filter((e) => e.key !== entry.key);
  const next = [entry, ...existing].slice(0, 40);
  writeNotificationHistory(next);
}

export async function syncNotificationHistoryFromBackend(): Promise<
  NotificationHistoryEntry[]
> {
  const local = getNotificationHistory();
  try {
    const res = await fetch('/api/push/history', {
      headers: {Accept: 'application/json'},
    });
    if (!res.ok) return local;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return local;
    const data = (await res.json()) as {
      ok?: boolean;
      history?: Array<{
        key: string;
        type: SpecialDayType | 'test';
        title: string;
        body: string;
        sentAt: string;
      }>;
    };
    if (!data.ok || !Array.isArray(data.history)) return local;

    const existingKeys = new Set(local.map((e) => e.key));
    let added = false;
    const merged = [...local];
    for (const item of data.history) {
      if (item?.key && !existingKeys.has(item.key)) {
        merged.push({
          key: item.key,
          type: item.type || 'test',
          title: item.title || '',
          body: item.body || '',
          sentAt: item.sentAt || new Date().toISOString(),
          channel: 'web-push',
        });
        existingKeys.add(item.key);
        added = true;
      }
    }

    if (added) {
      merged.sort(
        (a, b) =>
          new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime(),
      );
      const trimmed = merged.slice(0, 40);
      writeNotificationHistory(trimmed);
      return trimmed;
    }
  } catch {
    // Ignore backend sync errors when offline/static
  }
  return local;
}

export async function deleteNotificationHistoryEntry(
  key: string,
): Promise<NotificationHistoryEntry[]> {
  markKeyDismissedForSession(key);
  const next = getNotificationHistory().filter((entry) => entry.key !== key);
  writeNotificationHistory(next);

  if (getAdminToken()) {
    try {
      await fetch(`/api/push/history/${encodeURIComponent(key)}`, {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
    } catch {
      // Ignore when static hosting without backend
    }
  }

  return next;
}

export async function clearAllNotificationHistory(): Promise<void> {
  for (const entry of getNotificationHistory()) {
    markKeyDismissedForSession(entry.key);
  }
  writeNotificationHistory([]);

  if (getAdminToken()) {
    try {
      await fetch('/api/push/history', {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      });
    } catch {
      // Ignore when static hosting without backend
    }
  }
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    if (import.meta.env.DEV) {
      // Dev service worker is registered automatically by vite-plugin-pwa (dev-sw.js)
      return await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
      ]);
    }
    return await navigator.serviceWorker.register('./sw.js');
  } catch {
    return null;
  }
}

async function fetchPublicVapidKey(): Promise<string | null> {
  try {
    const res = await fetch('/api/push/public-key', {
      headers: {Accept: 'application/json'},
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await res.json()) as {supported?: boolean; publicKey?: string};
    return data.supported && data.publicKey ? data.publicKey : null;
  } catch {
    return null;
  }
}

export async function getNotificationStatus(): Promise<NotificationStatusInfo> {
  const notificationsSupported =
    typeof window !== 'undefined' && 'Notification' in window;
  const serviceWorkerSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const pushManagerSupported =
    typeof window !== 'undefined' && 'PushManager' in window;

  const permission: NotificationPermission | 'unsupported' = notificationsSupported
    ? Notification.permission
    : 'unsupported';

  let isSubscribedToPush = false;
  if (serviceWorkerSupported && pushManagerSupported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const existingSub = await reg?.pushManager.getSubscription();
      isSubscribedToPush = Boolean(existingSub);
    } catch {
      isSubscribedToPush = false;
    }
  }

  const publicKey = await fetchPublicVapidKey();

  return {
    notificationsSupported,
    serviceWorkerSupported,
    pushManagerSupported,
    permission,
    isSubscribedToPush,
    backendPushAvailable: Boolean(publicKey),
  };
}

export async function syncSettingsWithBackend(
  settings: SpecialDaysSettings,
): Promise<boolean> {
  if (!getAdminToken()) return false;
  try {
    const res = await fetch('/api/push/settings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify({
        enabled: settings.notificationsEnabled,
        notificationTime: settings.notificationTime,
        birthdayTitle: settings.birthdayTitle,
        birthdayMessage: settings.birthdayMessage,
        anniversaryTitle: settings.anniversaryTitle,
        anniversaryWishes: settings.anniversaryWishes,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function requestPermissionAndSubscribe(
  settings: SpecialDaysSettings,
): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  pushSubscribed: boolean;
  backendPushAvailable: boolean;
  message: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      pushSubscribed: false,
      backendPushAvailable: false,
      message: 'This browser does not support Web Notifications.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      pushSubscribed: false,
      backendPushAvailable: false,
      message:
        permission === 'denied'
          ? 'Notifications are blocked in your browser settings.'
          : 'Notification permission was dismissed.',
    };
  }

  const reg = await registerAppServiceWorker();
  const publicKey = await fetchPublicVapidKey();

  if (reg && 'PushManager' in window && publicKey) {
    try {
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const keyBytes = urlBase64ToUint8Array(publicKey);
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes.buffer as ArrayBuffer,
        });
      }

      const subRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          subscription: sub.toJSON(),
          settings: {
            enabled: settings.notificationsEnabled,
            notificationTime: settings.notificationTime,
            birthdayTitle: settings.birthdayTitle,
            birthdayMessage: settings.birthdayMessage,
            anniversaryTitle: settings.anniversaryTitle,
            anniversaryWishes: settings.anniversaryWishes,
          },
        }),
      });

      if (subRes.ok) {
        return {
          ok: true,
          permission,
          pushSubscribed: true,
          backendPushAvailable: true,
          message: 'Notifications & closed-browser Web Push enabled! 🔔',
        };
      }
    } catch {
      // Fall through to Service Worker / Web Notification mode
    }
  }

  return {
    ok: true,
    permission,
    pushSubscribed: false,
    backendPushAvailable: Boolean(publicKey),
    message:
      'Browser notifications enabled! Note: Closed-browser delivery requires the Web Push backend; reminders will always appear when the app opens.',
  };
}

export async function unsubscribePush(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({endpoint: sub.endpoint}),
        }).catch(() => {});
        await sub.unsubscribe();
      }
    }
  } catch {
    // Ignore errors during unsubscribe
  }
}

async function displayLocalNotification(
  title: string,
  body: string,
  tag: string,
  url: string,
): Promise<'service-worker' | 'web-notification' | null> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return null;
  }
  if (Notification.permission !== 'granted') {
    return null;
  }

  const reg = await registerAppServiceWorker();
  if (reg && 'showNotification' in reg) {
    try {
      await reg.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag,
        data: {url},
      });
      return 'service-worker';
    } catch {
      // Fall back to direct Notification constructor
    }
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
    return 'web-notification';
  } catch {
    return null;
  }
}

export async function sendTestNotification(
  type: 'birthday' | 'anniversary' | 'test',
  settings: SpecialDaysSettings,
): Promise<{ok: boolean; message: string}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      message: 'Web Notifications are not supported in this browser.',
    };
  }

  if (Notification.permission !== 'granted') {
    const req = await requestPermissionAndSubscribe(settings);
    if (!req.ok) {
      return {ok: false, message: req.message};
    }
  }

  const dhaka = getDhakaNow();
  const title =
    type === 'birthday'
      ? settings.birthdayTitle
      : type === 'anniversary'
        ? settings.anniversaryTitle
        : "Surprice Gift For Anisha's 💗";

  const body =
    type === 'birthday'
      ? settings.birthdayMessage
      : type === 'anniversary'
        ? getMonthlyAnniversaryWish(dhaka.monthKey, settings.anniversaryWishes)
        : 'Test notification worked! Special day reminders are active. 🔔✨';

  // Try real Web Push roundtrip if subscribed to backend
  let sentViaPush = false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub && getAdminToken()) {
        const res = await fetch('/api/push/test', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAdminAuthHeaders(),
          },
          body: JSON.stringify({
            type,
            title,
            message: body,
            subscription: sub.toJSON(),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {sent?: number};
          if ((data.sent ?? 0) > 0) sentViaPush = true;
        }
      }
    }
  } catch {
    sentViaPush = false;
  }

  let usedChannel: 'service-worker' | 'web-notification' | 'web-push' =
    'web-push';

  if (!sentViaPush) {
    const channel = await displayLocalNotification(
      title,
      body,
      `anisha-test-${Date.now()}`,
      './',
    );
    if (!channel) {
      return {
        ok: false,
        message: 'Could not display notification. Check browser permissions.',
      };
    }
    usedChannel = channel;
  }

  recordNotificationHistory({
    key: `test-${type}-${Date.now()}`,
    type,
    title,
    body,
    sentAt: new Date().toISOString(),
    channel: usedChannel,
  });

  return {
    ok: true,
    message: sentViaPush
      ? 'Test Web Push notification sent via server & Service Worker! 🔔'
      : 'Test notification shown via Service Worker! 🔔',
  };
}

export async function checkAndTriggerDueSpecialDayNotification(
  settings: SpecialDaysSettings,
  nowMs: number = Date.now(),
): Promise<NotificationHistoryEntry | null> {
  if (!settings.notificationsEnabled) return null;
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;

  const dhaka = getDhakaNow(nowMs);
  const specialType = getTodaySpecialDay(nowMs);
  if (!specialType) return null;

  const [targetHourStr, targetMinStr] = settings.notificationTime.split(':');
  const targetHour = Number.parseInt(targetHourStr || '9', 10);
  const targetMin = Number.parseInt(targetMinStr || '0', 10);

  const isDue =
    dhaka.hour > targetHour ||
    (dhaka.hour === targetHour && dhaka.minute >= targetMin);
  if (!isDue) return null;

  const dedupeKey =
    specialType === 'birthday'
      ? `${dhaka.year}-02-10-birthday`
      : `${dhaka.year}-${String(dhaka.month).padStart(2, '0')}-23-anniversary`;

  if (hasSentSpecialDayNotification(dedupeKey)) {
    return null;
  }

  const title =
    specialType === 'birthday'
      ? settings.birthdayTitle
      : settings.anniversaryTitle;
  const body =
    specialType === 'birthday'
      ? settings.birthdayMessage
      : getMonthlyAnniversaryWish(dhaka.monthKey, settings.anniversaryWishes);

  const channel = await displayLocalNotification(
    title,
    body,
    dedupeKey,
    `./?special=${specialType}`,
  );
  if (!channel) return null;

  const entry: NotificationHistoryEntry = {
    key: dedupeKey,
    type: specialType,
    title,
    body,
    sentAt: new Date().toISOString(),
    channel,
  };
  recordNotificationHistory(entry);
  return entry;
}
