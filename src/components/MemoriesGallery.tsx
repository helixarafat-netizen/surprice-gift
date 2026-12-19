import {
  ChangeEvent,
  CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  ImagePlus,
  Library,
  Lock,
  Music2,
  Pause,
  Pencil,
  Play,
  Save,
  Settings2,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {useMusic, usePhotoMusicProgress} from '../context/MusicContext';
import type {MusicTrackItem} from '../utils/audioDb';
import {
  AUDIO_FILE_ACCEPT,
  cloneFileToMemory,
  createPhotoWithMusic,
  deletePhotoRecord,
  type GalleryPhotoItem,
  IMAGE_FILE_ACCEPT,
  PHOTO_LIBRARY_CHANGED_EVENT,
  stripFileExtension,
  syncAndLoadPhotos,
  trackToAudioFile,
  updatePhotoWithMusic,
  validateAudioFile,
  validateImageFile,
} from '../utils/photoDb';

interface MemoriesGalleryProps {
  isAdmin: boolean;
  onOpenAdmin: () => void;
  onToast: (message: string) => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function EqualizerBars({
  playing,
  compact = false,
}: {
  playing: boolean;
  compact?: boolean;
}) {
  const bars = [
    {dur: '0.68s', del: '0s', idle: '35%'},
    {dur: '0.52s', del: '0.12s', idle: '65%'},
    {dur: '0.78s', del: '0.24s', idle: '45%'},
    {dur: '0.6s', del: '0.08s', idle: '55%'},
  ];

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-end gap-[2px] ${compact ? 'h-3' : 'h-4'}`}
    >
      {bars.map((b, i) => (
        <span
          key={i}
          style={
            {
              height: playing ? '100%' : b.idle,
              '--eq-dur': b.dur,
              '--eq-del': b.del,
            } as CSSProperties
          }
          className={`w-[3px] rounded-full bg-current transition-all ${
            playing ? 'animate-eq-bar' : 'opacity-70'
          }`}
        />
      ))}
    </span>
  );
}

export function MemoriesGallery({
  isAdmin,
  onOpenAdmin,
  onToast,
}: MemoriesGalleryProps) {
  const {
    playlistTracks,
    bgTracks,
    photoCurrentId,
    photoCurrentSrc,
    photoIsPlaying,
    photoVolume,
    photoAutoplayBlocked,
    photoError,
    openPhotoMusic,
    playPhotoMusic,
    pausePhotoMusic,
    stopPhotoMusic,
    togglePhotoMusicPlay,
    seekPhotoMusic,
    setPhotoVolume,
  } = useMusic();

  const {currentTime: photoCurrentTime, duration: photoDuration} =
    usePhotoMusicProgress();

  // Deduplicated saved audio tracks from app's Playlist + Background music
  const savedAppSongs = useMemo<MusicTrackItem[]>(() => {
    const map = new Map<string, MusicTrackItem>();
    for (const t of [...playlistTracks, ...bgTracks]) {
      if (t.url && !map.has(t.name.toLowerCase())) {
        map.set(t.name.toLowerCase(), t);
      }
    }
    return Array.from(map.values());
  }, [bgTracks, playlistTracks]);

  const [photos, setPhotos] = useState<GalleryPhotoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<GalleryPhotoItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  // Add Photo With Music modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addImageFile, setAddImageFile] = useState<File | null>(null);
  const [addImagePreviewUrl, setAddImagePreviewUrl] = useState<string | null>(
    null,
  );
  const [addTitle, setAddTitle] = useState('');
  const [addCaption, setAddCaption] = useState('');
  const [addMusicFile, setAddMusicFile] = useState<File | null>(null);
  const [addMusicPreviewUrl, setAddMusicPreviewUrl] = useState<string | null>(
    null,
  );
  const [addMusicTitle, setAddMusicTitle] = useState('');
  const [showAddSavedPicker, setShowAddSavedPicker] = useState(false);
  const [loadingSavedSong, setLoadingSavedSong] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [savingAdd, setSavingAdd] = useState(false);

  // Edit Photo & Music modal state
  const [editingPhoto, setEditingPhoto] = useState<GalleryPhotoItem | null>(
    null,
  );
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editMusicTitle, setEditMusicTitle] = useState('');
  const [editNewMusicFile, setEditNewMusicFile] = useState<File | null>(null);
  const [editMusicPreviewUrl, setEditMusicPreviewUrl] = useState<string | null>(
    null,
  );
  const [editRemoveMusic, setEditRemoveMusic] = useState(false);
  const [showEditSavedPicker, setShowEditSavedPicker] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal-only audio preview (JS Audio object so zero extra <audio> DOM tags exist)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewPlayingKey, setPreviewPlayingKey] = useState<
    'add' | 'edit' | null
  >(null);
  const lastVolumeRef = useRef<number>(photoVolume > 0 ? photoVolume : 0.9);
  const activePhotoSrcRef = useRef<string | null>(photoCurrentSrc);
  const addImageCloneRef = useRef<Promise<File> | null>(null);
  const addMusicCloneRef = useRef<Promise<File> | null>(null);
  const editMusicCloneRef = useRef<Promise<File> | null>(null);
  const addImagePreviewUrlRef = useRef<string | null>(null);
  const addMusicPreviewUrlRef = useRef<string | null>(null);
  const editMusicPreviewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    addImagePreviewUrlRef.current = addImagePreviewUrl;
  }, [addImagePreviewUrl]);
  useEffect(() => {
    addMusicPreviewUrlRef.current = addMusicPreviewUrl;
  }, [addMusicPreviewUrl]);
  useEffect(() => {
    editMusicPreviewUrlRef.current = editMusicPreviewUrl;
  }, [editMusicPreviewUrl]);

  useEffect(() => {
    activePhotoSrcRef.current = photoCurrentSrc;
  }, [photoCurrentSrc]);

  useEffect(() => {
    if (photoVolume > 0) {
      lastVolumeRef.current = photoVolume;
    }
  }, [photoVolume]);

  const stopPreviewAudio = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPreviewPlayingKey(null);
  }, []);

  const togglePreviewAudio = useCallback(
    (key: 'add' | 'edit', src: string | null) => {
      if (!src) return;
      if (previewPlayingKey === key && previewAudioRef.current) {
        stopPreviewAudio();
        return;
      }
      stopPreviewAudio();
      const audio = new Audio(src);
      previewAudioRef.current = audio;
      audio.onended = () => setPreviewPlayingKey(null);
      audio.onerror = () => {
        setPreviewPlayingKey(null);
        onToast('Could not preview this audio file.');
      };
      audio
        .play()
        .then(() => setPreviewPlayingKey(key))
        .catch(() => {
          setPreviewPlayingKey(null);
          onToast('Tap Play again to preview audio.');
        });
    },
    [onToast, previewPlayingKey, stopPreviewAudio],
  );

  const revokeItemUrls = useCallback(
    (items: GalleryPhotoItem[], keepSrc?: string | null) => {
      for (const item of items) {
        if (item.isImageBlobUrl && item.imageUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.imageUrl);
        }
        if (
          item.isMusicBlobUrl &&
          item.musicUrl &&
          item.musicUrl.startsWith('blob:') &&
          item.musicUrl !== keepSrc
        ) {
          URL.revokeObjectURL(item.musicUrl);
        }
      }
    },
    [],
  );

  const loadPhotos = useCallback(async () => {
    try {
      const items = await syncAndLoadPhotos();
      setPhotos((prev) => {
        revokeItemUrls(prev, activePhotoSrcRef.current);
        return items;
      });
    } catch {
      onToast('Photo storage is unavailable in this browser.');
    } finally {
      setLoading(false);
    }
  }, [onToast, revokeItemUrls]);

  useEffect(() => {
    void loadPhotos();
    const onLibraryChanged = () => {
      void loadPhotos();
    };
    window.addEventListener(PHOTO_LIBRARY_CHANGED_EVENT, onLibraryChanged);
    return () => {
      window.removeEventListener(PHOTO_LIBRARY_CHANGED_EVENT, onLibraryChanged);
    };
  }, [loadPhotos]);

  // Stop photo music and revoke blob URLs when leaving gallery
  const photosRef = useRef<GalleryPhotoItem[]>(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        stopPreviewAudio();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', stopPreviewAudio);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', stopPreviewAudio);
      stopPhotoMusic();
      stopPreviewAudio();
      revokeItemUrls(photosRef.current);
      if (addImagePreviewUrlRef.current) {
        URL.revokeObjectURL(addImagePreviewUrlRef.current);
      }
      if (addMusicPreviewUrlRef.current) {
        URL.revokeObjectURL(addMusicPreviewUrlRef.current);
      }
      if (editMusicPreviewUrlRef.current) {
        URL.revokeObjectURL(editMusicPreviewUrlRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openViewerAt = useCallback(
    (index: number) => {
      const target = photos[index];
      if (!target) return;
      setLightboxIndex(index);
      if (target.hasMusic && target.musicUrl) {
        void openPhotoMusic({
          photoId: target.uid,
          musicUrl: target.musicUrl,
          musicTitle: target.musicTitle || target.title,
        });
      } else {
        stopPhotoMusic();
      }
    },
    [openPhotoMusic, photos, stopPhotoMusic],
  );

  const closeViewer = useCallback(() => {
    setLightboxIndex(null);
    stopPhotoMusic();
  }, [stopPhotoMusic]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingPhoto || pendingDelete || addModalOpen) return;
      if (e.key === 'Escape') {
        closeViewer();
      } else if (e.key === 'ArrowRight' && photos.length > 0) {
        openViewerAt((lightboxIndex + 1) % photos.length);
      } else if (e.key === 'ArrowLeft' && photos.length > 0) {
        openViewerAt((lightboxIndex - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addModalOpen,
    closeViewer,
    editingPhoto,
    lightboxIndex,
    openViewerAt,
    pendingDelete,
    photos.length,
  ]);

  // Add modal handlers
  const resetAddForm = () => {
    stopPreviewAudio();
    if (addImagePreviewUrl) URL.revokeObjectURL(addImagePreviewUrl);
    if (addMusicPreviewUrl) URL.revokeObjectURL(addMusicPreviewUrl);
    addImageCloneRef.current = null;
    addMusicCloneRef.current = null;
    setAddImageFile(null);
    setAddImagePreviewUrl(null);
    setAddTitle('');
    setAddCaption('');
    setAddMusicFile(null);
    setAddMusicPreviewUrl(null);
    setAddMusicTitle('');
    setShowAddSavedPicker(false);
    setAddError(null);
  };

  const closeAddModal = () => {
    if (savingAdd) return;
    resetAddForm();
    setAddModalOpen(false);
  };

  const handleAddImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;

    const err = validateImageFile(file);
    if (err) {
      setAddError(err);
      onToast(err);
      return;
    }

    setAddError(null);
    if (addImagePreviewUrl) URL.revokeObjectURL(addImagePreviewUrl);
    setAddImageFile(file);
    setAddImagePreviewUrl(URL.createObjectURL(file));
    if (!addTitle.trim()) {
      setAddTitle(stripFileExtension(file.name));
    }
    const clonePromise = cloneFileToMemory(file);
    addImageCloneRef.current = clonePromise;
    void clonePromise.then((memFile) => {
      if (addImageCloneRef.current === clonePromise) {
        setAddImageFile(memFile);
      }
    });
  };

  const applyAddAudioFile = (file: File, preferredTitle?: string) => {
    stopPreviewAudio();
    setAddError(null);
    if (addMusicPreviewUrl) URL.revokeObjectURL(addMusicPreviewUrl);
    setAddMusicFile(file);
    setAddMusicPreviewUrl(URL.createObjectURL(file));
    setShowAddSavedPicker(false);
    setAddMusicTitle(
      preferredTitle || stripFileExtension(file.name) || 'Our Special Song',
    );
    const clonePromise = cloneFileToMemory(file);
    addMusicCloneRef.current = clonePromise;
    void clonePromise.then((memFile) => {
      if (addMusicCloneRef.current === clonePromise) {
        setAddMusicFile(memFile);
      }
    });
  };

  const handleAddMusicPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;

    const err = validateAudioFile(file);
    if (err) {
      setAddError(err);
      onToast(err);
      return;
    }
    applyAddAudioFile(file);
  };

  const handlePickSavedSongForAdd = async (track: MusicTrackItem) => {
    setLoadingSavedSong(true);
    try {
      const file = await trackToAudioFile(track);
      applyAddAudioFile(file, stripFileExtension(track.name) || track.name);
      onToast(`Selected "${track.name}" 🎵`);
    } catch {
      onToast('Could not attach that saved song.');
    } finally {
      setLoadingSavedSong(false);
    }
  };

  const clearAddMusic = () => {
    if (previewPlayingKey === 'add') stopPreviewAudio();
    if (addMusicPreviewUrl) URL.revokeObjectURL(addMusicPreviewUrl);
    addMusicCloneRef.current = null;
    setAddMusicFile(null);
    setAddMusicPreviewUrl(null);
    setAddMusicTitle('');
  };

  const saveAddedPhoto = async () => {
    if (!addImageFile) {
      setAddError('Please upload a photo (JPG, JPEG, PNG, or WEBP) first.');
      return;
    }
    const imgErr = validateImageFile(addImageFile);
    if (imgErr) {
      setAddError(imgErr);
      return;
    }
    if (addMusicFile) {
      const audErr = validateAudioFile(addMusicFile);
      if (audErr) {
        setAddError(audErr);
        return;
      }
    }

    setSavingAdd(true);
    setAddError(null);
    stopPreviewAudio();
    try {
      const safeImageFile = addImageCloneRef.current
        ? await addImageCloneRef.current
        : addImageFile;
      const safeMusicFile = addMusicFile
        ? addMusicCloneRef.current
          ? await addMusicCloneRef.current
          : addMusicFile
        : null;

      const res = await createPhotoWithMusic({
        imageFile: safeImageFile,
        title: addTitle,
        caption: addCaption,
        musicFile: safeMusicFile,
        musicTitle: addMusicTitle,
      });
      if (!res.savedLocally && !res.savedOnServer) {
        setAddError(
          res.error || 'Could not save photo. Storage may be full or unavailable.',
        );
        return;
      }
      const hadMusic = Boolean(safeMusicFile);
      resetAddForm();
      setAddModalOpen(false);
      await loadPhotos();
      onToast(hadMusic ? 'Photo with song added 💕🎵' : 'Photo added 📸');
    } catch {
      setAddError('Could not save photo. Please select the file again.');
    } finally {
      setSavingAdd(false);
    }
  };

  // Edit modal handlers
  const openEditModal = (photo: GalleryPhotoItem) => {
    stopPreviewAudio();
    if (editMusicPreviewUrl) URL.revokeObjectURL(editMusicPreviewUrl);
    editMusicCloneRef.current = null;
    setEditingPhoto(photo);
    setEditTitle(photo.title);
    setEditCaption(photo.caption);
    setEditMusicTitle(photo.musicTitle);
    setEditNewMusicFile(null);
    setEditMusicPreviewUrl(null);
    setEditRemoveMusic(false);
    setShowEditSavedPicker(false);
    setEditError(null);
  };

  const applyEditAudioFile = (file: File, preferredTitle?: string) => {
    stopPreviewAudio();
    setEditError(null);
    if (editMusicPreviewUrl) URL.revokeObjectURL(editMusicPreviewUrl);
    setEditNewMusicFile(file);
    setEditMusicPreviewUrl(URL.createObjectURL(file));
    setEditRemoveMusic(false);
    setShowEditSavedPicker(false);
    setEditMusicTitle(
      preferredTitle || stripFileExtension(file.name) || 'Our Special Song',
    );
    const clonePromise = cloneFileToMemory(file);
    editMusicCloneRef.current = clonePromise;
    void clonePromise.then((memFile) => {
      if (editMusicCloneRef.current === clonePromise) {
        setEditNewMusicFile(memFile);
      }
    });
  };

  const handleEditMusicPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;

    const err = validateAudioFile(file);
    if (err) {
      setEditError(err);
      onToast(err);
      return;
    }
    applyEditAudioFile(file);
  };

  const handlePickSavedSongForEdit = async (track: MusicTrackItem) => {
    setLoadingSavedSong(true);
    try {
      const file = await trackToAudioFile(track);
      applyEditAudioFile(file, stripFileExtension(track.name) || track.name);
      onToast(`Attached "${track.name}" — tap Save Changes 🎵`);
    } catch {
      onToast('Could not attach that saved song.');
    } finally {
      setLoadingSavedSong(false);
    }
  };

  const saveEditedPhoto = async () => {
    if (!editingPhoto) return;
    setSavingEdit(true);
    setEditError(null);
    stopPreviewAudio();
    try {
      const targetUid = editingPhoto.uid;
      const safeNewMusicFile = editNewMusicFile
        ? editMusicCloneRef.current
          ? await editMusicCloneRef.current
          : editNewMusicFile
        : null;
      const changedAudio = Boolean(safeNewMusicFile || editRemoveMusic);
      if (changedAudio && photoCurrentId === targetUid) {
        stopPhotoMusic();
      }
      const res = await updatePhotoWithMusic({
        uid: targetUid,
        localId: editingPhoto.localId,
        title: editTitle,
        caption: editCaption,
        musicTitle: editMusicTitle,
        newMusicFile: safeNewMusicFile,
        removeMusic: editRemoveMusic,
        fallbackImageUrl: editingPhoto.imageUrl,
        fallbackCreated: editingPhoto.created,
      });
      if (!res.ok) {
        setEditError(res.error || 'Could not update this photo.');
        return;
      }
      if (editMusicPreviewUrl) URL.revokeObjectURL(editMusicPreviewUrl);
      editMusicCloneRef.current = null;
      setEditingPhoto(null);
      setEditNewMusicFile(null);
      setEditMusicPreviewUrl(null);
      await loadPhotos();
      onToast('Photo & music updated 💗');
    } catch {
      setEditError('Could not update this photo. Please select the file again.');
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (photoCurrentId === pendingDelete.uid) {
        stopPhotoMusic();
      }
      await deletePhotoRecord(pendingDelete.uid, pendingDelete.localId);
      setPendingDelete(null);
      setLightboxIndex(null);
      await loadPhotos();
      onToast('Photo removed 💗');
    } catch {
      onToast('Could not delete this photo. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const activePhoto =
    lightboxIndex !== null && photos[lightboxIndex]
      ? photos[lightboxIndex]
      : null;

  const effectiveEditAudioPreview = editRemoveMusic
    ? null
    : editMusicPreviewUrl ||
      (editingPhoto?.hasMusic ? editingPhoto.musicUrl : null);

  const isActivePhotoPlaying =
    Boolean(activePhoto) &&
    photoCurrentId === activePhoto?.uid &&
    photoIsPlaying;

  return (
    <section id="memoriesSection" className="mt-3 sm:mt-4">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            Our favourite moments · Click a photo to hear its song
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold italic text-[#6a2c48] sm:text-4xl">
            Our Little Memories 📸
          </h2>
        </div>

        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetAddForm();
                setAddModalOpen(true);
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_8px_22px_rgba(201,59,107,0.26)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(201,59,107,0.34)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              <span>Add Photo &amp; Music</span>
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 py-2.5 text-xs font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
            >
              <Settings2 className="h-3.5 w-3.5 shrink-0 text-[#c93b6b]" />
              <span>Manage in Admin</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Admin login · Set Photo Music</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-[24px] border border-dashed border-[#eab4c9] bg-white/70 px-6 py-12 text-center text-sm text-[#9c657d]">
          Loading our memory wall...
        </div>
      ) : photos.length === 0 ? (
        <div className="rounded-[26px] border-2 border-dashed border-[#eab4c9] bg-white/75 px-6 py-12 text-center transition-colors duration-200 hover:border-[#d87ca0] hover:bg-white">
          <p className="text-base text-[#8f5770]">
            Your memory wall is waiting for its first photo. Add your favourite pictures together and attach a special song to each memory! 💕🎵
          </p>
          <div className="mt-4 flex justify-center">
            {isAdmin ? (
              <button
                type="button"
                onClick={() => {
                  resetAddForm();
                  setAddModalOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white shadow-md"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Add Photo &amp; Music</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white shadow-md"
              >
                <Lock className="h-4 w-4" />
                <span>Admin Login to Add Photo &amp; Music</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo, index) => {
            const tiltDeg = index % 2 === 0 ? '-1.4deg' : '1.4deg';
            const isCardPlaying =
              photoCurrentId === photo.uid && photoIsPlaying;

            return (
              <article
                key={photo.uid}
                style={{transform: `rotate(${tiltDeg})`}}
                className={`polaroid-card group relative rounded-[22px] border bg-white p-2.5 pb-3.5 transition-all ${
                  isCardPlaying
                    ? 'border-[#df5382] ring-2 ring-[#f38bb1]/60 shadow-[0_14px_34px_rgba(201,59,107,0.28)]'
                    : 'border-[#f6dce6] shadow-[0_10px_28px_rgba(173,72,112,0.12)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openViewerAt(index)}
                  className="relative block w-full cursor-pointer overflow-hidden rounded-[15px] bg-[#fdf2f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
                >
                  <img
                    src={photo.imageUrl}
                    alt={photo.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-44 w-full object-cover transition-transform duration-300 group-hover:scale-105 sm:h-52"
                  />

                  {/* Music indicator badge */}
                  {photo.hasMusic ? (
                    <span
                      className={`absolute bottom-2 left-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-md backdrop-blur-sm ${
                        isCardPlaying
                          ? 'bg-[#c93b6b] text-white'
                          : 'bg-white/92 text-[#7d3655]'
                      }`}
                    >
                      {isCardPlaying ? (
                        <EqualizerBars playing compact />
                      ) : (
                        <Music2 className="h-3 w-3 shrink-0 text-[#c93b6b]" />
                      )}
                      <span className="truncate">
                        {photo.musicTitle || 'Song'}
                      </span>
                    </span>
                  ) : null}

                  {isCardPlaying ? (
                    <span
                      aria-hidden="true"
                      className="animate-beat absolute top-2.5 left-2.5 grid h-7 w-7 place-items-center rounded-full bg-[#c93b6b]/90 text-white shadow-md"
                    >
                      <Heart className="h-3.5 w-3.5 fill-current" />
                    </span>
                  ) : null}
                </button>

                {isAdmin ? (
                  <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        openEditModal(photo);
                      }}
                      title="Edit photo & music"
                      aria-label={`Edit ${photo.title}`}
                      className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f4d2df] bg-white/95 text-[#7d3655] opacity-95 shadow-md transition-all duration-150 hover:scale-110 hover:bg-[#c93b6b] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setPendingDelete(photo);
                      }}
                      title="Delete photo"
                      aria-label={`Delete ${photo.title}`}
                      className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f4d2df] bg-white/95 text-[#b83666] opacity-95 shadow-md transition-all duration-150 hover:scale-110 hover:bg-[#c93b6b] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}

                <div className="mt-2.5 px-1 text-center">
                  <h3 className="line-clamp-1 font-display text-base font-bold text-[#5e2942] sm:text-lg">
                    {photo.title}
                  </h3>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#8f5770]">
                    {photo.caption}
                  </p>
                </div>

                {isAdmin ? (
                  <div className="mt-2.5 flex justify-center">
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        openEditModal(photo);
                      }}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3 text-[11px] font-semibold text-[#b8295c] hover:border-[#df6798] hover:bg-[#ffeaf2]"
                    >
                      <Music2 className="h-3 w-3 shrink-0" />
                      <span>
                        {photo.hasMusic ? 'Change Song' : 'Set Music'}
                      </span>
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox + Dedicated Photo Music Player */}
      {activePhoto && lightboxIndex !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#321321]/85 p-3 backdrop-blur-md sm:p-5"
          onClick={closeViewer}
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
        >
          <div
            className="animate-pop-in relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-y-auto overscroll-contain rounded-[28px] border border-white/20 bg-white p-3 shadow-2xl sm:p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeViewer}
              aria-label="Close photo viewer"
              className="absolute top-5 right-5 z-20 grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-white/95 text-[#6a2c48] shadow-md transition-transform hover:scale-105 hover:bg-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="relative overflow-hidden rounded-[20px] bg-[#fdf2f6]">
              <img
                src={activePhoto.imageUrl}
                alt={activePhoto.title}
                referrerPolicy="no-referrer"
                className="max-h-[54vh] w-full object-contain sm:max-h-[58vh]"
              />
              {photos.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      openViewerAt(
                        (lightboxIndex - 1 + photos.length) % photos.length,
                      )
                    }
                    aria-label="Previous photo"
                    className="absolute top-1/2 left-3 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/90 text-[#6a2c48] shadow-md transition-transform hover:scale-105"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openViewerAt((lightboxIndex + 1) % photos.length)
                    }
                    aria-label="Next photo"
                    className="absolute top-1/2 right-3 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/90 text-[#6a2c48] shadow-md transition-transform hover:scale-105"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              ) : null}
            </div>

            {/* Photo Details */}
            <div className="mt-3 flex flex-wrap items-start justify-between gap-2 px-1">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-xl font-bold text-[#6a2c48] sm:text-2xl">
                  {activePhoto.title}
                </h3>
                <p className="mt-0.5 text-sm text-[#7f4e64]">
                  {activePhoto.caption}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => openEditModal(activePhoto)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3 py-1 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit / Song</span>
                  </button>
                ) : null}
                <span className="text-xs font-medium text-[#9f657e] tabular-nums">
                  {lightboxIndex + 1} / {photos.length}
                </span>
              </div>
            </div>

            {/* Individual Photo Music Player */}
            {activePhoto.hasMusic ? (
              <div className="mt-3 rounded-2xl border border-[#f3cde0] bg-gradient-to-r from-[#fff6fa] via-[#fffafd] to-[#fff4f8] p-3.5 shadow-inner sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                        isActivePhotoPlaying
                          ? 'bg-gradient-to-br from-[#df5382] to-[#c93b6b] text-white shadow-[0_6px_16px_rgba(201,59,107,0.32)]'
                          : 'bg-[#ffe8f1] text-[#c93b6b]'
                      }`}
                    >
                      {isActivePhotoPlaying ? (
                        <EqualizerBars playing />
                      ) : (
                        <Music2 className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#b45b81] uppercase">
                        <span>
                          {isActivePhotoPlaying
                            ? 'Now Playing for This Photo'
                            : 'Attached Photo Song'}
                        </span>
                        {isActivePhotoPlaying ? (
                          <Heart className="animate-beat h-3 w-3 fill-[#c93b6b] text-[#c93b6b]" />
                        ) : null}
                      </p>
                      <p className="truncate text-sm font-bold text-[#5e2942]">
                        {activePhoto.musicTitle || 'Attached Song'}
                      </p>
                    </div>
                  </div>

                  {/* Playback Controls: Play/Pause + Stop */}
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (photoCurrentId === activePhoto.uid) {
                          void togglePhotoMusicPlay();
                        } else if (activePhoto.musicUrl) {
                          void openPhotoMusic({
                            photoId: activePhoto.uid,
                            musicUrl: activePhoto.musicUrl,
                            musicTitle:
                              activePhoto.musicTitle || activePhoto.title,
                          });
                        }
                      }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      {isActivePhotoPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>Play</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (photoCurrentId === activePhoto.uid) {
                          pausePhotoMusic();
                          seekPhotoMusic(0);
                        }
                      }}
                      aria-label="Stop photo music"
                      title="Stop song"
                      className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                    >
                      <Square className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Browser Autoplay Prompt or Audio Error */}
                {photoAutoplayBlocked && photoCurrentId === activePhoto.uid ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f2bdd2] bg-white px-3 py-2 text-xs text-[#6a2c48]">
                    <span>
                      Tap Play to start this photo&apos;s song in your browser.
                    </span>
                    <button
                      type="button"
                      onClick={() => void playPhotoMusic()}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#c93b6b] px-3 text-[11px] font-semibold text-white"
                    >
                      <Play className="h-3 w-3" />
                      <span>Tap to Play</span>
                    </button>
                  </div>
                ) : null}

                {photoError && photoCurrentId === activePhoto.uid ? (
                  <p
                    className="mt-2 text-xs font-semibold text-[#c93b6b]"
                    role="alert"
                  >
                    {photoError}
                  </p>
                ) : null}

                {/* Seekable Progress Bar + Time + Volume Control */}
                <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
                  <div className="flex flex-1 items-center gap-2.5">
                    <span className="w-10 shrink-0 text-right text-[11px] font-semibold text-[#7d3655] tabular-nums">
                      {photoCurrentId === activePhoto.uid
                        ? formatTime(photoCurrentTime)
                        : '0:00'}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={
                        photoCurrentId === activePhoto.uid && photoDuration > 0
                          ? photoDuration
                          : 100
                      }
                      step={0.25}
                      value={
                        photoCurrentId === activePhoto.uid
                          ? Math.min(
                              photoCurrentTime,
                              photoDuration > 0 ? photoDuration : 100,
                            )
                          : 0
                      }
                      disabled={
                        photoCurrentId !== activePhoto.uid ||
                        photoDuration <= 0
                      }
                      onChange={(e) => seekPhotoMusic(Number(e.target.value))}
                      aria-label="Photo music progress"
                      className="h-1.5 flex-1 cursor-pointer accent-[#c93b6b] disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <span className="w-10 shrink-0 text-[11px] font-semibold text-[#7d3655] tabular-nums">
                      {photoCurrentId === activePhoto.uid && photoDuration > 0
                        ? formatTime(photoDuration)
                        : '0:00'}
                    </span>
                  </div>

                  {/* Independent Photo Volume Slider */}
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoVolume(
                          photoVolume > 0 ? 0 : lastVolumeRef.current,
                        )
                      }
                      aria-label={
                        photoVolume > 0
                          ? 'Mute photo song'
                          : 'Unmute photo song'
                      }
                      className="grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] hover:text-[#b8295c]"
                    >
                      {photoVolume > 0 ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={photoVolume}
                      onChange={(e) => setPhotoVolume(Number(e.target.value))}
                      aria-label="Photo music volume"
                      className="h-1.5 w-24 cursor-pointer accent-[#c93b6b]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-[#f2d6e2] bg-[#fffafd] px-3.5 py-2.5 text-xs text-[#9c657d]">
                <span className="flex items-center gap-1.5">
                  <Music2 className="h-3.5 w-3.5 text-[#c93b6b]/70" />
                  <span>No song attached to this photo</span>
                </span>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => openEditModal(activePhoto)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3.5 text-xs font-semibold text-white shadow-sm"
                  >
                    <Music2 className="h-3 w-3" />
                    <span>Set Music for Photo</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      closeViewer();
                      onOpenAdmin();
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#b8295c]"
                  >
                    <Lock className="h-3 w-3" />
                    <span>Admin login to set music</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Add Photo With Music Modal (z-[70] so it always layers above Lightbox) */}
      {addModalOpen ? (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-[#3d1828]/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Add photo with music"
          onClick={closeAddModal}
        >
          <div
            className="animate-pop-in max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-[28px] border border-[#f5d5e1] bg-[#fffdfd] p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#f4d6e2] pb-3">
              <div>
                <h3 className="font-display text-2xl font-bold italic text-[#6a2c48] sm:text-3xl">
                  Add Photo &amp; Song 💗
                </h3>
                <p className="text-xs text-[#8f5770]">
                  JPG, JPEG, PNG, WEBP · Optional MP3 / WAV / M4A song
                </p>
              </div>
              <button
                type="button"
                onClick={closeAddModal}
                aria-label="Close"
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#8f5770] hover:bg-[#fff0f6] hover:text-[#b8295c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* 1. Upload Photo (Required) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
                <div className="space-y-2">
                  <div className="grid h-36 w-full place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-[#eab4c9] bg-[#fff5f9]">
                    {addImagePreviewUrl ? (
                      <img
                        src={addImagePreviewUrl}
                        alt="Photo preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="px-2 text-center text-[11px] text-[#9c657d]">
                        <ImagePlus className="mx-auto mb-1 h-6 w-6 text-[#c93b6b]" />
                        <span>Photo Preview</span>
                      </div>
                    )}
                  </div>
                  <label className="no-glass relative flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#b8295c] shadow-sm hover:border-[#df6798] hover:bg-[#fff5f9]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{addImageFile ? 'Change Photo' : 'Upload Photo *'}</span>
                    <input
                      type="file"
                      accept={IMAGE_FILE_ACCEPT}
                      onChange={handleAddImagePick}
                      className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  {/* 2. Photo Title */}
                  <div>
                    <label
                      htmlFor="gallery-add-title"
                      className="mb-1 block text-xs font-semibold text-[#6a2c48]"
                    >
                      Photo Title
                    </label>
                    <input
                      id="gallery-add-title"
                      type="text"
                      maxLength={120}
                      value={addTitle}
                      onChange={(e) => setAddTitle(e.target.value)}
                      placeholder="e.g., Our First Meeting"
                      className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                    />
                  </div>

                  {/* 3. Photo Description / Caption */}
                  <div>
                    <label
                      htmlFor="gallery-add-caption"
                      className="mb-1 block text-xs font-semibold text-[#6a2c48]"
                    >
                      Photo Description or Caption
                    </label>
                    <textarea
                      id="gallery-add-caption"
                      rows={2}
                      maxLength={500}
                      value={addCaption}
                      onChange={(e) => setAddCaption(e.target.value)}
                      placeholder="Write a sweet memory here... 💕"
                      className="w-full resize-none rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3 py-2 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Upload Music (Optional) + Saved Songs + 5. Music Title + Preview */}
              <div className="rounded-2xl border border-[#f4d6e2] bg-[#fff8fb] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#6a2c48]">
                    <Music2 className="h-3.5 w-3.5 text-[#c93b6b]" />
                    <span>Upload Music (Optional)</span>
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {addMusicPreviewUrl ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            togglePreviewAudio('add', addMusicPreviewUrl)
                          }
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3 text-xs font-semibold text-white"
                        >
                          {previewPlayingKey === 'add' ? (
                            <>
                              <Pause className="h-3 w-3" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3" />
                              <span>Preview</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={clearAddMusic}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-2.5 text-xs font-semibold text-[#8f5770] hover:text-[#b8295c]"
                        >
                          <X className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      </>
                    ) : null}

                    <label className="no-glass relative inline-flex h-8 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#b8295c] hover:border-[#df6798]">
                      <Upload className="h-3 w-3" />
                      <span>
                        {addMusicFile ? 'Replace Song' : 'Upload Audio'}
                      </span>
                      <input
                        type="file"
                        accept={AUDIO_FILE_ACCEPT}
                        onChange={handleAddMusicPick}
                        className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>

                    <label className="no-glass relative inline-flex h-8 cursor-pointer items-center gap-1 overflow-hidden rounded-full border border-[#f2c8d8] bg-white px-2.5 text-xs font-semibold text-[#7d3655] hover:border-[#df6798]">
                      <span>Browse Files</span>
                      <input
                        type="file"
                        onChange={handleAddMusicPick}
                        className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>

                    {savedAppSongs.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowAddSavedPicker((prev) => !prev)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655] hover:border-[#df6798]"
                      >
                        <Library className="h-3 w-3" />
                        <span>Saved Songs ({savedAppSongs.length})</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {showAddSavedPicker && savedAppSongs.length > 0 ? (
                  <div className="mt-2.5 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#f4dce6] bg-white p-2">
                    <p className="px-1 text-[11px] font-semibold text-[#8f5770]">
                      Tap any saved song to attach:
                    </p>
                    {savedAppSongs.map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        disabled={loadingSavedSong}
                        onClick={() => void handlePickSavedSongForAdd(track)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-transparent px-2.5 py-1.5 text-left text-xs font-medium text-[#5e2942] hover:border-[#f2c8d8] hover:bg-[#fff5f9]"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Music2 className="h-3 w-3 shrink-0 text-[#c93b6b]" />
                          <span className="truncate">{track.name}</span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-[#c93b6b]">
                          Use
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {addMusicFile ? (
                  <div className="mt-3">
                    <label
                      htmlFor="gallery-add-music-title"
                      className="mb-1 block text-xs font-semibold text-[#7f4e64]"
                    >
                      Music Title
                    </label>
                    <input
                      id="gallery-add-music-title"
                      type="text"
                      maxLength={120}
                      value={addMusicTitle}
                      onChange={(e) => setAddMusicTitle(e.target.value)}
                      placeholder="Song title..."
                      className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                    />
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[#9c657d]">
                    Optional: upload MP3, WAV, M4A, OGG, AAC or pick a saved song.
                  </p>
                )}
              </div>

              {addError ? (
                <p className="text-xs font-semibold text-[#c93b6b]" role="alert">
                  {addError}
                </p>
              ) : null}
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={closeAddModal}
                disabled={savingAdd}
                className="cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 py-2 text-sm font-medium text-[#7c485f] hover:bg-[#fff2f7]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveAddedPhoto()}
                disabled={savingAdd || !addImageFile}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.28)] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{savingAdd ? 'Saving...' : 'Save Photo'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Edit Existing Photo & Music Modal (z-[70] so it ALWAYS renders ABOVE the z-50 Lightbox!) */}
      {editingPhoto ? (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-[#3d1828]/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit photo and music"
          onClick={() => {
            if (savingEdit) return;
            stopPreviewAudio();
            setEditingPhoto(null);
          }}
        >
          <div
            className="animate-pop-in max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-[26px] border border-[#f5d5e1] bg-white p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#f4d6e2] pb-3">
              <h3 className="font-display text-2xl font-bold italic text-[#6a2c48]">
                Set Photo &amp; Music 🎵
              </h3>
              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setEditingPhoto(null);
                }}
                aria-label="Close"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-[#8f5770] hover:bg-[#fff0f6] hover:text-[#b8295c]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6a2c48]">
                  Photo Title
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Photo title..."
                  className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6a2c48]">
                  Photo Description / Caption
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  placeholder="Write whatever you want..."
                  className="w-full resize-none rounded-2xl border border-[#f0c5d6] bg-[#fff8fb] p-3 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                />
              </div>

              {/* Song Edit Section */}
              <div className="rounded-2xl border border-[#f2c8d8] bg-[#fff8fb] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#6a2c48]">
                    <Music2 className="h-3.5 w-3.5 text-[#c93b6b]" />
                    <span>
                      {editRemoveMusic
                        ? 'Song will be removed'
                        : editNewMusicFile
                          ? 'New song ready'
                          : editingPhoto.hasMusic
                            ? 'Attached song'
                            : 'No song attached'}
                    </span>
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {effectiveEditAudioPreview ? (
                      <button
                        type="button"
                        onClick={() =>
                          togglePreviewAudio('edit', effectiveEditAudioPreview)
                        }
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3 text-[11px] font-semibold text-white"
                      >
                        {previewPlayingKey === 'edit' ? (
                          <>
                            <Pause className="h-3 w-3" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            <span>Preview</span>
                          </>
                        )}
                      </button>
                    ) : null}

                    <label className="no-glass relative inline-flex h-8 cursor-pointer items-center gap-1 overflow-hidden rounded-full border border-[#f2c8d8] bg-white px-3 text-[11px] font-semibold text-[#b8295c] hover:border-[#df6798]">
                      <Upload className="h-3 w-3" />
                      <span>
                        {editingPhoto.hasMusic || editNewMusicFile
                          ? 'Upload New'
                          : 'Upload Audio'}
                      </span>
                      <input
                        type="file"
                        accept={AUDIO_FILE_ACCEPT}
                        onChange={handleEditMusicPick}
                        className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>

                    <label className="no-glass relative inline-flex h-8 cursor-pointer items-center gap-1 overflow-hidden rounded-full border border-[#f2c8d8] bg-white px-2.5 text-[11px] font-semibold text-[#7d3655] hover:border-[#df6798]">
                      <span>Browse Files</span>
                      <input
                        type="file"
                        onChange={handleEditMusicPick}
                        className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>

                    {savedAppSongs.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowEditSavedPicker((prev) => !prev)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-3 text-[11px] font-semibold text-[#7d3655] hover:border-[#df6798]"
                      >
                        <Library className="h-3 w-3" />
                        <span>Saved Songs ({savedAppSongs.length})</span>
                      </button>
                    ) : null}

                    {(editingPhoto.hasMusic || editNewMusicFile) &&
                    !editRemoveMusic ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (previewPlayingKey === 'edit') stopPreviewAudio();
                          setEditNewMusicFile(null);
                          if (editMusicPreviewUrl) {
                            URL.revokeObjectURL(editMusicPreviewUrl);
                            setEditMusicPreviewUrl(null);
                          }
                          setEditRemoveMusic(true);
                          setEditMusicTitle('');
                        }}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-2.5 text-[11px] font-semibold text-[#8f5770] hover:text-[#b8295c]"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {showEditSavedPicker && savedAppSongs.length > 0 ? (
                  <div className="mt-2.5 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#f4dce6] bg-white p-2">
                    <p className="px-1 text-[11px] font-semibold text-[#8f5770]">
                      Tap any saved song to attach:
                    </p>
                    {savedAppSongs.map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        disabled={loadingSavedSong}
                        onClick={() => void handlePickSavedSongForEdit(track)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-transparent px-2.5 py-1.5 text-left text-xs font-medium text-[#5e2942] hover:border-[#f2c8d8] hover:bg-[#fff5f9]"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Music2 className="h-3 w-3 shrink-0 text-[#c93b6b]" />
                          <span className="truncate">{track.name}</span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-[#c93b6b]">
                          Use
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {!editRemoveMusic &&
                (editingPhoto.hasMusic || editNewMusicFile) ? (
                  <div className="mt-2.5">
                    <label className="mb-1 block text-[11px] font-semibold text-[#7f4e64]">
                      Music Title
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={editMusicTitle}
                      onChange={(e) => setEditMusicTitle(e.target.value)}
                      className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                    />
                  </div>
                ) : null}
              </div>

              {editError ? (
                <p className="text-xs font-semibold text-[#c93b6b]" role="alert">
                  {editError}
                </p>
              ) : null}
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setEditingPhoto(null);
                }}
                disabled={savingEdit}
                className="cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 py-2 text-sm font-medium text-[#7c485f] hover:bg-[#fff3f8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveEditedPhoto()}
                disabled={savingEdit}
                className="cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2 text-sm font-semibold text-white shadow-md hover:-translate-y-0.5 disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes 💗'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation Modal (z-[70] above Lightbox) */}
      {pendingDelete ? (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-[#3d1828]/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-pop-in w-full max-w-sm rounded-[26px] border border-[#f5d5e1] bg-white p-6 shadow-2xl">
            <h3 className="font-display text-2xl font-bold text-[#6a2c48]">
              Remove this memory?
            </h3>
            <p className="mt-2 text-sm text-[#7f4e64]">
              Remove &ldquo;{pendingDelete.title}&rdquo;
              {pendingDelete.hasMusic ? ' and its attached song' : ''} from your
              memory wall?
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
                className="cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 py-2 text-sm font-medium text-[#7c485f] transition-colors hover:bg-[#fff3f8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={deleting}
                className="cursor-pointer rounded-full bg-[#c93b6b] px-5 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#b22e5a]"
              >
                {deleting ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
