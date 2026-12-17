export interface StoredAudio {
  id: 'current';
  data?: ArrayBuffer;
  blob?: Blob;
  type: string;
  name: string;
  updatedAt: number;
}

export interface LoadedAudio {
  blob: Blob;
  name: string;
  updatedAt: number;
}

const DB_NAME = 'SweetheartAudioDB';
const STORE_NAME = 'tracks';

function openAudioDB(): Promise<IDBDatabase> {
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

export async function getSavedAudio(): Promise<LoadedAudio | null> {
  try {
    const db = await openAudioDB();
    const record = await new Promise<StoredAudio | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get('current');
      req.onsuccess = () => resolve(req.result as StoredAudio | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record) return null;

    if (record.data instanceof ArrayBuffer) {
      return {
        blob: new Blob([record.data], {type: record.type || 'audio/mpeg'}),
        name: record.name,
        updatedAt: record.updatedAt,
      };
    }
    if (record.blob) {
      return {
        blob: record.blob,
        name: record.name,
        updatedAt: record.updatedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveAudioTrack(file: File): Promise<LoadedAudio> {
  const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'Our Song';
  const mimeType = file.type || 'audio/mpeg';
  // Read bytes before opening IndexedDB transaction so mobile browsers never lose file handle
  const buffer = await file.arrayBuffer();
  const record: StoredAudio = {
    id: 'current',
    data: buffer,
    type: mimeType,
    name: cleanName,
    updatedAt: Date.now(),
  };

  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // In-memory playback still works even if storage quota is exceeded
  }

  return {
    blob: new Blob([buffer], {type: mimeType}),
    name: cleanName,
    updatedAt: record.updatedAt,
  };
}

export async function clearSavedAudio(): Promise<void> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete('current');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }
}
