import {getAdminAuthHeaders, getAdminToken} from './appSync';
import {readBlobAsArrayBuffer} from './photoDb';

export type AudioLibraryScope = 'music' | 'welcome';

export interface MusicTrackItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
  url: string;
  isBlobUrl?: boolean;
}

interface StoredPlaylistRecord {
  id: string;
  data?: ArrayBuffer;
  blob?: Blob;
  type: string;
  name: string;
  size: number;
  createdAt: number;
}

interface ServerAudioTrackMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
  url: string;
}

interface ServerAudioLibraryResponse {
  ok?: boolean;
  scope?: AudioLibraryScope;
  hasAudio?: boolean;
  activeTrackId?: string | null;
  tracks?: ServerAudioTrackMeta[];
}

const DB_NAME = 'SweetheartAudioDB';
const DB_VERSION = 3;
const LEGACY_STORE = 'tracks';
const PLAYLIST_STORE = 'playlist';
const WELCOME_PLAYLIST_STORE = 'welcome_playlist';
const SETTINGS_STORE = 'settings';
const ACTIVE_TRACK_LOCAL_KEY = 'sweetheartActiveTrackId_v1';
const WELCOME_ACTIVE_TRACK_LOCAL_KEY = 'sweetheartWelcomeActiveTrackId_v1';

function getStoreName(scope: AudioLibraryScope): string {
  return scope === 'welcome' ? WELCOME_PLAYLIST_STORE : PLAYLIST_STORE;
}

function getActiveLocalKey(scope: AudioLibraryScope): string {
  return scope === 'welcome'
    ? WELCOME_ACTIVE_TRACK_LOCAL_KEY
    : ACTIVE_TRACK_LOCAL_KEY;
}

function openAudioDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LEGACY_STORE)) {
        db.createObjectStore(LEGACY_STORE, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(PLAYLIST_STORE)) {
        db.createObjectStore(PLAYLIST_STORE, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(WELCOME_PLAYLIST_STORE)) {
        db.createObjectStore(WELCOME_PLAYLIST_STORE, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE, {keyPath: 'key'});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readLocalActiveTrackId(scope: AudioLibraryScope): string | null {
  try {
    return window.localStorage.getItem(getActiveLocalKey(scope));
  } catch {
    return null;
  }
}

function writeLocalActiveTrackId(
  trackId: string | null,
  scope: AudioLibraryScope,
): void {
  try {
    const key = getActiveLocalKey(scope);
    if (trackId) {
      window.localStorage.setItem(key, trackId);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

async function getAllLocalPlaylistRecords(
  scope: AudioLibraryScope,
): Promise<StoredPlaylistRecord[]> {
  const storeName = getStoreName(scope);
  try {
    const db = await openAudioDB();
    const playlistItems = await new Promise<StoredPlaylistRecord[]>(
      (resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () =>
          resolve(
            Array.isArray(req.result)
              ? (req.result as StoredPlaylistRecord[])
              : [],
          );
        req.onerror = () => reject(req.error);
      },
    );

    if (playlistItems.length > 0) {
      return playlistItems.sort((a, b) => a.createdAt - b.createdAt);
    }

    // Migrate legacy v1 single track into music playlist if empty
    if (scope === 'music') {
      const legacy = await new Promise<
        | {
            id: string;
            data?: ArrayBuffer;
            blob?: Blob;
            type: string;
            name: string;
            updatedAt: number;
          }
        | undefined
      >((resolve, reject) => {
        const tx = db.transaction(LEGACY_STORE, 'readonly');
        const req = tx.objectStore(LEGACY_STORE).get('current');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });

      if (legacy && (legacy.data instanceof ArrayBuffer || legacy.blob)) {
        const data =
          legacy.data instanceof ArrayBuffer
            ? legacy.data
            : await legacy.blob!.arrayBuffer();
        const migrated: StoredPlaylistRecord = {
          id: `track_${legacy.updatedAt || Date.now()}`,
          data,
          type: legacy.type || 'audio/mpeg',
          name: legacy.name || 'Our Song',
          size: data.byteLength,
          createdAt: legacy.updatedAt || Date.now(),
        };
        await putPlaylistRecord(migrated, scope);
        return [migrated];
      }
    }

    return [];
  } catch {
    return [];
  }
}

async function putPlaylistRecord(
  record: StoredPlaylistRecord,
  scope: AudioLibraryScope,
): Promise<boolean> {
  const storeName = getStoreName(scope);
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return true;
  } catch {
    return false;
  }
}

async function deletePlaylistRecord(
  trackId: string,
  scope: AudioLibraryScope,
): Promise<void> {
  const storeName = getStoreName(scope);
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(trackId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }
}

function recordToMusicItem(record: StoredPlaylistRecord): MusicTrackItem | null {
  let blob: Blob | null = null;
  if (record.data instanceof ArrayBuffer) {
    blob = new Blob([record.data], {type: record.type || 'audio/mpeg'});
  } else if (record.blob) {
    blob = record.blob;
  }
  if (!blob) return null;
  return {
    id: record.id,
    name: record.name,
    mimeType: record.type || 'audio/mpeg',
    size: record.size || blob.size,
    createdAt: record.createdAt,
    url: URL.createObjectURL(blob),
    isBlobUrl: true,
  };
}

const CHUNK_THRESHOLD_BYTES = 15 * 1024 * 1024;
const CHUNK_SIZE_BYTES = 8 * 1024 * 1024;

function sanitizeAudioMime(raw: string | undefined): string {
  const cleaned = (raw || '').split(';')[0].trim();
  if (!cleaned || /[^\x20-\x7e]/.test(cleaned)) {
    return 'audio/mpeg';
  }
  return cleaned;
}

async function uploadBufferInChunks(
  id: string,
  buffer: ArrayBuffer,
  name: string,
  mimeType: string,
  scope: AudioLibraryScope,
): Promise<{ok: boolean; error?: string}> {
  const uploadId = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const totalChunks = Math.max(1, Math.ceil(buffer.byteLength / CHUNK_SIZE_BYTES));

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE_BYTES;
    const end = Math.min(buffer.byteLength, start + CHUNK_SIZE_BYTES);
    const chunkRes = await fetch('/api/upload/chunk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-upload-id': uploadId,
        'x-chunk-index': String(i),
        ...getAdminAuthHeaders(),
      },
      body: buffer.slice(start, end),
    });
    if (!chunkRes.ok) {
      return {
        ok: false,
        error:
          chunkRes.status === 401
            ? 'Please unlock the Admin Panel first.'
            : 'Audio upload chunk failed.',
      };
    }
  }

  const commitRes = await fetch('/api/upload/commit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminAuthHeaders(),
    },
    body: JSON.stringify({
      target: 'library-audio',
      uploadId,
      totalChunks,
      id,
      scope,
      name,
      mimeType,
    }),
  });
  if (!commitRes.ok) {
    return {ok: false, error: 'Could not finalize audio upload.'};
  }
  return {ok: true};
}

async function uploadBufferToServer(
  id: string,
  buffer: ArrayBuffer | Blob,
  name: string,
  mimeType: string,
  scope: AudioLibraryScope,
): Promise<{ok: boolean; error?: string}> {
  try {
    const safeMime = sanitizeAudioMime(mimeType);
    const buf =
      buffer instanceof ArrayBuffer
        ? buffer
        : await readBlobAsArrayBuffer(buffer);
    const size = buf ? buf.byteLength : buffer instanceof Blob ? buffer.size : 0;

    if (buf && buf.byteLength > CHUNK_THRESHOLD_BYTES) {
      return await uploadBufferInChunks(id, buf, name, safeMime, scope);
    }

    const res = await fetch(`/api/audio?scope=${encodeURIComponent(scope)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-audio-id': id,
        'x-audio-name': encodeURIComponent(name.slice(0, 120)),
        'x-audio-type': safeMime,
        'x-audio-scope': scope,
        ...getAdminAuthHeaders(),
      },
      body: buf ?? buffer,
    });
    if (!res.ok && res.status === 413 && buf && size > 0) {
      return await uploadBufferInChunks(id, buf, name, safeMime, scope);
    }
    if (!res.ok) {
      let msg = 'Could not save audio on server.';
      try {
        const data = (await res.json()) as {error?: string};
        if (data?.error) msg = data.error;
      } catch {
        // Ignore parse error
      }
      return {ok: false, error: msg};
    }
    return {ok: true};
  } catch {
    return {ok: false, error: 'Network error while saving audio.'};
  }
}

export function createTrackId(): string {
  return `track_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export async function saveAudioTrackToLibrary(
  file: File,
  trackId: string,
  scope: AudioLibraryScope = 'music',
): Promise<{
  savedLocally: boolean;
  savedOnServer: boolean;
  error?: string;
}> {
  const cleanName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Our Song';
  const mimeType = sanitizeAudioMime(file.type);
  const createdAt = Date.now();
  const buffer = await readBlobAsArrayBuffer(file);

  const record: StoredPlaylistRecord = buffer
    ? {
        id: trackId,
        data: buffer,
        type: mimeType,
        name: cleanName,
        size: buffer.byteLength,
        createdAt,
      }
    : {
        id: trackId,
        blob: file,
        type: mimeType,
        name: cleanName,
        size: file.size,
        createdAt,
      };

  writeLocalActiveTrackId(trackId, scope);
  const [savedLocally, serverRes] = await Promise.all([
    putPlaylistRecord(record, scope),
    uploadBufferToServer(
      trackId,
      buffer ?? file,
      cleanName,
      mimeType,
      scope,
    ),
  ]);

  return {
    savedLocally,
    savedOnServer: serverRes.ok,
    error: serverRes.error,
  };
}

export async function setActiveAudioTrack(
  trackId: string | null,
  scope: AudioLibraryScope = 'music',
): Promise<void> {
  writeLocalActiveTrackId(trackId, scope);
  if (!getAdminToken()) return;
  try {
    await fetch(`/api/audio/active?scope=${encodeURIComponent(scope)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify({trackId, scope}),
    });
  } catch {
    // Ignore offline error
  }
}

export async function removeAudioTrackFromLibrary(
  trackId: string,
  scope: AudioLibraryScope = 'music',
): Promise<void> {
  await deletePlaylistRecord(trackId, scope);
  if (!getAdminToken()) return;
  try {
    await fetch(
      `/api/audio/${encodeURIComponent(trackId)}?scope=${encodeURIComponent(scope)}`,
      {
        method: 'DELETE',
        headers: getAdminAuthHeaders(),
      },
    );
  } catch {
    // Ignore offline error
  }
}

export async function syncAndLoadMusicLibrary(
  scope: AudioLibraryScope = 'music',
): Promise<{
  tracks: MusicTrackItem[];
  activeTrackId: string | null;
}> {
  const localRecords = await getAllLocalPlaylistRecords(scope);
  const localMap = new Map<string, StoredPlaylistRecord>(
    localRecords.map((r) => [r.id, r]),
  );

  try {
    const res = await fetch(`/api/audio?scope=${encodeURIComponent(scope)}`, {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = (await res.json()) as ServerAudioLibraryResponse;
      const serverTracks = Array.isArray(data.tracks) ? data.tracks : [];

      if (serverTracks.length > 0) {
        const mergedTracks: MusicTrackItem[] = [];
        for (const st of serverTracks) {
          const localRec = localMap.get(st.id);
          if (localRec) {
            const localItem = recordToMusicItem(localRec);
            if (localItem) {
              mergedTracks.push(localItem);
              continue;
            }
          }
          // Stream immediately from server and cache in IndexedDB in background
          mergedTracks.push({
            id: st.id,
            name: st.name,
            mimeType: st.mimeType,
            size: st.size,
            createdAt: st.createdAt,
            url: st.url,
            isBlobUrl: false,
          });
          void fetch(st.url)
            .then((r) => (r.ok ? r.arrayBuffer() : null))
            .then((buf) => {
              if (!buf || buf.byteLength === 0) return;
              return putPlaylistRecord(
                {
                  id: st.id,
                  data: buf,
                  type: st.mimeType || 'audio/mpeg',
                  name: st.name,
                  size: buf.byteLength,
                  createdAt: st.createdAt,
                },
                scope,
              );
            })
            .catch(() => {});
        }

        const activeId =
          data.activeTrackId === null
            ? null
            : mergedTracks.some((t) => t.id === data.activeTrackId)
              ? (data.activeTrackId ?? null)
              : (mergedTracks[0]?.id ?? null);
        writeLocalActiveTrackId(activeId, scope);
        return {tracks: mergedTracks, activeTrackId: activeId};
      }

      // Server has no tracks yet, but local IndexedDB has saved tracks -> re-sync to server
      if (localRecords.length > 0) {
        const localItems = localRecords
          .map(recordToMusicItem)
          .filter((item): item is MusicTrackItem => Boolean(item));
        const storedActive = readLocalActiveTrackId(scope);
        const activeId =
          storedActive && localItems.some((t) => t.id === storedActive)
            ? storedActive
            : (localItems[0]?.id ?? null);

        if (getAdminToken()) {
          void (async () => {
            for (const rec of localRecords) {
              const buf =
                rec.data instanceof ArrayBuffer
                  ? rec.data
                  : rec.blob
                    ? await rec.blob.arrayBuffer()
                    : null;
              if (buf && buf.byteLength > 0) {
                await uploadBufferToServer(
                  rec.id,
                  buf,
                  rec.name,
                  rec.type,
                  scope,
                );
              }
            }
            await setActiveAudioTrack(activeId, scope);
          })();
        }

        return {tracks: localItems, activeTrackId: activeId};
      }
    }
  } catch {
    // Offline fallback to IndexedDB
  }

  const localItems = localRecords
    .map(recordToMusicItem)
    .filter((item): item is MusicTrackItem => Boolean(item));
  const storedActive = readLocalActiveTrackId(scope);
  const activeId =
    storedActive === ''
      ? null
      : storedActive && localItems.some((t) => t.id === storedActive)
        ? storedActive
        : (localItems[0]?.id ?? null);

  return {tracks: localItems, activeTrackId: activeId};
}
