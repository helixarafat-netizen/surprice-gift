export interface StoredPhoto {
  id: number;
  uid?: string;
  blob: Blob;
  name: string;
  title?: string;
  caption?: string;
  musicBlob?: Blob | null;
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
]);
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;
const ALLOWED_AUDIO_EXT =
  /\.(mp3|wav|ogg|m4a|aac|flac|webm|opus|3gp|amr|mp4|wma|mpga|m4b)$/i;

export const IMAGE_FILE_ACCEPT = 'image/*';
export const AUDIO_FILE_ACCEPT = 'audio/*';

export function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').trim();
}

export function validateImageFile(file: File): string | null {
  if (!file || file.size === 0) {
    return 'Selected photo file is empty.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Photo is too large (max 25 MB).';
  }
  const type = (file.type || '').toLowerCase();
  const hasKnownMime = ALLOWED_IMAGE_MIME.has(type) || type.startsWith('image/');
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
    type === 'application/ogg';
  const isAndroidOpaqueFile =
    (!type || type === 'application/octet-stream') &&
    (validExt || !file.name.includes('.'));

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
  const blob = await res.blob();
  const mime = track.mimeType || blob.type || 'audio/mpeg';
  const safeName = track.name || 'saved-song.mp3';
  return new File([blob], safeName, {type: mime});
}

export function createPhotoUid(): string {
  return `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function deriveLegacyUid(record: StoredPhoto): string {
  return record.uid || `photo_${record.created || 0}_${record.id}`;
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

async function normalizeToMemoryBlob(
  blob: Blob,
  fallbackMime: string,
): Promise<Blob> {
  const mime = blob.type || fallbackMime;
  const buf = await blob.arrayBuffer();
  return new Blob([buf], {type: mime});
}

async function uploadImageToServer(
  uid: string,
  blob: Blob,
  title: string,
  caption: string,
  created: number,
): Promise<{ok: boolean; status: number}> {
  try {
    const buf = await blob.arrayBuffer();
    const res = await fetch(`/api/photos/image/${encodeURIComponent(uid)}`, {
      method: 'POST',
      headers: {
        'Content-Type': blob.type || 'image/jpeg',
        'x-photo-mime': blob.type || 'image/jpeg',
        'x-photo-title': encodeURIComponent(title),
        'x-photo-caption': encodeURIComponent(caption),
        'x-photo-created': String(created),
      },
      body: buf,
    });
    return {ok: res.ok, status: res.status};
  } catch {
    return {ok: false, status: 0};
  }
}

async function uploadAudioToServer(
  uid: string,
  blob: Blob,
  musicTitle: string,
): Promise<{ok: boolean; status: number}> {
  try {
    const buf = await blob.arrayBuffer();
    const res = await fetch(`/api/photos/audio/${encodeURIComponent(uid)}`, {
      method: 'POST',
      headers: {
        'Content-Type': blob.type || 'audio/mpeg',
        'x-music-mime': blob.type || 'audio/mpeg',
        'x-music-title': encodeURIComponent(musicTitle),
      },
      body: buf,
    });
    return {ok: res.ok, status: res.status};
  } catch {
    return {ok: false, status: 0};
  }
}

function localRecordToGalleryItem(
  rec: StoredPhoto,
  serverOverride?: ServerPhotoItem,
): GalleryPhotoItem {
  const uid = deriveLegacyUid(rec);
  const defaultTitle =
    rec.title?.trim() || stripFileExtension(rec.name) || 'Sweet Memory';
  const defaultCaption = rec.caption?.trim() || 'A sweet memory ♡';

  const title = serverOverride?.title?.trim() || defaultTitle;
  const caption = serverOverride?.caption?.trim() || defaultCaption;

  const hasLocalMusic = Boolean(rec.musicBlob);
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
      rec.musicBlob &&
      (!serverOverride ||
        !serverOverride.hasMusic ||
        serverOverride.musicSize === 0 ||
        rec.musicBlob.size === serverOverride.musicSize)
    ) {
      musicUrl = URL.createObjectURL(rec.musicBlob);
      isMusicBlobUrl = true;
    } else if (serverOverride?.musicUrl) {
      musicUrl = serverOverride.musicUrl;
      isMusicBlobUrl = false;
    } else if (rec.musicBlob) {
      musicUrl = URL.createObjectURL(rec.musicBlob);
      isMusicBlobUrl = true;
    }
  }

  return {
    uid,
    localId: rec.id,
    name: rec.name,
    title,
    caption,
    imageUrl: URL.createObjectURL(rec.blob),
    isImageBlobUrl: true,
    hasMusic,
    musicTitle,
    musicUrl,
    isMusicBlobUrl,
    musicMimeType:
      serverOverride?.musicMimeType ?? rec.musicMimeType ?? rec.musicBlob?.type ?? null,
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

  const localByUid = new Map<string, StoredPhoto>(
    localRecords.map((r) => [deriveLegacyUid(r), r]),
  );

  try {
    const res = await fetch('/api/photos', {cache: 'no-store'});
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        photos?: ServerPhotoItem[];
      };
      const serverPhotos = Array.isArray(data.photos) ? data.photos : [];
      const serverByUid = new Map<string, ServerPhotoItem>(
        serverPhotos.map((p) => [p.id, p]),
      );

      const items: GalleryPhotoItem[] = [];
      const handledUids = new Set<string>();

      for (const sp of serverPhotos) {
        handledUids.add(sp.id);
        const localRec = localByUid.get(sp.id);
        if (localRec) {
          // Cache missing or updated audio locally if server has music
          const needsAudioSyncFromServer =
            sp.hasMusic &&
            Boolean(sp.musicUrl) &&
            (!localRec.musicBlob ||
              (sp.musicSize > 0 && localRec.musicBlob.size !== sp.musicSize));

          if (needsAudioSyncFromServer && sp.musicUrl) {
            void fetch(sp.musicUrl)
              .then((r) => (r.ok ? r.blob() : null))
              .then((audioBlob) => {
                if (!audioBlob || audioBlob.size === 0) return;
                return putLocalPhotoRecord({
                  ...localRec,
                  title: sp.title,
                  caption: sp.caption,
                  musicBlob: audioBlob,
                  musicTitle: sp.musicTitle,
                  musicMimeType: sp.musicMimeType || audioBlob.type || 'audio/mpeg',
                });
              })
              .catch(() => {});
          } else if (!sp.hasMusic && localRec.musicBlob) {
            // Local has unsynced music -> upload to server in background
            void uploadAudioToServer(
              sp.id,
              localRec.musicBlob,
              localRec.musicTitle || 'Attached Song',
            );
          }
          items.push(localRecordToGalleryItem(localRec, sp));
        } else {
          // Server-only photo: render via streaming URLs and cache in IndexedDB in background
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
            fetch(sp.imageUrl).then((r) => (r.ok ? r.blob() : null)),
            sp.hasMusic && sp.musicUrl
              ? fetch(sp.musicUrl).then((r) => (r.ok ? r.blob() : null))
              : Promise.resolve(null),
          ])
            .then(([imgBlob, audBlob]) => {
              if (!imgBlob || imgBlob.size === 0) return;
              return addPhoto({
                uid: sp.id,
                blob: imgBlob,
                name: sp.title || 'Sweet Memory',
                title: sp.title || 'Sweet Memory',
                caption: sp.caption || 'A sweet memory ♡',
                musicBlob: audBlob,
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
        if (handledUids.has(uid) || serverByUid.has(uid)) continue;
        const item = localRecordToGalleryItem(lr);
        items.push(item);

        void (async () => {
          const uploadedImg = await uploadImageToServer(
            uid,
            lr.blob,
            item.title,
            item.caption,
            item.created,
          );
          if (uploadedImg.ok && lr.musicBlob) {
            await uploadAudioToServer(
              uid,
              lr.musicBlob,
              item.musicTitle || 'Attached Song',
            );
          }
        })();
      }

      return items.sort((a, b) => a.created - b.created);
    }
  } catch {
    // Offline fallback to IndexedDB
  }

  return localRecords
    .map((rec) => localRecordToGalleryItem(rec))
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

  const imageBlob = await normalizeToMemoryBlob(input.imageFile, 'image/jpeg');
  const musicBlob = input.musicFile
    ? await normalizeToMemoryBlob(input.musicFile, 'audio/mpeg')
    : null;

  const localId = await addPhoto({
    uid,
    blob: imageBlob,
    name: input.imageFile.name,
    title: cleanTitle,
    caption: cleanCaption,
    musicBlob,
    musicTitle: cleanMusicTitle,
    musicMimeType: musicBlob ? musicBlob.type || 'audio/mpeg' : null,
    created,
  });

  let savedOnServer = false;
  const imgRes = await uploadImageToServer(
    uid,
    imageBlob,
    cleanTitle,
    cleanCaption,
    created,
  );
  if (imgRes.ok) {
    if (musicBlob) {
      const audRes = await uploadAudioToServer(uid, musicBlob, cleanMusicTitle);
      savedOnServer = audRes.ok;
    } else {
      savedOnServer = true;
    }
  }

  notifyPhotosLibraryChanged();
  return {
    uid,
    savedLocally: localId !== null,
    savedOnServer,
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
}): Promise<{ok: boolean; error?: string}> {
  const cleanTitle = input.title.trim() || 'Sweet Memory';
  const cleanCaption = input.caption.trim() || 'A sweet memory ♡';

  const normalizedNewMusicBlob = input.newMusicFile
    ? await normalizeToMemoryBlob(input.newMusicFile, 'audio/mpeg')
    : null;

  const existingLocal = await findLocalPhoto(input.uid, input.localId);
  let savedLocally = false;

  if (existingLocal) {
    const nextMusicBlob = input.removeMusic
      ? null
      : normalizedNewMusicBlob
        ? normalizedNewMusicBlob
        : (existingLocal.musicBlob ?? null);

    const nextMusicTitle = input.removeMusic
      ? ''
      : input.newMusicFile
        ? input.musicTitle?.trim() ||
          stripFileExtension(input.newMusicFile.name) ||
          'Our Special Song'
        : nextMusicBlob
          ? input.musicTitle?.trim() || existingLocal.musicTitle || 'Attached Song'
          : '';

    const nextMusicMimeType = input.removeMusic
      ? null
      : normalizedNewMusicBlob
        ? normalizedNewMusicBlob.type || 'audio/mpeg'
        : existingLocal.musicMimeType ?? null;

    savedLocally = await putLocalPhotoRecord({
      ...existingLocal,
      uid: input.uid,
      title: cleanTitle,
      caption: cleanCaption,
      musicBlob: nextMusicBlob,
      musicTitle: nextMusicTitle,
      musicMimeType: nextMusicMimeType,
    });
  }

  // Sync changes to server (if photo is missing on server, upload image first and retry)
  let savedOnServer = false;
  try {
    const ensureServerPhotoExists = async (): Promise<boolean> => {
      if (!existingLocal?.blob) return false;
      const upImg = await uploadImageToServer(
        input.uid,
        existingLocal.blob,
        cleanTitle,
        cleanCaption,
        existingLocal.created || Date.now(),
      );
      return upImg.ok;
    };

    if (normalizedNewMusicBlob && input.newMusicFile) {
      const songTitle =
        input.musicTitle?.trim() ||
        stripFileExtension(input.newMusicFile.name) ||
        'Our Special Song';

      let audioRes = await uploadAudioToServer(
        input.uid,
        normalizedNewMusicBlob,
        songTitle,
      );
      if (!audioRes.ok && audioRes.status === 404) {
        const ensured = await ensureServerPhotoExists();
        if (ensured) {
          audioRes = await uploadAudioToServer(
            input.uid,
            normalizedNewMusicBlob,
            songTitle,
          );
        }
      }

      if (!audioRes.ok) {
        notifyPhotosLibraryChanged();
        return {
          ok: savedLocally,
          error: savedLocally
            ? undefined
            : 'Failed to save replacement song.',
        };
      }
      savedOnServer = true;
    } else if (input.removeMusic) {
      const delRes = await fetch(
        `/api/photos/audio/${encodeURIComponent(input.uid)}`,
        {
          method: 'DELETE',
        },
      );
      savedOnServer = delRes.ok;
    }

    let patchRes = await fetch(`/api/photos/${encodeURIComponent(input.uid)}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        title: cleanTitle,
        caption: cleanCaption,
        ...(input.musicTitle !== undefined ? {musicTitle: input.musicTitle} : {}),
      }),
    });

    if (patchRes.status === 404 && existingLocal?.blob) {
      const ensured = await ensureServerPhotoExists();
      if (ensured) {
        if (existingLocal.musicBlob && !input.removeMusic && !normalizedNewMusicBlob) {
          await uploadAudioToServer(
            input.uid,
            existingLocal.musicBlob,
            input.musicTitle?.trim() ||
              existingLocal.musicTitle ||
              'Attached Song',
          );
        }
        patchRes = await fetch(`/api/photos/${encodeURIComponent(input.uid)}`, {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json'},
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
    }
  } catch {
    // Offline or network issue - local IndexedDB still holds changes if savedLocally
  }

  notifyPhotosLibraryChanged();
  if (!savedLocally && !savedOnServer) {
    return {
      ok: false,
      error: 'Could not save photo & music changes. Please try again.',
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
  try {
    await fetch(`/api/photos/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    });
  } catch {
    // Ignore offline error
  }
  notifyPhotosLibraryChanged();
}
