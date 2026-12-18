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
  app.use(express.json({limit: '1mb'}));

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
    const body = req.body as {
      subscription?: PushSubscription;
      settings?: Partial<SchedulerSettings>;
    };
    const sub = body?.subscription;
    if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      res.status(400).json({ok: false, error: 'Invalid push subscription.'});
      return;
    }

    const existsIdx = store.subscriptions.findIndex(
      (s) => s.endpoint === sub.endpoint,
    );
    if (existsIdx >= 0) {
      store.subscriptions[existsIdx] = sub;
    } else {
      store.subscriptions.push(sub);
    }

    if (body.settings) {
      store.settings = {
        ...store.settings,
        ...body.settings,
        anniversaryWishes:
          Array.isArray(body.settings.anniversaryWishes) &&
          body.settings.anniversaryWishes.length > 0
            ? body.settings.anniversaryWishes
            : store.settings.anniversaryWishes,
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
    if (endpoint) {
      store.subscriptions = store.subscriptions.filter(
        (s) => s.endpoint !== endpoint,
      );
      saveStore(store);
    }
    res.json({ok: true, subscriberCount: store.subscriptions.length});
  });

  app.post('/api/push/settings', (req: Request, res: Response) => {
    const next = req.body as Partial<SchedulerSettings>;
    store.settings = {
      ...store.settings,
      ...(typeof next.enabled === 'boolean' ? {enabled: next.enabled} : {}),
      ...(next.notificationTime
        ? {notificationTime: next.notificationTime}
        : {}),
      ...(next.birthdayTitle ? {birthdayTitle: next.birthdayTitle} : {}),
      ...(next.birthdayMessage ? {birthdayMessage: next.birthdayMessage} : {}),
      ...(next.anniversaryTitle
        ? {anniversaryTitle: next.anniversaryTitle}
        : {}),
      ...(Array.isArray(next.anniversaryWishes) &&
      next.anniversaryWishes.length > 0
        ? {anniversaryWishes: next.anniversaryWishes}
        : {}),
    };
    saveStore(store);
    res.json({ok: true, settings: store.settings});
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    const body = req.body as {
      type?: 'birthday' | 'anniversary' | 'test';
      title?: string;
      message?: string;
      subscription?: PushSubscription;
    };

    const title =
      body.title ||
      (body.type === 'birthday'
        ? store.settings.birthdayTitle
        : body.type === 'anniversary'
          ? store.settings.anniversaryTitle
          : "Love Notification Test 💗");
    const message =
      body.message ||
      (body.type === 'birthday'
        ? store.settings.birthdayMessage
        : body.type === 'anniversary'
          ? store.settings.anniversaryWishes[0]
          : 'Web Push notifications are working for Anisha! 🌸');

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
      body.subscription,
    );

    res.json({ok: true, ...result});
  });

  app.get('/api/push/history', (_req: Request, res: Response) => {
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
    }
    res.json({
      ok: true,
      removed,
      sentCount: Object.keys(store.sentHistory).length,
    });
  });

  app.delete('/api/push/history', (_req: Request, res: Response) => {
    store.sentHistory = {};
    saveStore(store);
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
    const filePath = path.join(tracksDir, `${id}.bin`);
    if (!meta || !fs.existsSync(filePath)) {
      res.status(404).json({ok: false, error: 'Audio track not found.'});
      return;
    }
    res.setHeader('Content-Type', meta.mimeType || 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.post(
    '/api/audio',
    express.raw({type: '*/*', limit: '50mb'}),
    (req: Request, res: Response) => {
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

      const mimeType =
        (req.header('x-audio-type') || req.header('content-type') || '').trim() ||
        'audio/mpeg';

      const requestedId = (req.header('x-audio-id') || '').trim();
      const id =
        requestedId && /^[a-zA-Z0-9_-]{1,80}$/.test(requestedId)
          ? requestedId
          : `track_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const createdAt = Date.now();
      const trackMeta: StoredAudioTrackMeta = {
        id,
        name: decodedName.slice(0, 120),
        mimeType,
        size: bodyBuffer.length,
        createdAt,
      };

      const filePath = path.join(tracksDir, `${id}.bin`);
      fs.writeFileSync(filePath, bodyBuffer);

      const existingIdx = lib.tracks.findIndex((t) => t.id === id);
      if (existingIdx >= 0) {
        lib.tracks[existingIdx] = trackMeta;
      } else {
        lib.tracks.push(trackMeta);
      }
      lib.activeTrackId = id;
      saveAudioLibrary(lib, scope);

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
    res.json({ok: true, scope, activeTrackId: lib.activeTrackId});
  });

  app.delete('/api/audio/:id', (req: Request, res: Response) => {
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
    const filePath = path.join(tracksDir, `${id}.bin`);
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup errors
    }

    if (lib.activeTrackId === id) {
      lib.activeTrackId = lib.tracks[0]?.id ?? null;
    }
    saveAudioLibrary(lib, scope);
    res.json({
      ok: true,
      scope,
      activeTrackId: lib.activeTrackId,
      tracks: lib.tracks.map((t) => ({...t, url: buildTrackUrl(t.id, scope)})),
    });
  });

  app.delete('/api/audio', (req: Request, res: Response) => {
    const scope = resolveAudioScope(req.query.scope);
    const {tracksDir} = getScopePaths(scope);
    const lib = readAudioLibrary(scope);
    for (const t of lib.tracks) {
      const filePath = path.join(tracksDir, `${t.id}.bin`);
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // Ignore
      }
    }
    saveAudioLibrary({activeTrackId: null, tracks: []}, scope);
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
    const filePath = path.join(PHOTO_FILES_DIR, `${id}.bin`);
    if (!meta || !fs.existsSync(filePath)) {
      res.status(404).json({ok: false, error: 'Photo not found.'});
      return;
    }
    res.setHeader('Content-Type', meta.imageMimeType || 'image/jpeg');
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
    const filePath = path.join(PHOTO_AUDIO_DIR, `${id}.bin`);
    if (!meta || !meta.hasMusic || !fs.existsSync(filePath)) {
      res.status(404).json({ok: false, error: 'Attached photo song not found.'});
      return;
    }
    res.setHeader('Content-Type', meta.musicMimeType || 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.post(
    '/api/photos/image/:id',
    express.raw({type: '*/*', limit: '25mb'}),
    (req: Request, res: Response) => {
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

      ensureAudioDirs();
      const lib = readPhotoLibrary();
      const existingIdx = lib.photos.findIndex((p) => p.id === id);
      const existing = existingIdx >= 0 ? lib.photos[existingIdx] : null;

      const title = decodeHeaderValue(
        req.header('x-photo-title'),
        existing?.title || 'Sweet Memory',
      ).slice(0, 120);
      const caption = decodeHeaderValue(
        req.header('x-photo-caption'),
        existing?.caption || 'A sweet memory ♡',
      ).slice(0, 500);
      const imageMimeType =
        (
          req.header('x-photo-mime') ||
          req.header('content-type') ||
          ''
        ).trim() || 'image/jpeg';
      const createdRaw = Number(req.header('x-photo-created'));
      const createdAt =
        Number.isFinite(createdRaw) && createdRaw > 0
          ? createdRaw
          : existing?.createdAt || Date.now();

      const filePath = path.join(PHOTO_FILES_DIR, `${id}.bin`);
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
      const musicMimeType =
        (
          req.header('x-music-mime') ||
          req.header('content-type') ||
          ''
        ).trim() || 'audio/mpeg';

      ensureAudioDirs();
      const filePath = path.join(PHOTO_AUDIO_DIR, `${id}.bin`);
      fs.writeFileSync(filePath, bodyBuffer);

      lib.photos[idx] = {
        ...lib.photos[idx],
        hasMusic: true,
        musicTitle: musicTitle || 'Our Special Song',
        musicMimeType,
        musicSize: bodyBuffer.length,
      };
      savePhotoLibrary(lib);

      res.json({
        ok: true,
        photo: serializeServerPhoto(lib.photos[idx]),
      });
    },
  );

  app.patch('/api/photos/:id', (req: Request, res: Response) => {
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

    const body = req.body as {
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

    res.json({ok: true, photo: serializeServerPhoto(lib.photos[idx])});
  });

  app.delete('/api/photos/audio/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid photo ID.'});
      return;
    }

    const lib = readPhotoLibrary();
    const idx = lib.photos.findIndex((p) => p.id === id);
    const audioPath = path.join(PHOTO_AUDIO_DIR, `${id}.bin`);
    try {
      if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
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
      res.json({ok: true, photo: serializeServerPhoto(lib.photos[idx])});
      return;
    }
    res.json({ok: true});
  });

  app.delete('/api/photos/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      res.status(400).json({ok: false, error: 'Invalid photo ID.'});
      return;
    }

    const lib = readPhotoLibrary();
    lib.photos = lib.photos.filter((p) => p.id !== id);
    savePhotoLibrary(lib);

    for (const filePath of [
      path.join(PHOTO_FILES_DIR, `${id}.bin`),
      path.join(PHOTO_AUDIO_DIR, `${id}.bin`),
    ]) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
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
      const uploadId = (req.header('x-upload-id') || '').trim();
      const chunkIdx = Number(req.header('x-chunk-index'));
      if (
        !/^[a-zA-Z0-9_-]{4,80}$/.test(uploadId) ||
        !Number.isInteger(chunkIdx) ||
        chunkIdx < 0 ||
        chunkIdx > 200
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
      const chunkDir = path.join(TMP_CHUNKS_DIR, uploadId);
      if (!fs.existsSync(chunkDir)) {
        fs.mkdirSync(chunkDir, {recursive: true});
      }
      fs.writeFileSync(path.join(chunkDir, `${chunkIdx}.part`), bodyBuffer);
      res.json({ok: true, chunkIdx, bytes: bodyBuffer.length});
    },
  );

  app.post('/api/upload/commit', (req: Request, res: Response) => {
    const body = req.body as {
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
      totalChunks > 200
    ) {
      res.status(400).json({ok: false, error: 'Invalid chunk commit request.'});
      return;
    }

    ensureAudioDirs();
    const chunkDir = path.join(TMP_CHUNKS_DIR, uploadId);
    const buffers: Buffer[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const partPath = path.join(chunkDir, `${i}.part`);
      if (!fs.existsSync(partPath)) {
        res.status(400).json({ok: false, error: `Missing upload chunk ${i}.`});
        return;
      }
      buffers.push(fs.readFileSync(partPath));
    }

    const fullBuffer = Buffer.concat(buffers);
    try {
      fs.rmSync(chunkDir, {recursive: true, force: true});
    } catch {
      // Ignore temp cleanup errors
    }

    if (fullBuffer.length === 0) {
      res.status(400).json({ok: false, error: 'Combined upload is empty.'});
      return;
    }

    if (body.target === 'library-audio') {
      const scope = resolveAudioScope(body.scope);
      const {tracksDir} = getScopePaths(scope);
      const lib = readAudioLibrary(scope);
      const cleanName =
        (body.name || 'Our Song').replace(/\.[^/.]+$/, '').trim() || 'Our Song';
      const mimeType = (body.mimeType || '').trim() || 'audio/mpeg';
      const trackMeta: StoredAudioTrackMeta = {
        id,
        name: cleanName.slice(0, 120),
        mimeType,
        size: fullBuffer.length,
        createdAt: Date.now(),
      };
      fs.writeFileSync(path.join(tracksDir, `${id}.bin`), fullBuffer);
      const existingIdx = lib.tracks.findIndex((t) => t.id === id);
      if (existingIdx >= 0) {
        lib.tracks[existingIdx] = trackMeta;
      } else {
        lib.tracks.push(trackMeta);
      }
      lib.activeTrackId = id;
      saveAudioLibrary(lib, scope);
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
      const lib = readPhotoLibrary();
      const existingIdx = lib.photos.findIndex((p) => p.id === id);
      const existing = existingIdx >= 0 ? lib.photos[existingIdx] : null;
      const title =
        (body.title || existing?.title || 'Sweet Memory').trim().slice(0, 120) ||
        'Sweet Memory';
      const caption =
        (body.caption || existing?.caption || 'A sweet memory ♡')
          .trim()
          .slice(0, 500) || 'A sweet memory ♡';
      const imageMimeType = (body.mimeType || '').trim() || 'image/jpeg';
      const createdAt =
        typeof body.createdAt === 'number' &&
        Number.isFinite(body.createdAt) &&
        body.createdAt > 0
          ? body.createdAt
          : existing?.createdAt || Date.now();

      fs.writeFileSync(path.join(PHOTO_FILES_DIR, `${id}.bin`), fullBuffer);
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
      res.json({ok: true, photo: serializeServerPhoto(nextMeta)});
      return;
    }

    if (body.target === 'photo-audio') {
      const lib = readPhotoLibrary();
      const idx = lib.photos.findIndex((p) => p.id === id);
      if (idx < 0) {
        res.status(404).json({ok: false, error: 'Photo record not found.'});
        return;
      }
      const musicTitle =
        (body.musicTitle || 'Our Special Song')
          .replace(/\.[^/.]+$/, '')
          .trim()
          .slice(0, 120) || 'Our Special Song';
      const musicMimeType = (body.mimeType || '').trim() || 'audio/mpeg';
      fs.writeFileSync(path.join(PHOTO_AUDIO_DIR, `${id}.bin`), fullBuffer);
      lib.photos[idx] = {
        ...lib.photos[idx],
        hasMusic: true,
        musicTitle,
        musicMimeType,
        musicSize: fullBuffer.length,
      };
      savePhotoLibrary(lib);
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
      const errObj = err as {status?: number; type?: string; message?: string};
      const status =
        typeof errObj?.status === 'number' && errObj.status >= 400
          ? errObj.status
          : errObj?.type === 'entity.too.large'
            ? 413
            : 500;
      res.status(status).json({
        ok: false,
        error: errObj?.message || 'Server upload error.',
      });
    },
  );

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  ensureAudioDirs();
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
