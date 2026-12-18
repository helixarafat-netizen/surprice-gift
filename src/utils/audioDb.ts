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
  url?: string;
}

interface ServerAudioMeta {
  ok?: boolean;
  hasAudio?: boolean;
  name?: string;
  mimeType?: string;
  updatedAt?: number;
  url?: string;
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

async function putAudioRecordInDb(record: StoredAudio): Promise<boolean> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return true;
  } catch {
    return false;
  }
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

async function uploadBufferToServer(
  buffer: ArrayBuffer,
  name: string,
  mimeType: string,
): Promise<boolean> {
  try {
    const res = await fetch('/api/audio', {
      method: 'POST',
      headers: {
        'Content-Type': mimeType || 'audio/mpeg',
        'x-audio-name': encodeURIComponent(name),
        'x-audio-type': mimeType || 'audio/mpeg',
      },
      body: buffer,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveAudioTrack(file: File): Promise<{
  audio: LoadedAudio;
  savedLocally: boolean;
  savedOnServer: boolean;
}> {
  const cleanName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Our Song';
  const mimeType = file.type || 'audio/mpeg';
  const updatedAt = Date.now();
  // Read bytes before opening IndexedDB transaction so mobile browsers never lose file handle
  const buffer = await file.arrayBuffer();
  const record: StoredAudio = {
    id: 'current',
    data: buffer,
    type: mimeType,
    name: cleanName,
    updatedAt,
  };

  const [savedLocally, savedOnServer] = await Promise.all([
    putAudioRecordInDb(record),
    uploadBufferToServer(buffer, cleanName, mimeType),
  ]);

  return {
    audio: {
      blob: new Blob([buffer], {type: mimeType}),
      name: cleanName,
      updatedAt,
    },
    savedLocally,
    savedOnServer,
  };
}

export async function syncAndLoadSavedAudio(): Promise<LoadedAudio | null> {
  const localAudio = await getSavedAudio();

  try {
    const metaRes = await fetch('/api/audio', {cache: 'no-store'});
    if (!metaRes.ok) {
      return localAudio;
    }
    const meta = (await metaRes.json()) as ServerAudioMeta;
    if (meta.hasAudio && meta.url && meta.name) {
      // If local IndexedDB already holds this exact version, return it immediately
      if (
        localAudio &&
        localAudio.name === meta.name &&
        Math.abs(localAudio.updatedAt - (meta.updatedAt || 0)) < 5000
      ) {
        return localAudio;
      }

      // Download server audio file and cache in IndexedDB so it stays available everywhere
      try {
        const fileRes = await fetch(meta.url, {cache: 'no-store'});
        if (fileRes.ok) {
          const buffer = await fileRes.arrayBuffer();
          const mimeType = meta.mimeType || 'audio/mpeg';
          const updatedAt = meta.updatedAt || Date.now();
          await putAudioRecordInDb({
            id: 'current',
            data: buffer,
            type: mimeType,
            name: meta.name,
            updatedAt,
          });
          return {
            blob: new Blob([buffer], {type: mimeType}),
            name: meta.name,
            updatedAt,
          };
        }
      } catch {
        // Fallback to direct streaming URL from server
        return {
          blob: new Blob([], {type: meta.mimeType || 'audio/mpeg'}),
          name: meta.name,
          updatedAt: meta.updatedAt || Date.now(),
          url: meta.url,
        };
      }
    }

    // Server has no audio yet, but local IndexedDB has one -> re-sync to server
    if (!meta.hasAudio && localAudio && localAudio.blob.size > 0) {
      const buffer = await localAudio.blob.arrayBuffer();
      void uploadBufferToServer(
        buffer,
        localAudio.name,
        localAudio.blob.type || 'audio/mpeg',
      );
      return localAudio;
    }
  } catch {
    // Offline or static hosting -> fallback to IndexedDB
  }

  return localAudio;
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

  try {
    await fetch('/api/audio', {method: 'DELETE'});
  } catch {
    // Ignore
  }
}
