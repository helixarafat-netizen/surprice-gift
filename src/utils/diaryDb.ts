export interface DiaryPage {
  id: string;
  pageNumber: number;
  title: string;
  date: string;
  content: string;
  updatedAt: number;
}

const DB_NAME = 'SweetheartDiaryDB';
const STORE_NAME = 'pages';
const FALLBACK_KEY = 'sweetheartDiaryPages_v1';

function createDefaultPage(pageNumber = 1): DiaryPage {
  const today = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return {
    id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    pageNumber,
    title: pageNumber === 1 ? 'Our First Diary Page' : `Page ${pageNumber} Notes`,
    date: today,
    content:
      pageNumber === 1
        ? 'Dear Diary,\n\nToday is the start of our own little diary — with unlimited pages to fill with every laugh, secret, and memory together. 💗'
        : 'A sweet new page waiting for our next memory together. 💗',
    updatedAt: Date.now(),
  };
}

function openDiaryDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {keyPath: 'id'});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function normalizePages(raw: DiaryPage[]): DiaryPage[] {
  if (!raw.length) return [createDefaultPage(1)];
  return [...raw]
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((page, index) => ({
      ...page,
      pageNumber: index + 1,
    }));
}

function readFallbackPages(): DiaryPage[] | null {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DiaryPage[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return normalizePages(parsed);
    }
    return null;
  } catch {
    return null;
  }
}

function writeFallbackPages(pages: DiaryPage[]): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(pages));
  } catch {
    // Ignore storage quota errors in fallback
  }
}

export async function loadDiaryPages(): Promise<DiaryPage[]> {
  try {
    const db = await openDiaryDB();
    const pages = await new Promise<DiaryPage[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as DiaryPage[]) || []);
      req.onerror = () => reject(req.error);
    });

    if (pages.length > 0) {
      return normalizePages(pages);
    }

    const fallback = readFallbackPages();
    const initial = fallback ?? [createDefaultPage(1)];
    await saveAllDiaryPages(initial);
    return initial;
  } catch {
    const fallback = readFallbackPages();
    if (fallback) return fallback;
    const initial = [createDefaultPage(1)];
    writeFallbackPages(initial);
    return initial;
  }
}

export async function saveDiaryPage(page: DiaryPage): Promise<void> {
  try {
    const db = await openDiaryDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(page);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback handled below
  }

  const existing = readFallbackPages() ?? [];
  const next = existing.some((p) => p.id === page.id)
    ? existing.map((p) => (p.id === page.id ? page : p))
    : [...existing, page];
  writeFallbackPages(normalizePages(next));
}

export async function saveAllDiaryPages(pages: DiaryPage[]): Promise<void> {
  const normalized = normalizePages(pages);
  writeFallbackPages(normalized);

  try {
    const db = await openDiaryDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const clearReq = store.clear();
      clearReq.onsuccess = () => {
        for (const page of normalized) {
          store.put(page);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // localStorage fallback already updated
  }
}

export function buildNewDiaryPage(nextPageNumber: number): DiaryPage {
  return createDefaultPage(nextPageNumber);
}
