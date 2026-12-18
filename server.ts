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

interface StoredAudioMeta {
  name: string;
  mimeType: string;
  size: number;
  updatedAt: number;
}

function readAudioMeta(): StoredAudioMeta | null {
  try {
    if (!fs.existsSync(AUDIO_META_PATH) || !fs.existsSync(AUDIO_FILE_PATH)) {
      return null;
    }
    const raw = fs.readFileSync(AUDIO_META_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAudioMeta>;
    if (!parsed.name || !parsed.updatedAt) return null;
    return {
      name: parsed.name,
      mimeType: parsed.mimeType || 'audio/mpeg',
      size: typeof parsed.size === 'number' ? parsed.size : 0,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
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

  app.get('/api/audio', (_req: Request, res: Response) => {
    const meta = readAudioMeta();
    if (!meta) {
      res.json({ok: true, hasAudio: false});
      return;
    }
    res.json({
      ok: true,
      hasAudio: true,
      name: meta.name,
      mimeType: meta.mimeType,
      size: meta.size,
      updatedAt: meta.updatedAt,
      url: `/api/audio/file?v=${meta.updatedAt}`,
    });
  });

  app.get('/api/audio/file', (_req: Request, res: Response) => {
    const meta = readAudioMeta();
    if (!meta || !fs.existsSync(AUDIO_FILE_PATH)) {
      res.status(404).json({ok: false, error: 'No saved audio file.'});
      return;
    }
    res.setHeader('Content-Type', meta.mimeType || 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(AUDIO_FILE_PATH);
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

      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, {recursive: true});
      }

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

      const meta: StoredAudioMeta = {
        name: decodedName.slice(0, 120),
        mimeType,
        size: bodyBuffer.length,
        updatedAt: Date.now(),
      };

      fs.writeFileSync(AUDIO_FILE_PATH, bodyBuffer);
      fs.writeFileSync(AUDIO_META_PATH, JSON.stringify(meta, null, 2), 'utf-8');

      res.json({
        ok: true,
        hasAudio: true,
        ...meta,
        url: `/api/audio/file?v=${meta.updatedAt}`,
      });
    },
  );

  app.delete('/api/audio', (_req: Request, res: Response) => {
    try {
      if (fs.existsSync(AUDIO_FILE_PATH)) fs.unlinkSync(AUDIO_FILE_PATH);
      if (fs.existsSync(AUDIO_META_PATH)) fs.unlinkSync(AUDIO_META_PATH);
    } catch {
      // Ignore cleanup errors
    }
    res.json({ok: true, hasAudio: false});
  });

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
