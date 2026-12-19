import {
  getAdminAuthHeaders,
  getAdminToken,
  getDeletedPhotoIds,
  markPhotoDeletedLocallyAndCloud,
} from './appSync';
import {
  getCurrentFirebaseUser,
  isFirebaseAdminUser,
} from '../firebase/firestoreSync';

export interface StoredPhoto {
  id: number;
  uid?: string;
  blob?: Blob;
  imageData?: ArrayBuffer;
  imageMimeType?: string;
  name: string;
  title?: string;
  caption?: string;
  musicBlob?: Blob | null;
  musicData?: ArrayBuffer | null;
  musicTitle?: string;
  musicMimeType?: string | null;
  created: number;
}

export interface GalleryPhotoItem {
  uid: string;
  localId?: number;
  name: string;
  title: string;
  caption: string;
  imageUrl: string;
  isImageBlobUrl: boolean;
  hasMusic: boolean;
  musicTitle: string;
  musicUrl: string | null;
  isMusicBlobUrl: boolean;
  musicMimeType: string | null;
  created: number;
}

interface ServerPhotoItem {
  id: string;
  title: string;
  caption: string;
  imageMimeType: string;
  imageSize: number;
  imageUrl: string;
  hasMusic: boolean;
  musicTitle: string;
  musicMimeType: string | null;
  musicSize: number;
  musicUrl: string | null;
  createdAt: number;
}

const DB_NAME = 'SweetheartGiftDB';
const STORE_NAME = 'photos';
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const CHUNK_THRESHOLD_BYTES = 15 * 1024 * 1024;
const CHUNK_SIZE_BYTES = 8 * 1024 * 1024;

export const PHOTO_LIBRARY_CHANGED_EVENT = 'sweetheart-photos-library-changed';

export function notifyPhotosLibraryChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PHOTO_LIBRARY_CHANGED_EVENT));
  }
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
]);
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif|gif|avif|jfif|bmp)$/i;
const ALLOWED_AUDIO_EXT =
  /\.(mp3|mpeg|mp2|wav|ogg|oga|m4a|m4b|m4r|aac|flac|webm|opus|3gp|3gpp|amr|mp4|wma|mpga|aiff|aif|mid|midi|spx|caf|alac)$/i;
const DISALLOWED_AUDIO_EXT =
  /\.(jpe?g|png|webp|gif|bmp|pdf|txt|zip|rar|7z|apk|exe|doc|docx|xls|xlsx|json|html|htm)$/i;

export const IMAGE_FILE_ACCEPT = 'image/*';
export const AUDIO_FILE_ACCEPT = 'audio/*';

export function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').trim();
}

export async function readBlobAsArrayBuffer(
  blob: Blob,
): Promise<ArrayBuffer | null> {
  try {
    if (typeof blob.arrayBuffer === 'function') {
      return await blob.arrayBuffer();
    }
  } catch {
    // Fall through to FileReader fallback
  }
  if (typeof FileReader === 'undefined') {
    return null;
  }
  return await new Promise<ArrayBuffer | null>((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(reader.result instanceof ArrayBuffer ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.onabort = () => resolve(null);
      reader.readAsArrayBuffer(blob);
    } catch {
      resolve(null);
    }
  });
}

export async function cloneFileToMemory(file: File): Promise<File> {
  const buf = await readBlobAsArrayBuffer(file);
  if (!buf || buf.byteLength === 0) {
    return file;
  }
  try {
    return new File([buf], file.name, {
      type: file.type,
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  }
}

export function validateImageFile(file: File): string | null {
  if (!file || file.size === 0) {
    return 'Selected photo file is empty.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Photo is too large (max 25 MB).';
  }
  const type = (file.type || '').toLowerCase();
  const hasKnownMime =
    ALLOWED_IMAGE_MIME.has(type) || type.startsWith('image/');
  const hasKnownExt = ALLOWED_IMAGE_EXT.test(file.name);
  const isAndroidExtensionless =
    (!type || type === 'application/octet-stream') && !file.name.includes('.');
  if (!hasKnownMime && !hasKnownExt && !isAndroidExtensionless) {
    return 'Unsupported image format. Please choose JPG, JPEG, PNG, or WEBP.';
  }
  return null;
}

export function validateAudioFile(file: File): string | null {
  if (!file || file.size === 0) {
    return 'Selected audio file is empty.';
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return 'Audio file is too large (max 50 MB).';
  }
  const type = (file.type || '').toLowerCase();
  const validExt = ALLOWED_AUDIO_EXT.test(file.name);
  const validMime =
    type.startsWith('audio/') ||
    type === 'video/mp4' ||
    type === 'video/3gpp' ||
    type === 'video/webm' ||
    type === 'application/ogg';
  const isAndroidOpaqueFile =
    (!type || type === 'application/octet-stream') &&
    (validExt || !DISALLOWED_AUDIO_EXT.test(file.name));

  if (!validMime && !validExt && !isAndroidOpaqueFile) {
    return 'Unsupported audio format. Please choose MP3, WAV, M4A, OGG, AAC, or FLAC.';
  }
  return null;
}

export async function trackToAudioFile(track: {
  name: string;
  mimeType: string;
  url: string;
}): Promise<File> {
  const res = await fetch(track.url);
  if (!res.ok) {
    throw new Error('Could not load saved song audio.');
  }
  const buf = await res.arrayBuffer();
  const mime = track.mimeType || 'audio/mpeg';
  const safeName = track.name || 'saved-song.mp3';
  return new File([buf], safeName, {type: mime});
}

export function createPhotoUid(): string {
  return `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function deriveLegacyUid(record: StoredPhoto): string {
  return record.uid || `photo_${record.created || 0}_${record.id}`;
}

function sanitizeMime(raw: string | null | undefined, fallback: string): string {
  const cleaned = (raw || '').split(';')[0].trim();
  if (!cleaned || /[^\x20-\x7e]/.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

function getRecordImageBlob(rec: StoredPhoto): Blob | null {
  if (rec.imageData instanceof ArrayBuffer && rec.imageData.byteLength > 0) {
    return new Blob([rec.imageData], {
      type: sanitizeMime(rec.imageMimeType, 'image/jpeg'),
    });
  }
  if (rec.blob instanceof Blob && rec.blob.size > 0) {
    return rec.blob;
  }
  return null;
}

function getRecordMusicBlob(rec: StoredPhoto): Blob | null {
  if (rec.musicData instanceof ArrayBuffer && rec.musicData.byteLength > 0) {
    return new Blob([rec.musicData], {
      type: sanitizeMime(rec.musicMimeType, 'audio/mpeg'),
    });
  }
  if (rec.musicBlob instanceof Blob && rec.musicBlob.size > 0) {
    return rec.musicBlob;
  }
  return null;
}

function getRecordMusicSize(rec: StoredPhoto): number {
  if (rec.musicData instanceof ArrayBuffer) {
    return rec.musicData.byteLength;
  }
  if (rec.musicBlob instanceof Blob) {
    return rec.musicBlob.size;
  }
  return 0;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {keyPath: 'id', autoIncrement: true});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getPhotos(): Promise<StoredPhoto[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredPhoto[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function addPhoto(
  record: Omit<StoredPhoto, 'id'>,
): Promise<number | null> {
  try {
    const db = await openDB();
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).add(record);
      req.onsuccess = () => resolve(Number(req.result));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function putLocalPhotoRecord(record: StoredPhoto): Promise<boolean> {
  try {
    const db = await openDB();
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

async function findLocalPhoto(
  uid: string,
  localId?: number,
): Promise<StoredPhoto | null> {
  const all = await getPhotos();
  if (localId !== undefined) {
    const byId = all.find((p) => p.id === localId);
    if (byId) return byId;
  }
  return all.find((p) => deriveLegacyUid(p) === uid) ?? null;
}

export async function updatePhotoCaption(
  id: number,
  caption: string,
): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as StoredPhoto | undefined;
      if (!existing) {
        resolve();
        return;
      }
      const putReq = store.put({...existing, caption});
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function removePhoto(id: number): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore local DB error
  }
}

async function readServerError(
  res: Response,
  fallback: string,
): Promise<string> {
  if (res.status === 413) {
    return 'File is too large for server upload limit.';
  }
  try {
    const data = (await res.json()) as {error?: string};
    if (data?.error && typeof data.error === 'string') {
      return data.error;
    }
  } catch {
    // Ignore non-JSON body
  }
  return fallback;
}

async function uploadViaChunks(
  buffer: ArrayBuffer,
  commitPayload: {
    target: 'photo-image' | 'photo-audio' | 'library-audio';
    id: string;
    scope?: 'music' | 'welcome';
    name?: string;
    title?: string;
    caption?: string;
    musicTitle?: string;
    mimeType?: string;
    createdAt?: number;
  },
): Promise<{ok: boolean; status: number; error?: string}> {
  const uploadId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const totalChunks = Math.max(1, Math.ceil(buffer.byteLength / CHUNK_SIZE_BYTES));

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE_BYTES;
    const end = Math.min(buffer.byteLength, start + CHUNK_SIZE_BYTES);
    const slice = buffer.slice(start, end);
    const chunkRes = await fetch('/api/upload/chunk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-upload-id': uploadId,
        'x-chunk-index': String(i),
        ...getAdminAuthHeaders(),
      },
      body: slice,
    });
    if (!chunkRes.ok) {
      return {
        ok: false,
        status: chunkRes.status,
        error: await readServerError(chunkRes, 'Chunk upload failed.'),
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
      ...commitPayload,
      uploadId,
      totalChunks,
    }),
  });
  if (!commitRes.ok) {
    return {
      ok: false,
      status: commitRes.status,
      error: await readServerError(commitRes, 'Could not finalize upload.'),
    };
  }
  return {ok: true, status: commitRes.status};
}

async function uploadImageToServer(
  uid: string,
  payload: ArrayBuffer | Blob,
  mimeType: string,
  title: string,
  caption: string,
  created: number,
): Promise<{ok: boolean; status: number; error?: string}> {
  try {
    const buf =
      payload instanceof ArrayBuffer
        ? payload
        : await readBlobAsArrayBuffer(payload);
    const byteLength = buf ? buf.byteLength : payload instanceof Blob ? payload.size : 0;
    const safeMime = sanitizeMime(mimeType, 'image/jpeg');

    if (buf && buf.byteLength > CHUNK_THRESHOLD_BYTES) {
      return await uploadViaChunks(buf, {
        target: 'photo-image',
        id: uid,
        title,
        caption,
        mimeType: safeMime,
        createdAt: created,
      });
    }

    const res = await fetch(`/api/photos/image/${encodeURIComponent(uid)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-photo-mime': safeMime,
        'x-photo-title': encodeURIComponent(title.slice(0, 120)),
        'x-photo-caption': encodeURIComponent(caption.slice(0, 500)),
        'x-photo-created': String(created),
        ...getAdminAuthHeaders(),
      },
      body: buf ?? payload,
    });
    if (!res.ok && res.status === 413 && buf && byteLength > 0) {
      return await uploadViaChunks(buf, {
        target: 'photo-image',
        id: uid,
        title,
        caption,
        mimeType: safeMime,
        createdAt: created,
      });
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: await readServerError(res, 'Could not upload photo to server.'),
      };
    }
    return {ok: true, status: res.status};
  } catch {
    return {ok: false, status: 0, error: 'Network error while saving photo.'};
  }
}

async function uploadAudioToServer(
  uid: string,
  payload: ArrayBuffer | Blob,
  mimeType: string,
  musicTitle: string,
): Promise<{ok: boolean; status: number; error?: string}> {
  try {
    const buf =
      payload instanceof ArrayBuffer
        ? payload
        : await readBlobAsArrayBuffer(payload);
    const byteLength = buf ? buf.byteLength : payload instanceof Blob ? payload.size : 0;
    const safeMime = sanitizeMime(mimeType, 'audio/mpeg');

    if (buf && buf.byteLength > CHUNK_THRESHOLD_BYTES) {
      return await uploadViaChunks(buf, {
        target: 'photo-audio',
        id: uid,
        musicTitle,
        mimeType: safeMime,
      });
    }

    const res = await fetch(`/api/photos/audio/${encodeURIComponent(uid)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-music-mime': safeMime,
        'x-music-title': encodeURIComponent(musicTitle.slice(0, 120)),
        ...getAdminAuthHeaders(),
      },
      body: buf ?? payload,
    });
    if (!res.ok && res.status === 413 && buf && byteLength > 0) {
      return await uploadViaChunks(buf, {
        target: 'photo-audio',
        id: uid,
        musicTitle,
        mimeType: safeMime,
      });
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: await readServerError(res, 'Could not upload song to server.'),
      };
    }
    return {ok: true, status: res.status};
  } catch {
    return {ok: false, status: 0, error: 'Network error while saving song.'};
  }
}

function localRecordToGalleryItem(
  rec: StoredPhoto,
  serverOverride?: ServerPhotoItem,
): GalleryPhotoItem | null {
  const imageBlob = getRecordImageBlob(rec);
  if (!imageBlob && !serverOverride?.imageUrl) {
    return null;
  }

  const uid = deriveLegacyUid(rec);
  const defaultTitle =
    rec.title?.trim() || stripFileExtension(rec.name) || 'Sweet Memory';
  const defaultCaption = rec.caption?.trim() || 'A sweet memory ♡';

  const title = serverOverride?.title?.trim() || defaultTitle;
  const caption = serverOverride?.caption?.trim() || defaultCaption;

  const localMusicBlob = getRecordMusicBlob(rec);
  const hasLocalMusic = Boolean(localMusicBlob);
  const hasServerMusic = Boolean(serverOverride?.hasMusic);
  const hasMusic = hasServerMusic || hasLocalMusic;
  const musicTitle = hasMusic
    ? (hasServerMusic
        ? serverOverride?.musicTitle?.trim()
        : rec.musicTitle?.trim()) ||
      rec.musicTitle?.trim() ||
      serverOverride?.musicTitle?.trim() ||
      'Attached Song'
    : '';

  let musicUrl: string | null = null;
  let isMusicBlobUrl = false;
  if (hasMusic) {
    if (
      localMusicBlob &&
      (!serverOverride ||
        !serverOverride.hasMusic ||
        serverOverride.musicSize === 0 ||
        localMusicBlob.size === serverOverride.musicSize)
    ) {
      musicUrl = URL.createObjectURL(localMusicBlob);
      isMusicBlobUrl = true;
    } else if (serverOverride?.musicUrl) {
      musicUrl = serverOverride.musicUrl;
      isMusicBlobUrl = false;
    } else if (localMusicBlob) {
      musicUrl = URL.createObjectURL(localMusicBlob);
      isMusicBlobUrl = true;
    }
  }

  return {
    uid,
    localId: rec.id,
    name: rec.name,
    title,
    caption,
    imageUrl: imageBlob
      ? URL.createObjectURL(imageBlob)
      : serverOverride?.imageUrl || '',
    isImageBlobUrl: Boolean(imageBlob),
    hasMusic,
    musicTitle,
    musicUrl,
    isMusicBlobUrl,
    musicMimeType:
      serverOverride?.musicMimeType ??
      rec.musicMimeType ??
      localMusicBlob?.type ??
      null,
    created: serverOverride?.createdAt || rec.created || Date.now(),
  };
}

export async function syncAndLoadPhotos(): Promise<GalleryPhotoItem[]> {
  const rawLocal = await getPhotos();
  const localRecords: StoredPhoto[] = [];

  for (const rec of rawLocal) {
    if (!rec.uid) {
      const assigned: StoredPhoto = {...rec, uid: deriveLegacyUid(rec)};
      void putLocalPhotoRecord(assigned);
      localRecords.push(assigned);
    } else {
      localRecords.push(rec);
    }
  }

  const deletedIds = getDeletedPhotoIds();
  const localByUid = new Map<string, StoredPhoto>();
  for (const r of localRecords) {
    const uid = deriveLegacyUid(r);
    if (deletedIds.has(uid)) {
      void removePhoto(r.id);
      continue;
    }
    localByUid.set(uid, r);
  }

  try {
    const res = await fetch('/api/photos', {cache: 'no-store'});
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        photos?: ServerPhotoItem[];
      };
      const serverPhotos = (Array.isArray(data.photos) ? data.photos : []).filter(
        (p) => !deletedIds.has(p.id),
      );
      const serverByUid = new Map<string, ServerPhotoItem>(
        serverPhotos.map((p) => [p.id, p]),
      );

      const items: GalleryPhotoItem[] = [];
      const handledUids = new Set<string>();

      for (const sp of serverPhotos) {
        handledUids.add(sp.id);
        const localRec = localByUid.get(sp.id);
        if (localRec) {
          const localMusicSize = getRecordMusicSize(localRec);
          const needsAudioSyncFromServer =
            sp.hasMusic &&
            Boolean(sp.musicUrl) &&
            (localMusicSize === 0 ||
              (sp.musicSize > 0 && localMusicSize !== sp.musicSize));

          const localMusicBlob = getRecordMusicBlob(localRec);

          if (needsAudioSyncFromServer && sp.musicUrl) {
            void fetch(sp.musicUrl)
              .then((r) => (r.ok ? r.arrayBuffer() : null))
              .then((audioBuf) => {
                if (!audioBuf || audioBuf.byteLength === 0) return;
                return putLocalPhotoRecord({
                  ...localRec,
                  musicBlob: null,
                  musicData: audioBuf,
                  title: sp.title,
                  caption: sp.caption,
                  musicTitle: sp.musicTitle,
                  musicMimeType: sp.musicMimeType || 'audio/mpeg',
                });
              })
              .catch(() => {});
          } else if (!sp.hasMusic && localMusicBlob && getAdminToken()) {
            void uploadAudioToServer(
              sp.id,
              localRec.musicData ?? localMusicBlob,
              localRec.musicMimeType || localMusicBlob.type || 'audio/mpeg',
              localRec.musicTitle || 'Attached Song',
            );
          }

          const mapped = localRecordToGalleryItem(localRec, sp);
          if (mapped) items.push(mapped);
        } else {
          items.push({
            uid: sp.id,
            name: sp.title,
            title: sp.title || 'Sweet Memory',
            caption: sp.caption || 'A sweet memory ♡',
            imageUrl: sp.imageUrl,
            isImageBlobUrl: false,
            hasMusic: sp.hasMusic,
            musicTitle: sp.musicTitle || '',
            musicUrl: sp.musicUrl,
            isMusicBlobUrl: false,
            musicMimeType: sp.musicMimeType,
            created: sp.createdAt,
          });

          void Promise.all([
            fetch(sp.imageUrl).then((r) => (r.ok ? r.arrayBuffer() : null)),
            sp.hasMusic && sp.musicUrl
              ? fetch(sp.musicUrl).then((r) => (r.ok ? r.arrayBuffer() : null))
              : Promise.resolve(null),
          ])
            .then(([imgBuf, audBuf]) => {
              if (!imgBuf || imgBuf.byteLength === 0) return;
              return addPhoto({
                uid: sp.id,
                imageData: imgBuf,
                imageMimeType: sp.imageMimeType || 'image/jpeg',
                name: sp.title || 'Sweet Memory',
                title: sp.title || 'Sweet Memory',
                caption: sp.caption || 'A sweet memory ♡',
                musicData: audBuf,
                musicTitle: sp.musicTitle || '',
                musicMimeType: sp.musicMimeType,
                created: sp.createdAt,
              });
            })
            .catch(() => {});
        }
      }

      // Preserve any local-only records (including legacy photos) and back-sync them to server
      for (const lr of localRecords) {
        const uid = deriveLegacyUid(lr);
        if (deletedIds.has(uid) || handledUids.has(uid) || serverByUid.has(uid)) {
          continue;
        }
        const item = localRecordToGalleryItem(lr);
        if (!item) continue;
        items.push(item);

        const imgPayload = lr.imageData ?? lr.blob;
        if (!imgPayload) continue;
        const musPayload = lr.musicData ?? lr.musicBlob ?? null;

        if (getAdminToken()) {
          void (async () => {
            const uploadedImg = await uploadImageToServer(
              uid,
              imgPayload,
              lr.imageMimeType || lr.blob?.type || 'image/jpeg',
              item.title,
              item.caption,
              item.created,
            );
            if (uploadedImg.ok && musPayload) {
              await uploadAudioToServer(
                uid,
                musPayload,
                lr.musicMimeType || lr.musicBlob?.type || 'audio/mpeg',
                item.musicTitle || 'Attached Song',
              );
            }
          })();
        }
      }

      return items.sort((a, b) => a.created - b.created);
    }
  } catch {
    // Offline fallback to IndexedDB
  }

  return localRecords
    .filter((rec) => !deletedIds.has(deriveLegacyUid(rec)))
    .map((rec) => localRecordToGalleryItem(rec))
    .filter((item): item is GalleryPhotoItem => Boolean(item))
    .sort((a, b) => a.created - b.created);
}

export async function createPhotoWithMusic(input: {
  imageFile: File;
  title: string;
  caption: string;
  musicFile?: File | null;
  musicTitle?: string;
}): Promise<{
  uid: string;
  savedLocally: boolean;
  savedOnServer: boolean;
  error?: string;
}> {
  const uid = createPhotoUid();
  const created = Date.now();
  const cleanTitle =
    input.title.trim() ||
    stripFileExtension(input.imageFile.name) ||
    'Sweet Memory';
  const cleanCaption = input.caption.trim() || 'A sweet memory ♡';
  const hasMusic = Boolean(input.musicFile);
  const cleanMusicTitle = hasMusic
    ? input.musicTitle?.trim() ||
      stripFileExtension(input.musicFile?.name || '') ||
      'Our Special Song'
    : '';

  const imageMime = sanitizeMime(input.imageFile.type, 'image/jpeg');
  const musicMime = input.musicFile
    ? sanitizeMime(input.musicFile.type, 'audio/mpeg')
    : null;

  const [imageBuf, musicBuf] = await Promise.all([
    readBlobAsArrayBuffer(input.imageFile),
    input.musicFile ? readBlobAsArrayBuffer(input.musicFile) : Promise.resolve(null),
  ]);

  if (input.musicFile && !musicBuf && input.musicFile.size > 0) {
    // Even if buffer read failed on expired handle, still try uploading raw File
  }

  let localId: number | null = null;
  if (imageBuf && imageBuf.byteLength > 0) {
    localId = await addPhoto({
      uid,
      imageData: imageBuf,
      imageMimeType: imageMime,
      name: input.imageFile.name,
      title: cleanTitle,
      caption: cleanCaption,
      musicData: musicBuf,
      musicTitle: cleanMusicTitle,
      musicMimeType: musicMime,
      created,
    });
  } else {
    localId = await addPhoto({
      uid,
      blob: input.imageFile,
      imageMimeType: imageMime,
      name: input.imageFile.name,
      title: cleanTitle,
      caption: cleanCaption,
      musicBlob: input.musicFile ?? null,
      musicTitle: cleanMusicTitle,
      musicMimeType: musicMime,
      created,
    });
  }

  let savedOnServer = false;
  let serverError: string | undefined;

  const imgPayload =
    imageBuf && imageBuf.byteLength > 0 ? imageBuf : input.imageFile;
  const imgRes = await uploadImageToServer(
    uid,
    imgPayload,
    imageMime,
    cleanTitle,
    cleanCaption,
    created,
  );

  if (!imgRes.ok) {
    serverError = imgRes.error;
  } else if (input.musicFile) {
    const musPayload =
      musicBuf && musicBuf.byteLength > 0 ? musicBuf : input.musicFile;
    const audRes = await uploadAudioToServer(
      uid,
      musPayload,
      musicMime || 'audio/mpeg',
      cleanMusicTitle,
    );
    savedOnServer = audRes.ok;
    if (!audRes.ok) {
      serverError = audRes.error;
    }
  } else {
    savedOnServer = true;
  }

  notifyPhotosLibraryChanged();
  return {
    uid,
    savedLocally: localId !== null,
    savedOnServer,
    error: serverError,
  };
}

export async function updatePhotoWithMusic(input: {
  uid: string;
  localId?: number;
  title: string;
  caption: string;
  musicTitle?: string;
  newMusicFile?: File | null;
  removeMusic?: boolean;
  fallbackImageUrl?: string;
  fallbackCreated?: number;
}): Promise<{ok: boolean; error?: string}> {
  const cleanTitle = input.title.trim() || 'Sweet Memory';
  const cleanCaption = input.caption.trim() || 'A sweet memory ♡';

  const newMusicBuf = input.newMusicFile
    ? await readBlobAsArrayBuffer(input.newMusicFile)
    : null;
  const newMusicMime = input.newMusicFile
    ? sanitizeMime(input.newMusicFile.type, 'audio/mpeg')
    : null;

  const existingLocal = await findLocalPhoto(input.uid, input.localId);
  let savedLocally = false;

  if (existingLocal) {
    const nextMusicData = input.removeMusic
      ? null
      : newMusicBuf
        ? newMusicBuf
        : (existingLocal.musicData ?? null);

    const nextMusicBlob = input.removeMusic
      ? null
      : newMusicBuf
        ? null
        : input.newMusicFile
          ? input.newMusicFile
          : (existingLocal.musicBlob ?? null);

    const hasNextMusic = Boolean(nextMusicData || nextMusicBlob);

    const nextMusicTitle = input.removeMusic
      ? ''
      : input.newMusicFile
        ? input.musicTitle?.trim() ||
          stripFileExtension(input.newMusicFile.name) ||
          'Our Special Song'
        : hasNextMusic
          ? input.musicTitle?.trim() || existingLocal.musicTitle || 'Attached Song'
          : '';

    const nextMusicMimeType = input.removeMusic
      ? null
      : newMusicMime
        ? newMusicMime
        : existingLocal.musicMimeType ?? null;

    savedLocally = await putLocalPhotoRecord({
      ...existingLocal,
      uid: input.uid,
      title: cleanTitle,
      caption: cleanCaption,
      musicData: nextMusicData,
      musicBlob: nextMusicBlob,
      musicTitle: nextMusicTitle,
      musicMimeType: nextMusicMimeType,
    });
  }

  let savedOnServer = false;
  let serverError: string | undefined;

  try {
    const ensureServerPhotoExists = async (): Promise<boolean> => {
      const localImgPayload =
        existingLocal?.imageData ?? existingLocal?.blob ?? null;
      if (localImgPayload) {
        const upImg = await uploadImageToServer(
          input.uid,
          localImgPayload,
          existingLocal?.imageMimeType ||
            existingLocal?.blob?.type ||
            'image/jpeg',
          cleanTitle,
          cleanCaption,
          existingLocal?.created || input.fallbackCreated || Date.now(),
        );
        return upImg.ok;
      }

      if (input.fallbackImageUrl) {
        try {
          const imgFetch = await fetch(input.fallbackImageUrl);
          if (imgFetch.ok) {
            const imgBlob = await imgFetch.blob();
            const imgBuf = await readBlobAsArrayBuffer(imgBlob);
            const payload = imgBuf && imgBuf.byteLength > 0 ? imgBuf : imgBlob;
            const mime = sanitizeMime(imgBlob.type, 'image/jpeg');
            const upImg = await uploadImageToServer(
              input.uid,
              payload,
              mime,
              cleanTitle,
              cleanCaption,
              input.fallbackCreated || Date.now(),
            );
            return upImg.ok;
          }
        } catch {
          // Ignore fallback fetch error
        }
      }
      return false;
    };

    if (input.newMusicFile) {
      const songTitle =
        input.musicTitle?.trim() ||
        stripFileExtension(input.newMusicFile.name) ||
        'Our Special Song';
      const musicPayload =
        newMusicBuf && newMusicBuf.byteLength > 0
          ? newMusicBuf
          : input.newMusicFile;
      const musicMime = newMusicMime || 'audio/mpeg';

      let audioRes = await uploadAudioToServer(
        input.uid,
        musicPayload,
        musicMime,
        songTitle,
      );
      if (!audioRes.ok && audioRes.status === 404) {
        const ensured = await ensureServerPhotoExists();
        if (ensured) {
          audioRes = await uploadAudioToServer(
            input.uid,
            musicPayload,
            musicMime,
            songTitle,
          );
        }
      }

      if (!audioRes.ok) {
        serverError = audioRes.error;
        notifyPhotosLibraryChanged();
        return {
          ok: savedLocally,
          error: savedLocally
            ? undefined
            : serverError || 'Failed to save replacement song.',
        };
      }
      savedOnServer = true;
    } else if (input.removeMusic) {
      const delRes = await fetch(
        `/api/photos/audio/${encodeURIComponent(input.uid)}`,
        {
          method: 'DELETE',
          headers: getAdminAuthHeaders(),
        },
      );
      savedOnServer = delRes.ok;
    }

    let patchRes = await fetch(`/api/photos/${encodeURIComponent(input.uid)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify({
        title: cleanTitle,
        caption: cleanCaption,
        ...(input.musicTitle !== undefined ? {musicTitle: input.musicTitle} : {}),
      }),
    });

    if (patchRes.status === 404) {
      const ensured = await ensureServerPhotoExists();
      if (ensured) {
        const localMus = existingLocal ? getRecordMusicBlob(existingLocal) : null;
        const localMusPayload = existingLocal?.musicData ?? localMus;
        if (localMusPayload && !input.removeMusic && !input.newMusicFile) {
          await uploadAudioToServer(
            input.uid,
            localMusPayload,
            existingLocal?.musicMimeType || localMus?.type || 'audio/mpeg',
            input.musicTitle?.trim() ||
              existingLocal?.musicTitle ||
              'Attached Song',
          );
        }
        patchRes = await fetch(`/api/photos/${encodeURIComponent(input.uid)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...getAdminAuthHeaders(),
          },
          body: JSON.stringify({
            title: cleanTitle,
            caption: cleanCaption,
            ...(input.musicTitle !== undefined
              ? {musicTitle: input.musicTitle}
              : {}),
          }),
        });
      }
    }

    if (patchRes.ok) {
      savedOnServer = true;
    } else if (!savedOnServer) {
      serverError = await readServerError(
        patchRes,
        'Could not update photo details on server.',
      );
    }
  } catch {
    serverError = 'Network error while updating photo.';
  }

  notifyPhotosLibraryChanged();
  if (!savedLocally && !savedOnServer) {
    return {
      ok: false,
      error: serverError || 'Could not save photo & music changes. Please try again.',
    };
  }
  return {ok: true};
}

export async function deletePhotoRecord(
  uid: string,
  localId?: number,
): Promise<void> {
  const localRec = await findLocalPhoto(uid, localId);
  if (localRec) {
    await removePhoto(localRec.id);
  }
  await markPhotoDeletedLocallyAndCloud(uid);

  let authHeaders: Record<string, string> = {};
  if (getAdminToken()) {
    authHeaders = getAdminAuthHeaders();
  } else {
    const fbUser = getCurrentFirebaseUser();
    if (isFirebaseAdminUser(fbUser) && fbUser) {
      try {
        const idToken = await fbUser.getIdToken();
        if (idToken) {
          authHeaders = {Authorization: `Bearer ${idToken}`};
        }
      } catch {
        // Proceed with Firestore/local deletion even if ID token fails
      }
    }
  }

  if (Object.keys(authHeaders).length > 0) {
    try {
      await fetch(`/api/photos/${encodeURIComponent(uid)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
    } catch {
      // Ignore offline error; Firestore deletedPhotoIds still keeps it hidden everywhere
    }
  }
  notifyPhotosLibraryChanged();
}
