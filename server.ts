import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type {Request, Response} from 'express';
import fs from 'fs';
import path from 'path';
import * as webpush from 'web-push';
import type {PushSubscription} from 'web-push';

dotenv.config();

const DHAKA_TIMEZONE = 'Asia/Dhaka';
const PORT =
  process.env.NODE_ENV === 'production'
    ? Number(process.env.PORT || 3000)
    : 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.join(ROOT_DIR, '.data');
const STORE_PATH = path.join(DATA_DIR, 'push-store.json');
const AUDIO_META_PATH = path.join(DATA_DIR, 'background-audio.json');
const AUDIO_FILE_PATH = path.join(DATA_DIR, 'background-audio.bin');
const AUDIO_LIBRARY_PATH = path.join(DATA_DIR, 'audio-library.json');
const AUDIO_TRACKS_DIR = path.join(DATA_DIR, 'audio-tracks');
const WELCOME_AUDIO_LIBRARY_PATH = path.join(
  DATA_DIR,
  'welcome-audio-library.json',
);
const WELCOME_AUDIO_TRACKS_DIR = path.join(DATA_DIR, 'welcome-audio-tracks');
const PHOTO_LIBRARY_PATH = path.join(DATA_DIR, 'photo-library.json');
const PHOTO_FILES_DIR = path.join(DATA_DIR, 'photo-files');
const PHOTO_AUDIO_DIR = path.join(DATA_DIR, 'photo-audio-files');
const TMP_CHUNKS_DIR = path.join(DATA_DIR, 'tmp-chunks');
const APP_STATE_PATH = path.join(DATA_DIR, 'app-state.json');
const APP_SECRETS_PATH = path.join(DATA_DIR, 'app-secrets.json');
const DEVICES_PATH = path.join(DATA_DIR, 'devices.json');

const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ADMIN_SESSIONS = 32;
const MAX_DEVICES = 100;
const DEVICE_ACTIVE_WINDOW_MS = 5 * 60 * 1000;
const DEVICE_PRUNE_AFTER_MS = 24 * 60 * 60 * 1000;
const MAX_SYNC_CLIENTS = 100;
const MAX_PUSH_SUBSCRIPTIONS = 50;
const MAX_IMAGE_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_AUDIO_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_LIBRARY_ITEMS = 500;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/bmp',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/ogg',
  'audio/opus',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/flac',
  'audio/x-flac',
  'audio/3gpp',
  'audio/amr',
  'audio/aiff',
  'audio/x-aiff',
  'audio/midi',
  'application/ogg',
  'video/mp4',
  'video/webm',
  'video/3gpp',
]);

function normalizeImageMime(raw: string | undefined): string | null {
  const cleaned = (raw || '').split(';')[0].trim().toLowerCase();
  if (!cleaned || cleaned === 'application/octet-stream') return 'image/jpeg';
  if (cleaned === 'image/jpg') return 'image/jpeg';
  return ALLOWED_IMAGE_MIMES.has(cleaned) ? cleaned : null;
}

function normalizeAudioMime(raw: string | undefined): string | null {
  const cleaned = (raw || '').split(';')[0].trim().toLowerCase();
  if (!cleaned || cleaned === 'application/octet-stream') return 'audio/mpeg';
  if (cleaned === 'audio/mp3') return 'audio/mpeg';
  return ALLOWED_AUDIO_MIMES.has(cleaned) ? cleaned : null;
}

function safeResolveInDir(baseDir: string, fileName: string): string | null {
  if (!fileName || fileName.includes('\0')) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, fileName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return null;
  return resolvedTarget;
}

function isSafePushEndpoint(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string' || rawUrl.length < 10 || rawUrl.length > 1000) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  if (host === '::1' || host === '0.0.0.0' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
    return false;
  }
  // Reject raw IPv4 private / loopback / link-local / metadata ranges
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return false;
    }
  }
  return true;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

function createRateLimiter(maxAttempts: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();
  const getKey = (req: Request) =>
    (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 128);

  const prune = () => {
    const now = Date.now();
    for (const [k, v] of buckets) {
      if (now >= v.resetAt) buckets.delete(k);
    }
    if (buckets.size > 2000) {
      buckets.clear();
    }
  };

  return {
    check(req: Request): {allowed: boolean; retryAfterSeconds: number} {
      const now = Date.now();
      const key = getKey(req);
      const bucket = buckets.get(key);
      if (!bucket || now >= bucket.resetAt) {
        return {allowed: true, retryAfterSeconds: 0};
      }
      if (bucket.count >= maxAttempts) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
        };
      }
      return {allowed: true, retryAfterSeconds: 0};
    },
    recordHit(req: Request): void {
      prune();
      const now = Date.now();
      const key = getKey(req);
      const bucket = buckets.get(key);
      if (!bucket || now >= bucket.resetAt) {
        buckets.set(key, {count: 1, resetAt: now + windowMs});
      } else {
        bucket.count += 1;
      }
    },
    reset(req: Request): void {
      buckets.delete(getKey(req));
    },
  };
}

const adminLoginLimiter = createRateLimiter(8, 15 * 60 * 1000);
const pinVerifyLimiter = createRateLimiter(10, 15 * 60 * 1000);
const pushTestLimiter = createRateLimiter(10, 5 * 60 * 1000);
const pushSubscribeLimiter = createRateLimiter(20, 10 * 60 * 1000);
const deviceHeartbeatLimiter = createRateLimiter(60, 5 * 60 * 1000);

interface SharedAppState {
  version: number;
  updatedAt: number;
  app_config_version: number;
  content_version: number;
  global_reset_version: number;
  session_version: number;
  clear_cache_version: number;
  force_update_version: number;
  content_reset_version: number;
  forceRefreshVersion?: number;
  forceLockVersion?: number;
  deletedPhotoIds?: string[];
  homeConfig?: {eyebrow: string; heading: string; subtitle: string};
  welcomeCelebrationConfig?: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    buttonLabel: string;
  };
  secretGiftConfig?: {
    title: string;
    teaser: string;
    message: string;
    gifts: Array<{id: string; title: string; teaser: string; message: string}>;
  };
  questions?: Array<{
    id: number;
    prompt: string;
    yesLabel: string;
    noLabel: string;
    yesReply: string;
    noReply: string;
  }>;
  specialDaysSettings?: {
    birthdayTitle: string;
    birthdayMessage: string;
    anniversaryTitle: string;
    anniversaryWishes: string[];
    notificationsEnabled: boolean;
    notificationTime: string;
  };
  loveLetters?: Array<{
    id: string;
    title: string;
    body: string;
    signature: string;
  }>;
  diaryPages?: Array<{
    id: string;
    pageNumber: number;
    title: string;
    date: string;
    content: string;
    updatedAt: number;
  }>;
}

interface AdminSessionMeta {
  sessionId: string;
  expiry: number;
  sessionVersion: number;
  deviceId: string;
  label: string;
  platform: string;
  createdAt: number;
  lastActiveAt: number;
}

interface DeviceRecord {
  deviceId: string;
  label: string;
  platform: string;
  role: 'admin' | 'viewer';
  sessionVersion: number;
  appVersion: number;
  lastSeenAt: number;
  isOnline: boolean;
}

function getVersionSummary(state: SharedAppState) {
  return {
    version: state.version,
    app_config_version: state.app_config_version,
    content_version: state.content_version,
    global_reset_version: state.global_reset_version,
    session_version: state.session_version,
    clear_cache_version: state.clear_cache_version,
    force_update_version: state.force_update_version,
    content_reset_version: state.content_reset_version,
    forceRefreshVersion: state.forceRefreshVersion ?? 0,
    forceLockVersion: state.forceLockVersion ?? 0,
    updatedAt: state.updatedAt,
  };
}

interface AppSecretsStore {
  adminPassHash: string;
  appPin: string;
}

function hashAdminPassword(value: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function hashLegacySha256(value: string): string {
  return crypto
    .createHash('sha256')
    .update(`sweetheart-salt:${value}`)
    .digest('hex');
}

function verifyAdminPasswordHash(
  candidate: string,
  storedHash: string,
): {valid: boolean; needsUpgrade: boolean} {
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return {valid: false, needsUpgrade: false};
    const [, salt, hexHash] = parts;
    if (!salt || !hexHash) return {valid: false, needsUpgrade: false};
    try {
      const derived = crypto.scryptSync(candidate, salt, 64).toString('hex');
      return {
        valid: timingSafeEqualHex(derived, hexHash),
        needsUpgrade: false,
      };
    } catch {
      return {valid: false, needsUpgrade: false};
    }
  }
  const legacyValid = timingSafeEqualHex(
    hashLegacySha256(candidate),
    storedHash,
  );
  return {valid: legacyValid, needsUpgrade: legacyValid};
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

const DEFAULT_APP_PIN = '7890';

function getEffectiveAppPin(): string {
  const secrets = readAppSecrets();
  if (secrets?.appPin) return secrets.appPin;
  const envPin = (process.env.APP_PIN || '').trim();
  if (/^\d{4}$/.test(envPin)) return envPin;
  return DEFAULT_APP_PIN;
}

function readAppSecrets(): AppSecretsStore | null {
  ensureAudioDirs();
  if (fs.existsSync(APP_SECRETS_PATH)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(APP_SECRETS_PATH, 'utf-8'),
      ) as Partial<AppSecretsStore>;
      if (
        typeof parsed.adminPassHash === 'string' &&
        parsed.adminPassHash.length >= 32 &&
        typeof parsed.appPin === 'string' &&
        /^\d{4}$/.test(parsed.appPin)
      ) {
        return {
          adminPassHash: parsed.adminPassHash,
          appPin: parsed.appPin,
        };
      }
    } catch {
      // Fall through to env initialization / first-run setup
    }
  }

  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
  const envPin = (process.env.APP_PIN || '').trim();
  if (envAdminPass.length >= 6) {
    const initialized: AppSecretsStore = {
      adminPassHash: hashAdminPassword(envAdminPass),
      appPin: /^\d{4}$/.test(envPin) ? envPin : DEFAULT_APP_PIN,
    };
    saveAppSecrets(initialized);
    return initialized;
  }

  return null;
}

function saveAppSecrets(secrets: AppSecretsStore): void {
  ensureAudioDirs();
  fs.writeFileSync(APP_SECRETS_PATH, JSON.stringify(secrets, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
}

const DEFAULT_SECRET_GIFT_MSG =
  'Anisha Phaki, you are my favourite person to make memories with. I hope this little corner makes you feel as special as you are. I love you, Lokki! 💗🌷✨';

function buildDefaultAppState(): SharedAppState {
  const gifts = [
    {
      id: 'gift-default-1',
      title: 'Open Your Secret Gift 🎁',
      teaser: 'There is one more tiny message waiting for you...',
      message: DEFAULT_SECRET_GIFT_MSG,
    },
    {
      id: 'gift-default-2',
      title: 'A Sweet Promise 💍',
      teaser: 'A tiny promise written just for your heart...',
      message:
        'No matter how busy or quiet the day gets, I promise to always listen, make you smile, and love you a little more every single day. 💞✨',
    },
    {
      id: 'gift-default-3',
      title: 'Always Yours 🌷',
      teaser: 'Open this whenever you miss me a little...',
      message:
        'Whenever you miss me, just open this page and remember — you are my favorite thought, my happiest place, and my forever Lokki. 🧸💗',
    },
  ];

  return {
    version: 1,
    updatedAt: Date.now(),
    app_config_version: 1,
    content_version: 1,
    global_reset_version: 0,
    session_version: 1,
    clear_cache_version: 0,
    force_update_version: 0,
    content_reset_version: 0,
    forceRefreshVersion: 0,
    forceLockVersion: 0,
    deletedPhotoIds: [],
    homeConfig: {
      eyebrow: 'A special little place',
      heading: 'WELLCOME ANISHA MADAM 💗',
      subtitle:
        'Every picture holds a memory, every little moment means the world. Welcome to our tiny corner of happiness.',
    },
    welcomeCelebrationConfig: {
      eyebrow: 'Secret Unlocked · I Love You Lokki',
      heading: 'WELLCOME ANISHA MADAM 💗',
      subtitle:
        'Every picture holds a memory, every little moment means the world. Welcome to our tiny corner of happiness.',
      buttonLabel: 'Enter Our World 💗',
    },
    secretGiftConfig: {
      title: gifts[0].title,
      teaser: gifts[0].teaser,
      message: gifts[0].message,
      gifts,
    },
    questions: [
      {
        id: 0,
        prompt: '1. Do you love me? 🥺',
        yesLabel: 'Yes 💗',
        noLabel: 'No 🙈',
        yesReply: 'Yayy! Bubu & Dudu are dancing with joy! 💗✨',
        noReply:
          'Hmph! Wrong answer — Bubu & Dudu are mad now! 💢 Click Yes to cheer them up!',
      },
      {
        id: 1,
        prompt: '2. Do I make you smile? 😊',
        yesLabel: 'Yes 🌸',
        noLabel: 'No 😅',
        yesReply: 'Hehe! Bubu & Dudu love seeing your cute smile! 😊💕',
        noReply:
          'Grrr! Wrong answer — Bubu & Dudu are pouting! 💢 Try the happy button!',
      },
      {
        id: 2,
        prompt: '3. Will you make more memories with me? 📸',
        yesLabel: 'Of course! 💕',
        noLabel: 'Not sure 🙊',
        yesReply: 'Woohoo! Bubu & Dudu cannot wait for more memories! 📸💗',
        noReply:
          'Hey! Bubu & Dudu crossed their arms angrily! 💢 Say Of course!',
      },
      {
        id: 3,
        prompt: '4. Can I be your favourite notification? 💌',
        yesLabel: 'Always! 🥰',
        noLabel: 'Maybe later 😄',
        yesReply: 'Aww! Bubu & Dudu are melting with happiness! 💌✨',
        noReply:
          'Bubu & Dudu are grumpy now! 💢 Tap Always to make them smile!',
      },
      {
        id: 4,
        prompt: '5. One more hug in our next meet? 🧸',
        yesLabel: 'Yes please! 🤗',
        noLabel: "Let's see 🙈",
        yesReply: 'Sending a giant happy Bubu & Dudu hug! 🧸💞',
        noReply: 'No hug?! Bubu & Dudu are super mad! 💢 Click Yes please!',
      },
    ],
    specialDaysSettings: {
      birthdayTitle: DEFAULT_SETTINGS.birthdayTitle,
      birthdayMessage: DEFAULT_SETTINGS.birthdayMessage,
      anniversaryTitle: DEFAULT_SETTINGS.anniversaryTitle,
      anniversaryWishes: DEFAULT_WISHES,
      notificationsEnabled: true,
      notificationTime: '09:00',
    },
    loveLetters: [
      {
        id: 'letter-1',
        title: 'A Little Love Letter',
        body: 'My Sweetheart,\n\nYou make ordinary days feel special. Thank you for every smile, every little memory, and every moment we share. No matter how simple the day is, it becomes beautiful with you in it.\n\nThis little gift is just a reminder that you are loved, appreciated, and truly special. Here\'s to making many more lovely memories together. 💗',
        signature: 'With lots of love, always ♡',
      },
    ],
    diaryPages: [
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
    ],
  };
}

function toNonNegInt(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return Math.trunc(val);
  }
  return fallback;
}

function readAppState(): SharedAppState {
  ensureAudioDirs();
  const defaults = buildDefaultAppState();
  if (fs.existsSync(APP_STATE_PATH)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(APP_STATE_PATH, 'utf-8'),
      ) as Partial<SharedAppState>;
      const safeDeletedPhotoIds = Array.isArray(parsed.deletedPhotoIds)
        ? Array.from(
            new Set(
              parsed.deletedPhotoIds.filter(
                (id): id is string =>
                  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id),
              ),
            ),
          ).slice(-200)
        : [];
      return {
        version: toNonNegInt(parsed.version, 1),
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        app_config_version: toNonNegInt(parsed.app_config_version, 1),
        content_version: toNonNegInt(parsed.content_version, 1),
        global_reset_version: toNonNegInt(parsed.global_reset_version, 0),
        session_version: toNonNegInt(parsed.session_version, 1),
        clear_cache_version: toNonNegInt(parsed.clear_cache_version, 0),
        force_update_version: toNonNegInt(parsed.force_update_version, 0),
        content_reset_version: toNonNegInt(parsed.content_reset_version, 0),
        forceRefreshVersion: toNonNegInt(parsed.forceRefreshVersion, 0),
        forceLockVersion: toNonNegInt(parsed.forceLockVersion, 0),
        deletedPhotoIds: safeDeletedPhotoIds,
        homeConfig: parsed.homeConfig || defaults.homeConfig,
        welcomeCelebrationConfig:
          parsed.welcomeCelebrationConfig || defaults.welcomeCelebrationConfig,
        secretGiftConfig: parsed.secretGiftConfig || defaults.secretGiftConfig,
        questions:
          Array.isArray(parsed.questions) && parsed.questions.length > 0
            ? parsed.questions
            : defaults.questions,
        specialDaysSettings:
          parsed.specialDaysSettings || defaults.specialDaysSettings,
        loveLetters:
          Array.isArray(parsed.loveLetters) && parsed.loveLetters.length > 0
            ? parsed.loveLetters
            : defaults.loveLetters,
        diaryPages:
          Array.isArray(parsed.diaryPages) && parsed.diaryPages.length > 0
            ? parsed.diaryPages
            : defaults.diaryPages,
      };
    } catch {
      // Fall back to default state
    }
  }
  return defaults;
}

function saveAppState(state: SharedAppState): void {
  ensureAudioDirs();
  fs.writeFileSync(APP_STATE_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

function readDevices(): DeviceRecord[] {
  ensureAudioDirs();
  if (!fs.existsSync(DEVICES_PATH)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(DEVICES_PATH, 'utf-8')) as unknown;
    if (!Array.isArray(raw)) return [];
    const cutoff = Date.now() - DEVICE_PRUNE_AFTER_MS;
    return raw
      .filter(
        (item): item is DeviceRecord =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as DeviceRecord).deviceId === 'string' &&
          /^[a-zA-Z0-9_-]{1,128}$/.test((item as DeviceRecord).deviceId) &&
          typeof (item as DeviceRecord).lastSeenAt === 'number' &&
          (item as DeviceRecord).lastSeenAt >= cutoff,
      )
      .slice(0, MAX_DEVICES);
  } catch {
    return [];
  }
}

function saveDevices(devices: DeviceRecord[]): void {
  ensureAudioDirs();
  const pruned = devices
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    .slice(0, MAX_DEVICES);
  fs.writeFileSync(DEVICES_PATH, JSON.stringify(pruned, null, 2), 'utf-8');
}

function sanitizeDeviceId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9_-]{6,128}$/.test(trimmed) ? trimmed : '';
}

function sanitizeDeviceMeta(req: Request): {
  deviceId: string;
  label: string;
  platform: string;
} {
  const body = (req.body || {}) as Record<string, unknown>;
  const deviceId =
    sanitizeDeviceId(body.deviceId) ||
    `dev-${crypto.randomBytes(6).toString('hex')}`;
  const rawLabel =
    typeof body.label === 'string' ? body.label.trim().slice(0, 80) : '';
  const rawPlatform =
    typeof body.platform === 'string' ? body.platform.trim().slice(0, 40) : '';
  const ua = (req.header('user-agent') || '').toLowerCase();
  const guessedPlatform = ua.includes('android')
    ? 'Android'
    : ua.includes('iphone') || ua.includes('ipad')
      ? 'iOS'
      : ua.includes('windows')
        ? 'Windows'
        : ua.includes('mac')
          ? 'macOS'
          : ua.includes('linux')
            ? 'Linux'
            : 'Browser';
  return {
    deviceId,
    label: rawLabel || `${guessedPlatform} Device`,
    platform: rawPlatform || guessedPlatform,
  };
}

const syncClients = new Set<Response>();
const adminSessions = new Map<string, AdminSessionMeta>();

function broadcastSyncEvent(
  type: 'state' | 'photos' | 'audio' | 'push-history' | 'control' | 'reset' | 'devices',
  payload?: Record<string, unknown>,
): void {
  const frame = `data: ${JSON.stringify({type, ts: Date.now(), ...(payload || {})})}\n\n`;
  for (const client of syncClients) {
    try {
      client.write(frame);
    } catch {
      syncClients.delete(client);
    }
  }
}

function getBearerToken(req: Request): string {
  const authHeader = req.header('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return (req.header('x-admin-token') || '').trim();
}

function issueAdminSession(meta?: {
  deviceId?: string;
  label?: string;
  platform?: string;
}): string {
  const now = Date.now();
  const currentSessionVersion = readAppState().session_version;
  for (const [tok, info] of adminSessions) {
    if (now > info.expiry || info.sessionVersion < currentSessionVersion) {
      adminSessions.delete(tok);
    }
  }
  while (adminSessions.size >= MAX_ADMIN_SESSIONS) {
    const oldest = adminSessions.keys().next().value;
    if (oldest) adminSessions.delete(oldest);
    else break;
  }
  const token = crypto.randomBytes(32).toString('hex');
  const sessionId = `sess_${crypto.randomBytes(6).toString('hex')}`;
  adminSessions.set(token, {
    sessionId,
    expiry: now + ADMIN_SESSION_TTL_MS,
    sessionVersion: currentSessionVersion,
    deviceId: sanitizeDeviceId(meta?.deviceId) || 'unknown-device',
    label: (meta?.label || 'Admin Browser').slice(0, 80),
    platform: (meta?.platform || 'Browser').slice(0, 40),
    createdAt: now,
    lastActiveAt: now,
  });
  return token;
}

function revokeAllAdminSessions(): number {
  const count = adminSessions.size;
  adminSessions.clear();
  return count;
}

function revokeOtherAdminSessions(keepToken: string): void {
  for (const tok of adminSessions.keys()) {
    if (tok !== keepToken) adminSessions.delete(tok);
  }
}

function isValidAdminToken(token: string): boolean {
  if (!token || token.length < 32) return false;
  const info = adminSessions.get(token);
  if (!info) return false;
  const currentSessionVersion = readAppState().session_version;
  if (Date.now() > info.expiry || info.sessionVersion < currentSessionVersion) {
    adminSessions.delete(token);
    return false;
  }
  info.expiry = Date.now() + ADMIN_SESSION_TTL_MS;
  info.lastActiveAt = Date.now();
  adminSessions.set(token, info);
  return true;
}

function listActiveAdminSessions() {
  const now = Date.now();
  const currentSessionVersion = readAppState().session_version;
  const out: Array<{
    sessionId: string;
    deviceId: string;
    label: string;
    platform: string;
    sessionVersion: number;
    createdAt: number;
    lastActiveAt: number;
    expiresAt: number;
  }> = [];
  for (const [tok, info] of adminSessions) {
    if (now > info.expiry || info.sessionVersion < currentSessionVersion) {
      adminSessions.delete(tok);
      continue;
    }
    out.push({
      sessionId: info.sessionId,
      deviceId: info.deviceId,
      label: info.label,
      platform: info.platform,
      sessionVersion: info.sessionVersion,
      createdAt: info.createdAt,
      lastActiveAt: info.lastActiveAt,
      expiresAt: info.expiry,
    });
  }
  return out.sort((a, b) => b.lastActiveAt - a.lastActiveAt);
}

function requireAdminAuth(req: Request, res: Response): boolean {
  const token = getBearerToken(req);
  if (!isValidAdminToken(token)) {
    res.status(401).json({ok: false, error: 'Admin login required.'});
    return false;
  }
  return true;
}

async function requireAuthorizedAdminAsync(
  req: Request,
  res: Response,
): Promise<boolean> {
  const authorized = await hasAuthorizedAdmin(req);
  if (!authorized) {
    res.status(401).json({
      ok: false,
      error: 'Authorized admin login required.',
    });
    return false;
  }
  return true;
}

const FIREBASE_OWNER_EMAIL = 'helixarafat@gmail.com';
let cachedFirebaseApiKey: string | null = null;

function getFirebaseApiKey(): string | null {
  if (cachedFirebaseApiKey !== null) return cachedFirebaseApiKey || null;
  try {
    const cfgPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) {
      cachedFirebaseApiKey = '';
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
      apiKey?: string;
    };
    cachedFirebaseApiKey =
      typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '';
    return cachedFirebaseApiKey || null;
  } catch {
    cachedFirebaseApiKey = '';
    return null;
  }
}

async function verifyFirebaseOwnerIdToken(idToken: string): Promise<boolean> {
  if (!idToken || idToken.length < 40) return false;
  const apiKey = getFirebaseApiKey();
  if (!apiKey) return false;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({idToken}),
      },
    );
    if (!res.ok) return false;
    const data = (await res.json()) as {
      users?: Array<{email?: string; emailVerified?: boolean}>;
    };
    const user = data?.users?.[0];
    return Boolean(
      user?.emailVerified === true &&
        typeof user.email === 'string' &&
        user.email.toLowerCase() === FIREBASE_OWNER_EMAIL.toLowerCase(),
    );
  } catch {
    return false;
  }
}

async function hasAuthorizedAdmin(req: Request): Promise<boolean> {
  const token = getBearerToken(req);
  if (isValidAdminToken(token)) return true;
  return await verifyFirebaseOwnerIdToken(token);
}

function clampString(raw: unknown, maxLen: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return (trimmed || fallback).slice(0, maxLen);
}

type AudioScope = 'music' | 'welcome';

function resolveAudioScope(raw: unknown): AudioScope {
  return raw === 'welcome' ? 'welcome' : 'music';
}

function getScopePaths(scope: AudioScope) {
  return scope === 'welcome'
    ? {
        libraryPath: WELCOME_AUDIO_LIBRARY_PATH,
        tracksDir: WELCOME_AUDIO_TRACKS_DIR,
      }
    : {
        libraryPath: AUDIO_LIBRARY_PATH,
        tracksDir: AUDIO_TRACKS_DIR,
      };
}

interface StoredAudioTrackMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
}

interface AudioLibraryStore {
  activeTrackId: string | null;
  tracks: StoredAudioTrackMeta[];
}

interface StoredPhotoServerMeta {
  id: string;
  title: string;
  caption: string;
  imageMimeType: string;
  imageSize: number;
  hasMusic: boolean;
  musicTitle: string;
  musicMimeType: string | null;
  musicSize: number;
  createdAt: number;
}

interface PhotoLibraryStore {
  photos: StoredPhotoServerMeta[];
}

function ensureAudioDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  if (!fs.existsSync(AUDIO_TRACKS_DIR)) {
    fs.mkdirSync(AUDIO_TRACKS_DIR, {recursive: true});
  }
  if (!fs.existsSync(WELCOME_AUDIO_TRACKS_DIR)) {
    fs.mkdirSync(WELCOME_AUDIO_TRACKS_DIR, {recursive: true});
  }
  if (!fs.existsSync(PHOTO_FILES_DIR)) {
    fs.mkdirSync(PHOTO_FILES_DIR, {recursive: true});
  }
  if (!fs.existsSync(PHOTO_AUDIO_DIR)) {
    fs.mkdirSync(PHOTO_AUDIO_DIR, {recursive: true});
  }
  if (!fs.existsSync(TMP_CHUNKS_DIR)) {
    fs.mkdirSync(TMP_CHUNKS_DIR, {recursive: true});
  }
}

function readPhotoLibrary(): PhotoLibraryStore {
  ensureAudioDirs();
  if (!fs.existsSync(PHOTO_LIBRARY_PATH)) {
    return {photos: []};
  }
  try {
    const raw = fs.readFileSync(PHOTO_LIBRARY_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PhotoLibraryStore>;
    const validPhotos = Array.isArray(parsed.photos)
      ? parsed.photos.filter(
          (p) =>
            p &&
            typeof p.id === 'string' &&
            /^[a-zA-Z0-9_-]{1,80}$/.test(p.id) &&
            fs.existsSync(path.join(PHOTO_FILES_DIR, `${p.id}.bin`)),
        )
      : [];
    return {
      photos: validPhotos.map((p) => {
        const audioExists =
          Boolean(p.hasMusic) &&
          fs.existsSync(path.join(PHOTO_AUDIO_DIR, `${p.id}.bin`));
        return {
          ...p,
          hasMusic: audioExists,
          musicTitle: audioExists ? p.musicTitle || 'Attached Song' : '',
          musicMimeType: audioExists ? p.musicMimeType || 'audio/mpeg' : null,
          musicSize: audioExists ? Number(p.musicSize || 0) : 0,
        };
      }),
    };
  } catch {
    return {photos: []};
  }
}

const DEFAULT_SEED_PHOTOS: Array<{
  id: string;
  fileName: string;
  title: string;
  caption: string;
}> = [
  {
    id: 'seed_bubu_dudu_happy',
    fileName: 'bubu_dudu_happy_1797535593861.jpg',
    title: 'Always Smiling Together',
    caption: 'Every happy moment feels warmer with you, Anisha! 💗',
  },
  {
    id: 'seed_bubu_dudu_neutral',
    fileName: 'bubu_dudu_neutral_1797535594033.jpg',
    title: 'Our Little World',
    caption: 'Just you and me, peaceful and cozy forever. 🌸',
  },
  {
    id: 'seed_bubu_plush_solo',
    fileName: 'bubu_plush_solo_1797535594215.jpg',
    title: 'Sweet Bubu Hugs',
    caption: 'Sending the softest hugs and sweetest smiles your way. 🧸',
  },
  {
    id: 'seed_dudu_plush_solo',
    fileName: 'dudu_plush_solo_1797535594954.jpg',
    title: 'Dudu Missing You',
    caption: 'Counting every minute until our next warm hug. 💕',
  },
  {
    id: 'seed_bubu_dudu_angry',
    fileName: 'bubu_dudu_angry_1797535594723.jpg',
    title: 'Cute Pouty Moments',
    caption: 'Even when we pout, we always end up smiling again! 🙈💢',
  },
];

function seedDefaultPhotosIfNeeded(): void {
  ensureAudioDirs();
  if (fs.existsSync(PHOTO_LIBRARY_PATH)) {
    return;
  }
  const srcImagesDir = path.join(ROOT_DIR, 'src', 'assets', 'images');
  if (!fs.existsSync(srcImagesDir)) {
    return;
  }
  const seeded: StoredPhotoServerMeta[] = [];
  const baseTs = Date.now() - DEFAULT_SEED_PHOTOS.length * 1000;
  DEFAULT_SEED_PHOTOS.forEach((entry, idx) => {
    const srcPath = path.join(srcImagesDir, entry.fileName);
    if (!fs.existsSync(srcPath)) return;
    const destPath = path.join(PHOTO_FILES_DIR, `${entry.id}.bin`);
    try {
      fs.copyFileSync(srcPath, destPath);
      const stat = fs.statSync(destPath);
      seeded.push({
        id: entry.id,
        title: entry.title,
        caption: entry.caption,
        imageMimeType: 'image/jpeg',
        imageSize: stat.size,
        hasMusic: false,
        musicTitle: '',
        musicMimeType: null,
        musicSize: 0,
        createdAt: baseTs + idx * 1000,
      });
    } catch {
      // Skip unreadable seed file
    }
  });
  if (seeded.length > 0) {
    savePhotoLibrary({photos: seeded});
  }
}

function savePhotoLibrary(lib: PhotoLibraryStore): void {
  ensureAudioDirs();
  fs.writeFileSync(PHOTO_LIBRARY_PATH, JSON.stringify(lib, null, 2), 'utf-8');
}

function serializeServerPhoto(meta: StoredPhotoServerMeta) {
  return {
    ...meta,
    imageUrl: `/api/photos/image/${encodeURIComponent(meta.id)}`,
    musicUrl: meta.hasMusic
      ? `/api/photos/audio/${encodeURIComponent(meta.id)}`
      : null,
  };
}

function decodeHeaderValue(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  try {
    return decodeURIComponent(raw).trim() || fallback;
  } catch {
    return raw.trim() || fallback;
  }
}

function readAudioLibrary(scope: AudioScope = 'music'): AudioLibraryStore {
  ensureAudioDirs();
  const {libraryPath, tracksDir} = getScopePaths(scope);
  let lib: AudioLibraryStore = {activeTrackId: null, tracks: []};

  if (fs.existsSync(libraryPath)) {
    try {
      const raw = fs.readFileSync(libraryPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AudioLibraryStore>;
      const validTracks = Array.isArray(parsed.tracks)
        ? parsed.tracks.filter(
            (t) =>
              t &&
              typeof t.id === 'string' &&
              /^[a-zA-Z0-9_-]{1,80}$/.test(t.id) &&
              fs.existsSync(path.join(tracksDir, `${t.id}.bin`)),
          )
        : [];
      const activeExists =
        typeof parsed.activeTrackId === 'string' &&
        validTracks.some((t) => t.id === parsed.activeTrackId);
      lib = {
        activeTrackId:
          parsed.activeTrackId === null
            ? null
            : activeExists
              ? (parsed.activeTrackId ?? null)
              : (validTracks[0]?.id ?? null),
        tracks: validTracks,
      };
    } catch {
      lib = {activeTrackId: null, tracks: []};
    }
  }

  // Migrate legacy single-track background-audio into music library if empty
  if (
    scope === 'music' &&
    lib.tracks.length === 0 &&
    fs.existsSync(AUDIO_META_PATH) &&
    fs.existsSync(AUDIO_FILE_PATH)
  ) {
    try {
      const legacy = JSON.parse(
        fs.readFileSync(AUDIO_META_PATH, 'utf-8'),
      ) as Partial<{
        name: string;
        mimeType: string;
        size: number;
        updatedAt: number;
      }>;
      if (legacy.name) {
        const id = `track_${legacy.updatedAt || Date.now()}`;
        const dest = path.join(tracksDir, `${id}.bin`);
        fs.copyFileSync(AUDIO_FILE_PATH, dest);
        lib = {
          activeTrackId: id,
          tracks: [
            {
              id,
              name: legacy.name,
              mimeType: legacy.mimeType || 'audio/mpeg',
              size: typeof legacy.size === 'number' ? legacy.size : 0,
              createdAt: legacy.updatedAt || Date.now(),
            },
          ],
        };
        saveAudioLibrary(lib, scope);
      }
    } catch {
      // Ignore legacy migration errors
    }
  }

  return lib;
}

function saveAudioLibrary(
  lib: AudioLibraryStore,
  scope: AudioScope = 'music',
): void {
  ensureAudioDirs();
  const {libraryPath} = getScopePaths(scope);
  fs.writeFileSync(libraryPath, JSON.stringify(lib, null, 2), 'utf-8');
}

function buildTrackUrl(id: string, scope: AudioScope): string {
  return scope === 'welcome'
    ? `/api/audio/file/${id}?scope=welcome`
    : `/api/audio/file/${id}`;
}

interface SchedulerSettings {
  enabled: boolean;
  notificationTime: string;
  birthdayTitle: string;
  birthdayMessage: string;
  anniversaryTitle: string;
  anniversaryWishes: string[];
}

interface SentRecord {
  sentAt: string;
  title: string;
  body: string;
  type: 'birthday' | 'anniversary' | 'test';
}

interface PushStore {
  vapidKeys: {
    publicKey: string;
    privateKey: string;
  };
  subscriptions: PushSubscription[];
  settings: SchedulerSettings;
  sentHistory: Record<string, SentRecord>;
  lastAnniversaryIndex: number;
}

const DEFAULT_WISHES = [
  'Happy Anniversary, My Love! ❤️',
  'Another month, another beautiful memory with you. 💗',
  'You are my favorite person forever. 🥰',
  'Every 23rd reminds me how lucky I am to have you. 💕',
  'Forever starts with you, my Anisha. 💍',
];

const DEFAULT_SETTINGS: SchedulerSettings = {
  enabled: true,
  notificationTime: '09:00',
  birthdayTitle: 'HAPPY BIRTHDAY ANISHA 🎂❤️',
  birthdayMessage:
    'Happy Birthday to the brightest light in my life, my sweet Anisha! 🎂💗✨',
  anniversaryTitle: 'Happy Anniversary, My Love! 💗',
  anniversaryWishes: DEFAULT_WISHES,
};

function ensureStore(): PushStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PushStore>;
      if (parsed.vapidKeys?.publicKey && parsed.vapidKeys?.privateKey) {
        return {
          vapidKeys: parsed.vapidKeys,
          subscriptions: Array.isArray(parsed.subscriptions)
            ? parsed.subscriptions
            : [],
          settings: {
            ...DEFAULT_SETTINGS,
            ...(parsed.settings || {}),
          },
          sentHistory: parsed.sentHistory || {},
          lastAnniversaryIndex:
            typeof parsed.lastAnniversaryIndex === 'number'
              ? parsed.lastAnniversaryIndex
              : -1,
        };
      }
    } catch {
      // Recreate store if corrupted
    }
  }

  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const vapidKeys =
    envPub && envPriv
      ? {publicKey: envPub, privateKey: envPriv}
      : webpush.generateVAPIDKeys();

  const initial: PushStore = {
    vapidKeys,
    subscriptions: [],
    settings: {...DEFAULT_SETTINGS},
    sentHistory: {},
    lastAnniversaryIndex: -1,
  };
  fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
  return initial;
}

function saveStore(store: PushStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

const store = ensureStore();
const vapidSubject =
  process.env.VAPID_SUBJECT?.trim() || 'mailto:anisha-gift@example.com';
webpush.setVapidDetails(
  vapidSubject,
  store.vapidKeys.publicKey,
  store.vapidKeys.privateKey,
);

const dhakaFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: DHAKA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function getDhakaParts() {
  const parts = dhakaFormatter.formatToParts(new Date());
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number.parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10) || 0;
  const rawHour = read('hour');
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: read('minute'),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

async function broadcastPush(
  payload: Record<string, unknown>,
  targetSubscription?: PushSubscription,
): Promise<{sent: number; removed: number; errors: string[]}> {
  const targets = targetSubscription
    ? [targetSubscription]
    : [...store.subscriptions];
  let sent = 0;
  let removed = 0;
  const errors: string[] = [];
  const deadEndpoints = new Set<string>();

  await Promise.all(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, JSON.stringify(payload));
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as {statusCode?: number}).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          deadEndpoints.add(sub.endpoint);
          removed += 1;
        } else {
          errors.push(err instanceof Error ? err.message : 'Push delivery failed');
        }
      }
    }),
  );

  if (deadEndpoints.size > 0) {
    store.subscriptions = store.subscriptions.filter(
      (s) => !deadEndpoints.has(s.endpoint),
    );
    saveStore(store);
  }

  return {sent, removed, errors};
}

async function runDhakaScheduleCheck(): Promise<void> {
  if (!store.settings.enabled || store.subscriptions.length === 0) return;

  const {year, month, day, hour, minute} = getDhakaParts();
  const [targetHourStr, targetMinStr] = store.settings.notificationTime.split(':');
  const targetHour = Number.parseInt(targetHourStr || '9', 10);
  const targetMin = Number.parseInt(targetMinStr || '0', 10);

  const isDue =
    hour > targetHour || (hour === targetHour && minute >= targetMin);
  if (!isDue) return;

  if (month === 2 && day === 10) {
    const key = `${year}-02-10-birthday`;
    if (!store.sentHistory[key]) {
      const title = store.settings.birthdayTitle || DEFAULT_SETTINGS.birthdayTitle;
      const body =
        store.settings.birthdayMessage || DEFAULT_SETTINGS.birthdayMessage;
      store.sentHistory[key] = {
        sentAt: new Date().toISOString(),
        title,
        body,
        type: 'birthday',
      };
      saveStore(store);
      await broadcastPush({
        title,
        body,
        icon: './heart-icon.svg',
        badge: './heart-icon.svg',
        tag: key,
        data: {url: './?special=birthday', type: 'birthday', key},
      });
    }
  }

  if (day === 23) {
    const key = `${year}-${pad2(month)}-23-anniversary`;
    if (!store.sentHistory[key]) {
      const pool =
        store.settings.anniversaryWishes.length > 0
          ? store.settings.anniversaryWishes
          : DEFAULT_WISHES;
      const candidates = pool
        .map((_, i) => i)
        .filter((i) => i !== store.lastAnniversaryIndex || pool.length === 1);
      const pickedIdx =
        candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
      store.lastAnniversaryIndex = pickedIdx;

      const title =
        store.settings.anniversaryTitle || DEFAULT_SETTINGS.anniversaryTitle;
      const body = pool[pickedIdx] || pool[0];
      store.sentHistory[key] = {
        sentAt: new Date().toISOString(),
        title,
        body,
        type: 'anniversary',
      };
      saveStore(store);
      await broadcastPush({
        title,
        body,
        icon: './heart-icon.svg',
        badge: './heart-icon.svg',
        tag: key,
        data: {url: './?special=anniversary', type: 'anniversary', key},
      });
    }
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (intentionally omit X-Frame-Options for AI Studio preview iframe)
  app.use((_req: Request, res: Response, next: express.NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=()',
    );
    next();
  });

  app.use('/api/auth', (_req: Request, res: Response, next: express.NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({limit: '4mb'}));

  // Real-time Server-Sent Events stream for instant cross-device updates
  app.get('/api/sync/stream', (req: Request, res: Response) => {
    if (syncClients.size >= MAX_SYNC_CLIENTS) {
      res.status(503).json({ok: false, error: 'Too many active listeners.'});
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    syncClients.add(res);
    const currentState = readAppState();
    res.write(
      `data: ${JSON.stringify({type: 'connected', ...getVersionSummary(currentState), ts: Date.now()})}\n\n`,
    );

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        syncClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      syncClients.delete(res);
    });
  });

  // Public version-control endpoint for automatic global update detection
  app.get('/api/sync/versions', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const state = readAppState();
    res.json({
      ok: true,
      ...getVersionSummary(state),
      lastSyncAt: state.updatedAt,
      connectedStreams: syncClients.size,
    });
  });

  // Non-PII device heartbeat endpoint (role is strictly verified server-side)
  app.post('/api/devices/heartbeat', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const rate = deviceHeartbeatLimiter.check(req);
    if (!rate.allowed) {
      res.status(429).json({ok: false, error: 'Too many heartbeats.'});
      return;
    }
    deviceHeartbeatLimiter.recordHit(req);

    const meta = sanitizeDeviceMeta(req);
    const isAuthAdmin = await hasAuthorizedAdmin(req);
    const state = readAppState();
    const rawBody = (req.body || {}) as Record<string, unknown>;
    const reportedSessionVersion = toNonNegInt(
      rawBody.sessionVersion,
      state.session_version,
    );
    const reportedAppVersion = toNonNegInt(rawBody.appVersion, state.version);
    const now = Date.now();

    const devices = readDevices();
    const idx = devices.findIndex((d) => d.deviceId === meta.deviceId);
    const record: DeviceRecord = {
      deviceId: meta.deviceId,
      label: meta.label,
      platform: meta.platform,
      role: isAuthAdmin ? 'admin' : 'viewer',
      sessionVersion: reportedSessionVersion,
      appVersion: reportedAppVersion,
      lastSeenAt: now,
      isOnline: rawBody.isOnline !== false,
    };
    if (idx >= 0) {
      devices[idx] = record;
    } else {
      devices.unshift(record);
    }
    saveDevices(devices);
    res.json({
      ok: true,
      deviceId: record.deviceId,
      role: record.role,
      versions: getVersionSummary(state),
    });
  });

  // Protected Admin Global Control Dashboard APIs
  app.get('/api/admin/devices', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await requireAuthorizedAdminAsync(req, res))) return;
    const now = Date.now();
    const allDevices = readDevices();
    const activeDevices = allDevices.filter(
      (d) => d.isOnline && now - d.lastSeenAt <= DEVICE_ACTIVE_WINDOW_MS,
    );
    const state = readAppState();
    res.json({
      ok: true,
      activeDevices,
      allDevices,
      activeSessions: listActiveAdminSessions(),
      versions: getVersionSummary(state),
      lastSyncAt: state.updatedAt,
      connectedStreams: syncClients.size,
    });
  });

  app.delete('/api/admin/devices/:deviceId', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await requireAuthorizedAdminAsync(req, res))) return;
    const deviceId = sanitizeDeviceId(req.params.deviceId);
    if (!deviceId) {
      res.status(400).json({ok: false, error: 'Invalid device ID.'});
      return;
    }
    const next = readDevices().filter((d) => d.deviceId !== deviceId);
    saveDevices(next);
    broadcastSyncEvent('devices');
    res.json({ok: true});
  });

  app.post('/api/admin/update-all-devices', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await requireAuthorizedAdminAsync(req, res))) return;
    const current = readAppState();
    const next: SharedAppState = {
      ...current,
      version: current.version + 1,
      app_config_version: current.app_config_version + 1,
      force_update_version: current.force_update_version + 1,
      forceRefreshVersion: (current.forceRefreshVersion ?? 0) + 1,
      updatedAt: Date.now(),
    };
    saveAppState(next);
    broadcastSyncEvent('control', {
      action: 'update-all',
      ...getVersionSummary(next),
    });
    res.json({ok: true, versions: getVersionSummary(next)});
  });

  app.post('/api/admin/clear-global-cache', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await requireAuthorizedAdminAsync(req, res))) return;
    const current = readAppState();
    const next: SharedAppState = {
      ...current,
      version: current.version + 1,
      clear_cache_version: current.clear_cache_version + 1,
      updatedAt: Date.now(),
    };
    saveAppState(next);
    broadcastSyncEvent('control', {
      action: 'clear-cache',
      ...getVersionSummary(next),
    });
    res.json({ok: true, versions: getVersionSummary(next)});
  });

  app.post('/api/admin/remove-old-content', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await requireAuthorizedAdminAsync(req, res))) return;
    const current = readAppState();
    const defaults = buildDefaultAppState();
    const resetDeletedPhotos = Boolean(req.body?.resetDeletedPhotos);
    const next: SharedAppState = {
      ...defaults,
      version: current.version + 1,
      app_config_version: current.app_config_version + 1,
      content_version: current.content_version + 1,
      global_reset_version: current.global_reset_version,
      session_version: current.session_version,
      clear_cache_version: current.clear_cache_version + 1,
      force_update_version: current.force_update_version + 1,
      content_reset_version: current.content_reset_version + 1,
      forceRefreshVersion: (current.forceRefreshVersion ?? 0) + 1,
      forceLockVersion: current.forceLockVersion ?? 0,
      deletedPhotoIds: resetDeletedPhotos ? [] : (current.deletedPhotoIds ?? []),
      updatedAt: Date.now(),
    };
    saveAppState(next);
    // Sync push scheduler defaults too
    if (next.specialDaysSettings) {
      store.settings = {
        ...store.settings,
        enabled: next.specialDaysSettings.notificationsEnabled,
        notificationTime: next.specialDaysSettings.notificationTime,
        birthdayTitle: next.specialDaysSettings.birthdayTitle,
        birthdayMessage: next.specialDaysSettings.birthdayMessage,
        anniversaryTitle: next.specialDaysSettings.anniversaryTitle,
        anniversaryWishes: next.specialDaysSettings.anniversaryWishes,
      };
      saveStore(store);
    }
    broadcastSyncEvent('state', {
      action: 'remove-old-content',
      state: next,
      ...getVersionSummary(next),
    });
    res.json({ok: true, state: next, versions: getVersionSummary(next)});
  });

  app.post('/api/admin/force-logout-all', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await requireAuthorizedAdminAsync(req, res))) return;
    const current = readAppState();
    const next: SharedAppState = {
      ...current,
      version: current.version + 1,
      session_version: current.session_version + 1,
      forceLockVersion: (current.forceLockVersion ?? 0) + 1,
      updatedAt: Date.now(),
    };
    saveAppState(next);
    const revokedSessions = revokeAllAdminSessions();
    const devices = readDevices().map((d) => ({
      ...d,
      role: 'viewer' as const,
    }));
    saveDevices(devices);
    broadcastSyncEvent('control', {
      action: 'force-logout-all',
      ...getVersionSummary(next),
    });
    res.json({
      ok: true,
      revokedSessions,
      versions: getVersionSummary(next),
    });
  });

  app.post('/api/admin/reset-all-devices', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await requireAuthorizedAdminAsync(req, res))) return;
    const resetContent = Boolean(req.body?.resetContent);
    const current = readAppState();
    const defaults = buildDefaultAppState();
    const nextBase: SharedAppState = resetContent ? defaults : current;
    const next: SharedAppState = {
      ...nextBase,
      version: current.version + 1,
      app_config_version: current.app_config_version + 1,
      content_version: resetContent
        ? current.content_version + 1
        : current.content_version,
      global_reset_version: current.global_reset_version + 1,
      session_version: current.session_version + 1,
      clear_cache_version: current.clear_cache_version + 1,
      force_update_version: current.force_update_version + 1,
      content_reset_version: resetContent
        ? current.content_reset_version + 1
        : current.content_reset_version,
      forceRefreshVersion: (current.forceRefreshVersion ?? 0) + 1,
      forceLockVersion: (current.forceLockVersion ?? 0) + 1,
      deletedPhotoIds: resetContent ? [] : (current.deletedPhotoIds ?? []),
      updatedAt: Date.now(),
    };
    saveAppState(next);
    if (resetContent && next.specialDaysSettings) {
      store.settings = {
        ...store.settings,
        enabled: next.specialDaysSettings.notificationsEnabled,
        notificationTime: next.specialDaysSettings.notificationTime,
        birthdayTitle: next.specialDaysSettings.birthdayTitle,
        birthdayMessage: next.specialDaysSettings.birthdayMessage,
        anniversaryTitle: next.specialDaysSettings.anniversaryTitle,
        anniversaryWishes: next.specialDaysSettings.anniversaryWishes,
      };
      saveStore(store);
    }
    const revokedSessions = revokeAllAdminSessions();
    const devices = readDevices().map((d) => ({
      ...d,
      role: 'viewer' as const,
      isOnline: false,
    }));
    saveDevices(devices);
    broadcastSyncEvent('reset', {
      action: 'reset-all-devices',
      resetContent,
      ...getVersionSummary(next),
    });
    res.json({
      ok: true,
      resetContent,
      revokedSessions,
      versions: getVersionSummary(next),
      state: next,
    });
  });

  // Public shared app config (excludes admin password hash and app PIN)
  app.get('/api/app-state', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ok: true, state: readAppState()});
  });

  // Admin-authenticated shared app state update (syncs to all connected devices)
  app.put('/api/app-state', async (req: Request, res: Response) => {
    if (!(await requireAuthorizedAdminAsync(req, res))) return;
    const body = (req.body || {}) as Partial<SharedAppState>;
    const current = readAppState();
    const configChanged = Boolean(
      body.homeConfig ||
        body.welcomeCelebrationConfig ||
        body.specialDaysSettings ||
        Array.isArray(body.deletedPhotoIds),
    );
    const contentChanged = Boolean(
      body.secretGiftConfig ||
        Array.isArray(body.questions) ||
        Array.isArray(body.loveLetters) ||
        Array.isArray(body.diaryPages),
    );
    const next: SharedAppState = {
      ...current,
      version: (current.version || 0) + 1,
      app_config_version:
        (current.app_config_version || 1) + (configChanged ? 1 : 0),
      content_version:
        (current.content_version || 1) + (contentChanged ? 1 : 0),
      updatedAt: Date.now(),
    };
    if (Array.isArray(body.deletedPhotoIds)) {
      next.deletedPhotoIds = Array.from(
        new Set(
          body.deletedPhotoIds.filter(
            (id): id is string =>
              typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id),
          ),
        ),
      ).slice(-200);
    }

    if (body.homeConfig && typeof body.homeConfig === 'object') {
      next.homeConfig = {
        eyebrow: clampString(body.homeConfig.eyebrow, 80, 'A special little place'),
        heading: clampString(body.homeConfig.heading, 120, 'WELLCOME ANISHA MADAM 💗'),
        subtitle: clampString(
          body.homeConfig.subtitle,
          500,
          'Every picture holds a memory, every little moment means the world. Welcome to our tiny corner of happiness.',
        ),
      };
    }

    if (
      body.welcomeCelebrationConfig &&
      typeof body.welcomeCelebrationConfig === 'object'
    ) {
      next.welcomeCelebrationConfig = {
        eyebrow: clampString(
          body.welcomeCelebrationConfig.eyebrow,
          100,
          'Secret Unlocked · I Love You Lokki',
        ),
        heading: clampString(
          body.welcomeCelebrationConfig.heading,
          120,
          'WELLCOME ANISHA MADAM 💗',
        ),
        subtitle: clampString(
          body.welcomeCelebrationConfig.subtitle,
          500,
          'Every picture holds a memory, every little moment means the world. Welcome to our tiny corner of happiness.',
        ),
        buttonLabel: clampString(
          body.welcomeCelebrationConfig.buttonLabel,
          60,
          'Enter Our World 💗',
        ),
      };
    }

    if (body.secretGiftConfig && typeof body.secretGiftConfig === 'object') {
      const rawGifts = Array.isArray(body.secretGiftConfig.gifts)
        ? body.secretGiftConfig.gifts.slice(0, 50)
        : [];
      const gifts = rawGifts.map((g, idx) => ({
        id: clampString(g?.id, 80, `gift-${idx + 1}`),
        title: clampString(g?.title, 120, `Surprise Gift ${idx + 1} 🎁`),
        teaser: clampString(g?.teaser, 240, 'A sweet little surprise waiting for you...'),
        message: clampString(g?.message, 2500, 'You are loved endlessly. 💗'),
      }));
      if (gifts.length > 0) {
        next.secretGiftConfig = {
          title: gifts[0].title,
          teaser: gifts[0].teaser,
          message: gifts[0].message,
          gifts,
        };
      }
    }

    if (Array.isArray(body.questions) && body.questions.length > 0) {
      next.questions = body.questions.slice(0, 40).map((q, idx) => ({
        id: idx,
        prompt: clampString(q?.prompt, 240, `Question ${idx + 1}`),
        yesLabel: clampString(q?.yesLabel, 60, 'Yes 💗'),
        noLabel: clampString(q?.noLabel, 60, 'No 🙈'),
        yesReply: clampString(q?.yesReply, 300, 'Yayy! Bubu & Dudu are happy! 💗'),
        noReply: clampString(q?.noReply, 300, 'Hmph! Try the sweet answer! 💢'),
      }));
    }

    if (body.specialDaysSettings && typeof body.specialDaysSettings === 'object') {
      const s = body.specialDaysSettings;
      const wishes = Array.isArray(s.anniversaryWishes)
        ? s.anniversaryWishes
            .map((w) => (typeof w === 'string' ? w.trim().slice(0, 300) : ''))
            .filter(Boolean)
            .slice(0, 120)
        : [];
      next.specialDaysSettings = {
        birthdayTitle: clampString(s.birthdayTitle, 120, DEFAULT_SETTINGS.birthdayTitle),
        birthdayMessage: clampString(s.birthdayMessage, 1500, DEFAULT_SETTINGS.birthdayMessage),
        anniversaryTitle: clampString(s.anniversaryTitle, 120, DEFAULT_SETTINGS.anniversaryTitle),
        anniversaryWishes: wishes.length > 0 ? wishes : DEFAULT_WISHES,
        notificationsEnabled:
          typeof s.notificationsEnabled === 'boolean' ? s.notificationsEnabled : true,
        notificationTime:
          typeof s.notificationTime === 'string' && /^\d{2}:\d{2}$/.test(s.notificationTime)
            ? s.notificationTime
            : '09:00',
      };
      // Mirror into push scheduler store so scheduled notifications stay in sync
      store.settings = {
        ...store.settings,
        enabled: next.specialDaysSettings.notificationsEnabled,
        notificationTime: next.specialDaysSettings.notificationTime,
        birthdayTitle: next.specialDaysSettings.birthdayTitle,
        birthdayMessage: next.specialDaysSettings.birthdayMessage,
        anniversaryTitle: next.specialDaysSettings.anniversaryTitle,
        anniversaryWishes: next.specialDaysSettings.anniversaryWishes,
      };
      saveStore(store);
    }

    if (Array.isArray(body.loveLetters) && body.loveLetters.length > 0) {
      next.loveLetters = body.loveLetters.slice(0, 100).map((l, idx) => ({
        id: clampString(l?.id, 80, `letter-${idx + 1}`),
        title: clampString(l?.title, 120, `Love Letter #${idx + 1}`),
        body: clampString(l?.body, 4000, 'A little note, written with love. 💗'),
        signature: clampString(l?.signature, 120, 'With lots of love, always ♡'),
      }));
    }

    if (Array.isArray(body.diaryPages) && body.diaryPages.length > 0) {
      next.diaryPages = body.diaryPages.slice(0, 500).map((p, idx) => ({
        id: clampString(p?.id, 80, `page-${idx + 1}`),
        pageNumber: idx + 1,
        title: typeof p?.title === 'string' ? p.title.slice(0, 160) : '',
        date: clampString(p?.date, 60, ''),
        content: typeof p?.content === 'string' ? p.content.slice(0, 20000) : '',
        updatedAt:
          typeof p?.updatedAt === 'number' && Number.isFinite(p.updatedAt)
            ? p.updatedAt
            : Date.now(),
      }));
    }

    saveAppState(next);
    broadcastSyncEvent('state', {version: next.version, state: next});
    res.json({ok: true, state: next});
  });

  // Server-backed PIN & Admin Auth endpoints
  app.get('/api/auth/admin/status', (_req: Request, res: Response) => {
    const secrets = readAppSecrets();
    res.json({ok: true, needsSetup: secrets === null});
  });

  app.post('/api/auth/admin/setup', (req: Request, res: Response) => {
    const existing = readAppSecrets();
    if (existing !== null) {
      res.status(409).json({ok: false, error: 'Admin is already configured.'});
      return;
    }
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';
    const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const pin = rawPin || getEffectiveAppPin();
    if (password.trim().length < 6) {
      res.status(400).json({
        ok: false,
        error: 'Admin password must be at least 6 characters.',
      });
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      res.status(400).json({
        ok: false,
        error: 'App unlock PIN must be exactly 4 digits.',
      });
      return;
    }
    saveAppSecrets({
      adminPassHash: hashAdminPassword(password),
      appPin: pin,
    });
    const token = issueAdminSession(sanitizeDeviceMeta(req));
    res.json({
      ok: true,
      token,
      sessionVersion: readAppState().session_version,
    });
  });

  app.post('/api/auth/admin/login', (req: Request, res: Response) => {
    const rate = adminLoginLimiter.check(req);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: `Too many failed attempts. Please wait ${Math.ceil(rate.retryAfterSeconds / 60)} min and try again.`,
      });
      return;
    }
    const candidate = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!candidate.trim() || candidate.length > 256) {
      res.status(400).json({ok: false, error: 'Password is required.'});
      return;
    }
    const secrets = readAppSecrets();
    if (!secrets) {
      res.status(409).json({
        ok: false,
        error: 'Admin setup is required first.',
        needsSetup: true,
      });
      return;
    }
    const check = verifyAdminPasswordHash(candidate, secrets.adminPassHash);
    if (!check.valid) {
      adminLoginLimiter.recordHit(req);
      res.status(401).json({ok: false, error: 'Wrong admin password.'});
      return;
    }
    adminLoginLimiter.reset(req);
    if (check.needsUpgrade) {
      secrets.adminPassHash = hashAdminPassword(candidate);
      saveAppSecrets(secrets);
    }
    const token = issueAdminSession(sanitizeDeviceMeta(req));
    res.json({
      ok: true,
      token,
      sessionVersion: readAppState().session_version,
    });
  });

  app.post('/api/auth/admin/logout', (req: Request, res: Response) => {
    const token = getBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ok: true});
  });

  app.post('/api/auth/verify-pin', (req: Request, res: Response) => {
    const rate = pinVerifyLimiter.check(req);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: `Too many wrong PIN attempts. Please wait ${Math.ceil(rate.retryAfterSeconds / 60)} min.`,
      });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^\d{4}$/.test(pin)) {
      pinVerifyLimiter.recordHit(req);
      res.json({ok: false});
      return;
    }
    const expectedPin = getEffectiveAppPin();
    const valid = timingSafeEqualHex(pin, expectedPin);
    if (!valid) {
      pinVerifyLimiter.recordHit(req);
      res.json({ok: false});
      return;
    }
    pinVerifyLimiter.reset(req);
    res.json({ok: true});
  });

  app.get('/api/auth/pin', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    res.json({ok: true, pin: getEffectiveAppPin()});
  });

  app.post('/api/auth/pin', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^\d{4}$/.test(pin)) {
      res.status(400).json({ok: false, error: 'App unlock PIN must be exactly 4 digits.'});
      return;
    }
    const secrets = readAppSecrets();
    if (!secrets) {
      res.status(409).json({ok: false, error: 'Admin setup required first.'});
      return;
    }
    secrets.appPin = pin;
    saveAppSecrets(secrets);
    broadcastSyncEvent('state', {pinChanged: true});
    res.json({ok: true});
  });

  app.post('/api/auth/admin-password', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const nextPassword =
      typeof req.body?.nextPassword === 'string' ? req.body.nextPassword : '';
    const secrets = readAppSecrets();
    if (!secrets) {
      res.status(409).json({ok: false, error: 'Admin setup required first.'});
      return;
    }
    const check = verifyAdminPasswordHash(currentPassword, secrets.adminPassHash);
    if (!check.valid) {
      res.status(400).json({ok: false, error: 'Current admin password is incorrect.'});
      return;
    }
    if (nextPassword.trim().length < 6 || nextPassword.length > 256) {
      res.status(400).json({
        ok: false,
        error: 'New password must be between 6 and 256 characters.',
      });
      return;
    }
    secrets.adminPassHash = hashAdminPassword(nextPassword);
    saveAppSecrets(secrets);
    revokeOtherAdminSessions(getBearerToken(req));
    res.json({ok: true});
  });

  app.get('/api/push/public-key', (_req: Request, res: Response) => {
    res.json({
      supported: true,
      publicKey: store.vapidKeys.publicKey,
    });
  });

  app.get('/api/push/status', (_req: Request, res: Response) => {
    res.json({
      supported: true,
      subscriberCount: store.subscriptions.length,
      enabled: store.settings.enabled,
      notificationTime: store.settings.notificationTime,
      sentCount: Object.keys(store.sentHistory).length,
    });
  });

  app.post('/api/push/subscribe', (req: Request, res: Response) => {
    const rate = pushSubscribeLimiter.check(req);
    if (!rate.allowed) {
      res.status(429).json({ok: false, error: 'Too many subscription requests.'});
      return;
    }
    pushSubscribeLimiter.recordHit(req);

    const body = req.body as {
      subscription?: PushSubscription;
      settings?: Partial<SchedulerSettings>;
    };
    const sub = body?.subscription;
    if (
      !sub ||
      !isSafePushEndpoint(sub.endpoint) ||
      typeof sub.keys?.p256dh !== 'string' ||
      sub.keys.p256dh.length < 16 ||
      sub.keys.p256dh.length > 256 ||
      typeof sub.keys?.auth !== 'string' ||
      sub.keys.auth.length < 8 ||
      sub.keys.auth.length > 128
    ) {
      res.status(400).json({ok: false, error: 'Invalid push subscription.'});
      return;
    }

    const sanitizedSub: PushSubscription = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
    };

    const existsIdx = store.subscriptions.findIndex(
      (s) => s.endpoint === sanitizedSub.endpoint,
    );
    if (existsIdx >= 0) {
      store.subscriptions[existsIdx] = sanitizedSub;
    } else {
      if (store.subscriptions.length >= MAX_PUSH_SUBSCRIPTIONS) {
        store.subscriptions.shift();
      }
      store.subscriptions.push(sanitizedSub);
    }

    // Only allow authenticated admins to update global scheduler settings
    if (body.settings && isValidAdminToken(getBearerToken(req))) {
      const next = body.settings;
      store.settings = {
        ...store.settings,
        ...(typeof next.enabled === 'boolean' ? {enabled: next.enabled} : {}),
        ...(typeof next.notificationTime === 'string' &&
        /^\d{2}:\d{2}$/.test(next.notificationTime)
          ? {notificationTime: next.notificationTime}
          : {}),
        ...(next.birthdayTitle
          ? {birthdayTitle: clampString(next.birthdayTitle, 120, store.settings.birthdayTitle)}
          : {}),
        ...(next.birthdayMessage
          ? {birthdayMessage: clampString(next.birthdayMessage, 1500, store.settings.birthdayMessage)}
          : {}),
        ...(next.anniversaryTitle
          ? {anniversaryTitle: clampString(next.anniversaryTitle, 120, store.settings.anniversaryTitle)}
          : {}),
        ...(Array.isArray(next.anniversaryWishes) && next.anniversaryWishes.length > 0
          ? {
              anniversaryWishes: next.anniversaryWishes
                .map((w) => (typeof w === 'string' ? w.trim().slice(0, 300) : ''))
                .filter(Boolean)
                .slice(0, 120),
            }
          : {}),
      };
    }

    saveStore(store);
    res.json({
      ok: true,
      subscriberCount: store.subscriptions.length,
    });
  });

  app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
    const {endpoint} = req.body as {endpoint?: string};
    if (typeof endpoint === 'string' && endpoint.length > 0 && endpoint.length <= 1000) {
      store.subscriptions = store.subscriptions.filter(
        (s) => s.endpoint !== endpoint,
      );
      saveStore(store);
    }
    res.json({ok: true, subscriberCount: store.subscriptions.length});
  });

  app.post('/api/push/settings', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const next = (req.body || {}) as Partial<SchedulerSettings>;
    const wishes = Array.isArray(next.anniversaryWishes)
      ? next.anniversaryWishes
          .map((w) => (typeof w === 'string' ? w.trim().slice(0, 300) : ''))
          .filter(Boolean)
          .slice(0, 120)
      : [];
    store.settings = {
      ...store.settings,
      ...(typeof next.enabled === 'boolean' ? {enabled: next.enabled} : {}),
      ...(typeof next.notificationTime === 'string' &&
      /^\d{2}:\d{2}$/.test(next.notificationTime)
        ? {notificationTime: next.notificationTime}
        : {}),
      ...(next.birthdayTitle
        ? {birthdayTitle: clampString(next.birthdayTitle, 120, store.settings.birthdayTitle)}
        : {}),
      ...(next.birthdayMessage
        ? {birthdayMessage: clampString(next.birthdayMessage, 1500, store.settings.birthdayMessage)}
        : {}),
      ...(next.anniversaryTitle
        ? {anniversaryTitle: clampString(next.anniversaryTitle, 120, store.settings.anniversaryTitle)}
        : {}),
      ...(wishes.length > 0 ? {anniversaryWishes: wishes} : {}),
    };
    saveStore(store);
    res.json({ok: true, settings: store.settings});
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const rate = pushTestLimiter.check(req);
    if (!rate.allowed) {
      res.status(429).json({ok: false, error: 'Too many test notifications. Please wait a bit.'});
      return;
    }
    pushTestLimiter.recordHit(req);

    const body = (req.body || {}) as {
      type?: 'birthday' | 'anniversary' | 'test';
      title?: string;
      message?: string;
      subscription?: PushSubscription;
    };

    let targetSub: PushSubscription | undefined;
    if (body.subscription) {
      if (
        !isSafePushEndpoint(body.subscription.endpoint) ||
        typeof body.subscription.keys?.p256dh !== 'string' ||
        typeof body.subscription.keys?.auth !== 'string'
      ) {
        res.status(400).json({ok: false, error: 'Invalid target subscription.'});
        return;
      }
      targetSub = {
        endpoint: body.subscription.endpoint,
        keys: {
          p256dh: body.subscription.keys.p256dh,
          auth: body.subscription.keys.auth,
        },
      };
    }

    const title = clampString(
      body.title,
      120,
      body.type === 'birthday'
        ? store.settings.birthdayTitle
        : body.type === 'anniversary'
          ? store.settings.anniversaryTitle
          : 'Love Notification Test 💗',
    );
    const message = clampString(
      body.message,
      500,
      body.type === 'birthday'
        ? store.settings.birthdayMessage
        : body.type === 'anniversary'
          ? store.settings.anniversaryWishes[0]
          : 'Web Push notifications are working for Anisha! 🌸',
    );

    const result = await broadcastPush(
      {
        title,
        body: message,
        icon: './heart-icon.svg',
        badge: './heart-icon.svg',
        tag: `anisha-test-${Date.now()}`,
        data: {
          url:
            body.type === 'birthday'
              ? './?special=birthday'
              : body.type === 'anniversary'
                ? './?special=anniversary'
                : './',
          type: body.type || 'test',
        },
      },
      targetSub,
    );

    res.json({ok: true, ...result});
  });

  app.get('/api/push/history', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const history = Object.entries(store.sentHistory)
      .map(([key, record]) => ({
        key,
        type: record.type,
        title: record.title,
        body: record.body,
        sentAt: record.sentAt,
      }))
      .sort(
        (a, b) =>
          new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime(),
      );
    res.json({ok: true, history});
  });

  app.delete('/api/push/history/:key', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const rawKey = req.params.key;
    const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    if (
      typeof key !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,120}$/.test(key)
    ) {
      res.status(400).json({ok: false, error: 'Invalid notification key.'});
      return;
    }

    let removed = false;
    if (Object.prototype.hasOwnProperty.call(store.sentHistory, key)) {
      delete store.sentHistory[key];
      saveStore(store);
      removed = true;
      broadcastSyncEvent('push-history');
    }
    res.json({
      ok: true,
      removed,
      sentCount: Object.keys(store.sentHistory).length,
    });
  });

  app.delete('/api/push/history', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    store.sentHistory = {};
    saveStore(store);
    broadcastSyncEvent('push-history');
    res.json({ok: true, sentCount: 0});
  });

  app.get('/api/audio', (req: Request, res: Response) => {
    const scope = resolveAudioScope(req.query.scope);
    const lib = readAudioLibrary(scope);
    const tracks = lib.tracks.map((t) => ({
      ...t,
      url: buildTrackUrl(t.id, scope),
    }));
    const active = tracks.find((t) => t.id === lib.activeTrackId) ?? null;

    res.json({
      ok: true,
      scope,
      hasAudio: tracks.length > 0,
      activeTrackId: lib.activeTrackId,
      tracks,
      ...(active
        ? {
            name: active.name,
            mimeType: active.mimeType,
            size: active.size,
            updatedAt: active.createdAt,
            url: active.url,
          }
        : {}),
    });
  });

  app.get('/api/audio/file/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid track ID.'});
      return;
    }

    const scope = resolveAudioScope(req.query.scope);
    const {tracksDir} = getScopePaths(scope);
    const lib = readAudioLibrary(scope);
    const meta = lib.tracks.find((t) => t.id === id);
    const filePath = safeResolveInDir(tracksDir, `${id}.bin`);
    if (!meta || !filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ok: false, error: 'Audio track not found.'});
      return;
    }
    res.setHeader('Content-Type', normalizeAudioMime(meta.mimeType) || 'audio/mpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.post(
    '/api/audio',
    express.raw({type: '*/*', limit: '50mb'}),
    (req: Request, res: Response) => {
      if (!requireAdminAuth(req, res)) return;
      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : null;
      if (!bodyBuffer || bodyBuffer.length === 0) {
        res.status(400).json({ok: false, error: 'Empty audio upload.'});
        return;
      }

      const scope = resolveAudioScope(
        req.header('x-audio-scope') || req.query.scope,
      );
      ensureAudioDirs();
      const {tracksDir} = getScopePaths(scope);
      const lib = readAudioLibrary(scope);

      const rawNameHeader = req.header('x-audio-name') || '';
      let decodedName = 'Our Song';
      try {
        decodedName =
          decodeURIComponent(rawNameHeader).replace(/\.[^/.]+$/, '').trim() ||
          'Our Song';
      } catch {
        decodedName = rawNameHeader.replace(/\.[^/.]+$/, '').trim() || 'Our Song';
      }

      const mimeType = normalizeAudioMime(
        req.header('x-audio-type') || req.header('content-type'),
      );
      if (!mimeType) {
        res.status(400).json({ok: false, error: 'Unsupported audio file type.'});
        return;
      }

      const requestedId = (req.header('x-audio-id') || '').trim();
      const id =
        requestedId && /^[a-zA-Z0-9_-]{1,80}$/.test(requestedId)
          ? requestedId
          : `track_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const existingIdx = lib.tracks.findIndex((t) => t.id === id);
      if (existingIdx < 0 && lib.tracks.length >= MAX_LIBRARY_ITEMS) {
        res.status(400).json({ok: false, error: 'Audio library limit reached.'});
        return;
      }

      const filePath = safeResolveInDir(tracksDir, `${id}.bin`);
      if (!filePath) {
        res.status(400).json({ok: false, error: 'Invalid track path.'});
        return;
      }

      const createdAt = Date.now();
      const trackMeta: StoredAudioTrackMeta = {
        id,
        name: decodedName.slice(0, 120),
        mimeType,
        size: bodyBuffer.length,
        createdAt,
      };

      fs.writeFileSync(filePath, bodyBuffer);

      if (existingIdx >= 0) {
        lib.tracks[existingIdx] = trackMeta;
      } else {
        lib.tracks.push(trackMeta);
      }
      lib.activeTrackId = id;
      saveAudioLibrary(lib, scope);
      broadcastSyncEvent('audio', {scope});

      const tracks = lib.tracks.map((t) => ({
        ...t,
        url: buildTrackUrl(t.id, scope),
      }));

      res.json({
        ok: true,
        scope,
        hasAudio: true,
        track: {...trackMeta, url: buildTrackUrl(id, scope)},
        activeTrackId: lib.activeTrackId,
        tracks,
      });
    },
  );

  app.post('/api/audio/active', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const {trackId, scope: bodyScope} = req.body as {
      trackId?: string | null;
      scope?: AudioScope;
    };
    const scope = resolveAudioScope(bodyScope || req.query.scope);
    const lib = readAudioLibrary(scope);
    if (trackId === null || trackId === undefined || trackId === '') {
      lib.activeTrackId = null;
    } else if (
      typeof trackId === 'string' &&
      lib.tracks.some((t) => t.id === trackId)
    ) {
      lib.activeTrackId = trackId;
    } else {
      res.status(404).json({ok: false, error: 'Track not found.'});
      return;
    }
    saveAudioLibrary(lib, scope);
    broadcastSyncEvent('audio', {scope});
    res.json({ok: true, scope, activeTrackId: lib.activeTrackId});
  });

  app.delete('/api/audio/:id', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid track ID.'});
      return;
    }

    const scope = resolveAudioScope(req.query.scope);
    const {tracksDir} = getScopePaths(scope);
    const lib = readAudioLibrary(scope);
    lib.tracks = lib.tracks.filter((t) => t.id !== id);
    const filePath = safeResolveInDir(tracksDir, `${id}.bin`);
    try {
      if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup errors
    }

    if (lib.activeTrackId === id) {
      lib.activeTrackId = lib.tracks[0]?.id ?? null;
    }
    saveAudioLibrary(lib, scope);
    broadcastSyncEvent('audio', {scope});
    res.json({
      ok: true,
      scope,
      activeTrackId: lib.activeTrackId,
      tracks: lib.tracks.map((t) => ({...t, url: buildTrackUrl(t.id, scope)})),
    });
  });

  app.delete('/api/audio', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const scope = resolveAudioScope(req.query.scope);
    const {tracksDir} = getScopePaths(scope);
    const lib = readAudioLibrary(scope);
    for (const t of lib.tracks) {
      const filePath = safeResolveInDir(tracksDir, `${t.id}.bin`);
      try {
        if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // Ignore
      }
    }
    saveAudioLibrary({activeTrackId: null, tracks: []}, scope);
    broadcastSyncEvent('audio', {scope});
    res.json({ok: true, scope, hasAudio: false, activeTrackId: null, tracks: []});
  });

  // ==================== PHOTO WITH MUSIC API ====================
  app.get('/api/photos', (_req: Request, res: Response) => {
    const lib = readPhotoLibrary();
    res.json({
      ok: true,
      photos: lib.photos.map(serializeServerPhoto),
    });
  });

  app.get('/api/photos/image/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid photo ID.'});
      return;
    }
    const lib = readPhotoLibrary();
    const meta = lib.photos.find((p) => p.id === id);
    const filePath = safeResolveInDir(PHOTO_FILES_DIR, `${id}.bin`);
    if (!meta || !filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ok: false, error: 'Photo not found.'});
      return;
    }
    res.setHeader('Content-Type', normalizeImageMime(meta.imageMimeType) || 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.get('/api/photos/audio/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid photo ID.'});
      return;
    }
    const lib = readPhotoLibrary();
    const meta = lib.photos.find((p) => p.id === id);
    const filePath = safeResolveInDir(PHOTO_AUDIO_DIR, `${id}.bin`);
    if (!meta || !meta.hasMusic || !filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ok: false, error: 'Attached photo song not found.'});
      return;
    }
    res.setHeader('Content-Type', normalizeAudioMime(meta.musicMimeType || undefined) || 'audio/mpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.post(
    '/api/photos/image/:id',
    express.raw({type: '*/*', limit: '25mb'}),
    (req: Request, res: Response) => {
      if (!requireAdminAuth(req, res)) return;
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
        res.status(400).json({ok: false, error: 'Invalid photo ID.'});
        return;
      }

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : null;
      if (!bodyBuffer || bodyBuffer.length === 0) {
        res.status(400).json({ok: false, error: 'Empty image upload.'});
        return;
      }

      const imageMimeType = normalizeImageMime(
        req.header('x-photo-mime') || req.header('content-type'),
      );
      if (!imageMimeType) {
        res.status(400).json({ok: false, error: 'Unsupported image file type.'});
        return;
      }

      ensureAudioDirs();
      const lib = readPhotoLibrary();
      const existingIdx = lib.photos.findIndex((p) => p.id === id);
      if (existingIdx < 0 && lib.photos.length >= MAX_LIBRARY_ITEMS) {
        res.status(400).json({ok: false, error: 'Photo library limit reached.'});
        return;
      }
      const existing = existingIdx >= 0 ? lib.photos[existingIdx] : null;

      const title = decodeHeaderValue(
        req.header('x-photo-title'),
        existing?.title || 'Sweet Memory',
      ).slice(0, 120);
      const caption = decodeHeaderValue(
        req.header('x-photo-caption'),
        existing?.caption || 'A sweet memory ♡',
      ).slice(0, 500);
      const createdRaw = Number(req.header('x-photo-created'));
      const createdAt =
        Number.isFinite(createdRaw) && createdRaw > 0
          ? createdRaw
          : existing?.createdAt || Date.now();

      const filePath = safeResolveInDir(PHOTO_FILES_DIR, `${id}.bin`);
      if (!filePath) {
        res.status(400).json({ok: false, error: 'Invalid photo path.'});
        return;
      }
      fs.writeFileSync(filePath, bodyBuffer);

      const nextMeta: StoredPhotoServerMeta = {
        id,
        title,
        caption,
        imageMimeType,
        imageSize: bodyBuffer.length,
        hasMusic: existing?.hasMusic ?? false,
        musicTitle: existing?.musicTitle ?? '',
        musicMimeType: existing?.musicMimeType ?? null,
        musicSize: existing?.musicSize ?? 0,
        createdAt,
      };

      if (existingIdx >= 0) {
        lib.photos[existingIdx] = nextMeta;
      } else {
        lib.photos.push(nextMeta);
      }
      savePhotoLibrary(lib);
      broadcastSyncEvent('photos');

      res.json({
        ok: true,
        photo: serializeServerPhoto(nextMeta),
      });
    },
  );

  app.post(
    '/api/photos/audio/:id',
    express.raw({type: '*/*', limit: '50mb'}),
    (req: Request, res: Response) => {
      if (!requireAdminAuth(req, res)) return;
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
        res.status(400).json({ok: false, error: 'Invalid photo ID.'});
        return;
      }

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : null;
      if (!bodyBuffer || bodyBuffer.length === 0) {
        res.status(400).json({ok: false, error: 'Empty audio upload.'});
        return;
      }

      const musicMimeType = normalizeAudioMime(
        req.header('x-music-mime') || req.header('content-type'),
      );
      if (!musicMimeType) {
        res.status(400).json({ok: false, error: 'Unsupported audio file type.'});
        return;
      }

      const lib = readPhotoLibrary();
      const idx = lib.photos.findIndex((p) => p.id === id);
      if (idx < 0) {
        res.status(404).json({ok: false, error: 'Photo record not found.'});
        return;
      }

      const musicTitle = decodeHeaderValue(
        req.header('x-music-title'),
        'Our Special Song',
      )
        .replace(/\.[^/.]+$/, '')
        .slice(0, 120);

      ensureAudioDirs();
      const filePath = safeResolveInDir(PHOTO_AUDIO_DIR, `${id}.bin`);
      if (!filePath) {
        res.status(400).json({ok: false, error: 'Invalid audio path.'});
        return;
      }
      fs.writeFileSync(filePath, bodyBuffer);

      lib.photos[idx] = {
        ...lib.photos[idx],
        hasMusic: true,
        musicTitle: musicTitle || 'Our Special Song',
        musicMimeType,
        musicSize: bodyBuffer.length,
      };
      savePhotoLibrary(lib);
      broadcastSyncEvent('photos');

      res.json({
        ok: true,
        photo: serializeServerPhoto(lib.photos[idx]),
      });
    },
  );

  app.patch('/api/photos/:id', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid photo ID.'});
      return;
    }

    const lib = readPhotoLibrary();
    const idx = lib.photos.findIndex((p) => p.id === id);
    if (idx < 0) {
      res.status(404).json({ok: false, error: 'Photo not found.'});
      return;
    }

    const body = (req.body || {}) as {
      title?: string;
      caption?: string;
      musicTitle?: string;
    };
    const existing = lib.photos[idx];
    lib.photos[idx] = {
      ...existing,
      title:
        typeof body.title === 'string'
          ? body.title.trim().slice(0, 120) || existing.title
          : existing.title,
      caption:
        typeof body.caption === 'string'
          ? body.caption.trim().slice(0, 500) || 'A sweet memory ♡'
          : existing.caption,
      musicTitle:
        typeof body.musicTitle === 'string' && existing.hasMusic
          ? body.musicTitle.trim().slice(0, 120) || existing.musicTitle
          : existing.musicTitle,
    };
    savePhotoLibrary(lib);
    broadcastSyncEvent('photos');

    res.json({ok: true, photo: serializeServerPhoto(lib.photos[idx])});
  });

  app.delete('/api/photos/audio/:id', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid photo ID.'});
      return;
    }

    const lib = readPhotoLibrary();
    const idx = lib.photos.findIndex((p) => p.id === id);
    const audioPath = safeResolveInDir(PHOTO_AUDIO_DIR, `${id}.bin`);
    try {
      if (audioPath && fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
    } catch {
      // Ignore cleanup errors
    }

    if (idx >= 0) {
      lib.photos[idx] = {
        ...lib.photos[idx],
        hasMusic: false,
        musicTitle: '',
        musicMimeType: null,
        musicSize: 0,
      };
      savePhotoLibrary(lib);
      broadcastSyncEvent('photos');
      res.json({ok: true, photo: serializeServerPhoto(lib.photos[idx])});
      return;
    }
    res.json({ok: true});
  });

  app.delete('/api/photos/:id', async (req: Request, res: Response) => {
    const authorized = await hasAuthorizedAdmin(req);
    if (!authorized) {
      res.status(401).json({ok: false, error: 'Admin login required.'});
      return;
    }
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid photo ID.'});
      return;
    }

    const lib = readPhotoLibrary();
    lib.photos = lib.photos.filter((p) => p.id !== id);
    savePhotoLibrary(lib);
    broadcastSyncEvent('photos');

    for (const filePath of [
      safeResolveInDir(PHOTO_FILES_DIR, `${id}.bin`),
      safeResolveInDir(PHOTO_AUDIO_DIR, `${id}.bin`),
    ]) {
      try {
        if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // Ignore cleanup errors
      }
    }

    res.json({ok: true});
  });

  // ==================== CHUNKED UPLOAD FALLBACK (FOR LARGE FILES) ====================
  app.post(
    '/api/upload/chunk',
    express.raw({type: '*/*', limit: '16mb'}),
    (req: Request, res: Response) => {
      if (!requireAdminAuth(req, res)) return;
      const uploadId = (req.header('x-upload-id') || '').trim();
      const chunkIdx = Number(req.header('x-chunk-index'));
      if (
        !/^[a-zA-Z0-9_-]{4,80}$/.test(uploadId) ||
        !Number.isInteger(chunkIdx) ||
        chunkIdx < 0 ||
        chunkIdx > 20
      ) {
        res.status(400).json({ok: false, error: 'Invalid upload chunk metadata.'});
        return;
      }

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : null;
      if (!bodyBuffer || bodyBuffer.length === 0) {
        res.status(400).json({ok: false, error: 'Empty chunk payload.'});
        return;
      }

      ensureAudioDirs();
      const chunkDir = safeResolveInDir(TMP_CHUNKS_DIR, uploadId);
      if (!chunkDir) {
        res.status(400).json({ok: false, error: 'Invalid upload ID.'});
        return;
      }
      if (!fs.existsSync(chunkDir)) {
        fs.mkdirSync(chunkDir, {recursive: true});
      }
      const partPath = safeResolveInDir(chunkDir, `${chunkIdx}.part`);
      if (!partPath) {
        res.status(400).json({ok: false, error: 'Invalid chunk path.'});
        return;
      }
      fs.writeFileSync(partPath, bodyBuffer);
      res.json({ok: true, chunkIdx, bytes: bodyBuffer.length});
    },
  );

  app.post('/api/upload/commit', (req: Request, res: Response) => {
    if (!requireAdminAuth(req, res)) return;
    const body = (req.body || {}) as {
      uploadId?: string;
      totalChunks?: number;
      target?: 'photo-image' | 'photo-audio' | 'library-audio';
      id?: string;
      scope?: AudioScope;
      name?: string;
      title?: string;
      caption?: string;
      musicTitle?: string;
      mimeType?: string;
      createdAt?: number;
    };

    const uploadId = (body.uploadId || '').trim();
    const id = (body.id || '').trim();
    const totalChunks = Number(body.totalChunks);
    if (
      !/^[a-zA-Z0-9_-]{4,80}$/.test(uploadId) ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(id) ||
      !Number.isInteger(totalChunks) ||
      totalChunks < 1 ||
      totalChunks > 20
    ) {
      res.status(400).json({ok: false, error: 'Invalid chunk commit request.'});
      return;
    }

    ensureAudioDirs();
    const chunkDir = safeResolveInDir(TMP_CHUNKS_DIR, uploadId);
    if (!chunkDir) {
      res.status(400).json({ok: false, error: 'Invalid upload path.'});
      return;
    }

    let fullBuffer: Buffer;
    try {
      const buffers: Buffer[] = [];
      let totalBytes = 0;
      const maxAllowed =
        body.target === 'photo-image'
          ? MAX_IMAGE_UPLOAD_BYTES
          : MAX_AUDIO_UPLOAD_BYTES;
      for (let i = 0; i < totalChunks; i++) {
        const partPath = safeResolveInDir(chunkDir, `${i}.part`);
        if (!partPath || !fs.existsSync(partPath)) {
          res.status(400).json({ok: false, error: `Missing upload chunk ${i}.`});
          return;
        }
        const chunk = fs.readFileSync(partPath);
        totalBytes += chunk.length;
        if (totalBytes > maxAllowed) {
          res.status(413).json({ok: false, error: 'Combined upload exceeds size limit.'});
          return;
        }
        buffers.push(chunk);
      }
      fullBuffer = Buffer.concat(buffers);
    } finally {
      try {
        fs.rmSync(chunkDir, {recursive: true, force: true});
      } catch {
        // Ignore temp cleanup errors
      }
    }

    if (fullBuffer.length === 0) {
      res.status(400).json({ok: false, error: 'Combined upload is empty.'});
      return;
    }

    if (body.target === 'library-audio') {
      const mimeType = normalizeAudioMime(body.mimeType);
      if (!mimeType) {
        res.status(400).json({ok: false, error: 'Unsupported audio file type.'});
        return;
      }
      const scope = resolveAudioScope(body.scope);
      const {tracksDir} = getScopePaths(scope);
      const lib = readAudioLibrary(scope);
      const existingIdx = lib.tracks.findIndex((t) => t.id === id);
      if (existingIdx < 0 && lib.tracks.length >= MAX_LIBRARY_ITEMS) {
        res.status(400).json({ok: false, error: 'Audio library limit reached.'});
        return;
      }
      const filePath = safeResolveInDir(tracksDir, `${id}.bin`);
      if (!filePath) {
        res.status(400).json({ok: false, error: 'Invalid track path.'});
        return;
      }
      const cleanName =
        (body.name || 'Our Song').replace(/\.[^/.]+$/, '').trim() || 'Our Song';
      const trackMeta: StoredAudioTrackMeta = {
        id,
        name: cleanName.slice(0, 120),
        mimeType,
        size: fullBuffer.length,
        createdAt: Date.now(),
      };
      fs.writeFileSync(filePath, fullBuffer);
      if (existingIdx >= 0) {
        lib.tracks[existingIdx] = trackMeta;
      } else {
        lib.tracks.push(trackMeta);
      }
      lib.activeTrackId = id;
      saveAudioLibrary(lib, scope);
      broadcastSyncEvent('audio', {scope});
      res.json({
        ok: true,
        scope,
        hasAudio: true,
        track: {...trackMeta, url: buildTrackUrl(id, scope)},
        activeTrackId: lib.activeTrackId,
      });
      return;
    }

    if (body.target === 'photo-image') {
      const imageMimeType = normalizeImageMime(body.mimeType);
      if (!imageMimeType) {
        res.status(400).json({ok: false, error: 'Unsupported image file type.'});
        return;
      }
      const lib = readPhotoLibrary();
      const existingIdx = lib.photos.findIndex((p) => p.id === id);
      if (existingIdx < 0 && lib.photos.length >= MAX_LIBRARY_ITEMS) {
        res.status(400).json({ok: false, error: 'Photo library limit reached.'});
        return;
      }
      const filePath = safeResolveInDir(PHOTO_FILES_DIR, `${id}.bin`);
      if (!filePath) {
        res.status(400).json({ok: false, error: 'Invalid photo path.'});
        return;
      }
      const existing = existingIdx >= 0 ? lib.photos[existingIdx] : null;
      const title =
        (body.title || existing?.title || 'Sweet Memory').trim().slice(0, 120) ||
        'Sweet Memory';
      const caption =
        (body.caption || existing?.caption || 'A sweet memory ♡')
          .trim()
          .slice(0, 500) || 'A sweet memory ♡';
      const createdAt =
        typeof body.createdAt === 'number' &&
        Number.isFinite(body.createdAt) &&
        body.createdAt > 0
          ? body.createdAt
          : existing?.createdAt || Date.now();

      fs.writeFileSync(filePath, fullBuffer);
      const nextMeta: StoredPhotoServerMeta = {
        id,
        title,
        caption,
        imageMimeType,
        imageSize: fullBuffer.length,
        hasMusic: existing?.hasMusic ?? false,
        musicTitle: existing?.musicTitle ?? '',
        musicMimeType: existing?.musicMimeType ?? null,
        musicSize: existing?.musicSize ?? 0,
        createdAt,
      };
      if (existingIdx >= 0) {
        lib.photos[existingIdx] = nextMeta;
      } else {
        lib.photos.push(nextMeta);
      }
      savePhotoLibrary(lib);
      broadcastSyncEvent('photos');
      res.json({ok: true, photo: serializeServerPhoto(nextMeta)});
      return;
    }

    if (body.target === 'photo-audio') {
      const musicMimeType = normalizeAudioMime(body.mimeType);
      if (!musicMimeType) {
        res.status(400).json({ok: false, error: 'Unsupported audio file type.'});
        return;
      }
      const lib = readPhotoLibrary();
      const idx = lib.photos.findIndex((p) => p.id === id);
      if (idx < 0) {
        res.status(404).json({ok: false, error: 'Photo record not found.'});
        return;
      }
      const filePath = safeResolveInDir(PHOTO_AUDIO_DIR, `${id}.bin`);
      if (!filePath) {
        res.status(400).json({ok: false, error: 'Invalid audio path.'});
        return;
      }
      const musicTitle =
        (body.musicTitle || 'Our Special Song')
          .replace(/\.[^/.]+$/, '')
          .trim()
          .slice(0, 120) || 'Our Special Song';
      fs.writeFileSync(filePath, fullBuffer);
      lib.photos[idx] = {
        ...lib.photos[idx],
        hasMusic: true,
        musicTitle,
        musicMimeType,
        musicSize: fullBuffer.length,
      };
      savePhotoLibrary(lib);
      broadcastSyncEvent('photos');
      res.json({ok: true, photo: serializeServerPhoto(lib.photos[idx])});
      return;
    }

    res.status(400).json({ok: false, error: 'Unsupported upload target.'});
  });

  app.use(
    (
      err: unknown,
      req: Request,
      res: Response,
      next: express.NextFunction,
    ) => {
      if (!req.path.startsWith('/api/')) {
        next(err);
        return;
      }
      const errObj = err as {status?: number; type?: string};
      const status =
        typeof errObj?.status === 'number' && errObj.status >= 400
          ? errObj.status
          : errObj?.type === 'entity.too.large'
            ? 413
            : 500;
      res.status(status).json({
        ok: false,
        error:
          status === 413
            ? 'File is too large.'
            : status >= 500
              ? 'Unexpected server error.'
              : 'Invalid request.',
      });
    },
  );

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-vite-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('/vite/dist/client/client.mjs')) {
              return {
                code: code
                  .replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* Vite HMR WebSocket disabled in middlewareMode */',
                  )
                  .replace(
                    'else throw new SendBeforeConnectError("send was called before connect");',
                    'else return;',
                  )
                  .replace(
                    'else throw new SendBeforeConnectError("invoke was called before connect");',
                    'else return;',
                  )
                  .replace(
                    'wsTransport.send(data);',
                    '/* Vite HMR WebSocket send disabled in middlewareMode */',
                  ),
                map: null,
              };
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  ensureAudioDirs();
  seedDefaultPhotosIfNeeded();
  try {
    const cutoffMs = Date.now() - 60 * 60 * 1000;
    for (const entry of fs.readdirSync(TMP_CHUNKS_DIR)) {
      const fullPath = path.join(TMP_CHUNKS_DIR, entry);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs < cutoffMs) {
        fs.rmSync(fullPath, {recursive: true, force: true});
      }
    }
  } catch {
    // Ignore temp chunk sweep errors
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Surprice Gift server running on http://0.0.0.0:${PORT}`);
  });

  // Real Asia/Dhaka scheduler checking every 30s
  setInterval(() => {
    void runDhakaScheduleCheck();
  }, 30_000);
  void runDhakaScheduleCheck();
}

void startServer();
