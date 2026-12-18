import {
  ChangeEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Camera,
  ImagePlus,
  Library,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {useMusic} from '../context/MusicContext';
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

interface AdminPhotoManagerProps {
  onToast: (message: string) => void;
  onOpenGallery: () => void;
}

export function AdminPhotoManager({
  onToast,
  onOpenGallery,
}: AdminPhotoManagerProps) {
  const {playlistTracks, bgTracks, photoCurrentId, photoCurrentSrc, stopPhotoMusic} =
    useMusic();
  const [photos, setPhotos] = useState<GalleryPhotoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const activePhotoSrcRef = useRef<string | null>(photoCurrentSrc);

  useEffect(() => {
    activePhotoSrcRef.current = photoCurrentSrc;
  }, [photoCurrentSrc]);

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

  // Sub-view switcher so Android users immediately see existing photos to set music on, or switch to Add New Photo in 1 tap
  const [subTab, setSubTab] = useState<'existing' | 'add'>('existing');
  const hasUserSwitchedTabRef = useRef(false);
  const editSectionRef = useRef<HTMLDivElement | null>(null);

  // Add New Photo form state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [captionDraft, setCaptionDraft] = useState('');
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicPreviewUrl, setMusicPreviewUrl] = useState<string | null>(null);
  const [musicTitleDraft, setMusicTitleDraft] = useState('');
  const [showNewSavedPicker, setShowNewSavedPicker] = useState(false);
  const [loadingSavedSong, setLoadingSavedSong] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingNew, setSavingNew] = useState(false);

  // Edit Existing Photo form state
  const [editingPhoto, setEditingPhoto] = useState<GalleryPhotoItem | null>(null);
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

  // Delete confirmation state
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);

  // Refs for immediate file-to-memory cloning & safe preview URL cleanup
  const newImageCloneRef = useRef<Promise<File> | null>(null);
  const newMusicCloneRef = useRef<Promise<File> | null>(null);
  const editMusicCloneRef = useRef<Promise<File> | null>(null);
  const imagePreviewUrlRef = useRef<string | null>(null);
  const musicPreviewUrlRef = useRef<string | null>(null);
  const editMusicPreviewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    imagePreviewUrlRef.current = imagePreviewUrl;
  }, [imagePreviewUrl]);
  useEffect(() => {
    musicPreviewUrlRef.current = musicPreviewUrl;
  }, [musicPreviewUrl]);
  useEffect(() => {
    editMusicPreviewUrlRef.current = editMusicPreviewUrl;
  }, [editMusicPreviewUrl]);

  // Lightweight preview audio player (kept out of DOM to avoid duplicate <audio> tags)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewPlayingKey, setPreviewPlayingKey] = useState<
    'new' | 'edit' | null
  >(null);

  const stopPreviewAudio = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPreviewPlayingKey(null);
  }, []);

  const togglePreviewAudio = useCallback(
    (key: 'new' | 'edit', src: string | null) => {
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

  const revokeUrls = useCallback(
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
      const next = await syncAndLoadPhotos();
      setPhotos((prev) => {
        revokeUrls(prev, activePhotoSrcRef.current);
        return next;
      });
      if (!hasUserSwitchedTabRef.current) {
        setSubTab(next.length > 0 ? 'existing' : 'add');
      }
    } catch {
      onToast('Could not load saved photos.');
    } finally {
      setLoading(false);
    }
  }, [onToast, revokeUrls]);

  useEffect(() => {
    void loadPhotos();
    const onChanged = () => {
      void loadPhotos();
    };
    window.addEventListener(PHOTO_LIBRARY_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(PHOTO_LIBRARY_CHANGED_EVENT, onChanged);
    };
  }, [loadPhotos]);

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
      stopPreviewAudio();
      if (imagePreviewUrlRef.current) URL.revokeObjectURL(imagePreviewUrlRef.current);
      if (musicPreviewUrlRef.current) URL.revokeObjectURL(musicPreviewUrlRef.current);
      if (editMusicPreviewUrlRef.current) {
        URL.revokeObjectURL(editMusicPreviewUrlRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNewImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;

    const err = validateImageFile(file);
    if (err) {
      setFormError(err);
      onToast(err);
      return;
    }

    setFormError(null);
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    if (!titleDraft.trim()) {
      setTitleDraft(stripFileExtension(file.name));
    }
    const clonePromise = cloneFileToMemory(file);
    newImageCloneRef.current = clonePromise;
    void clonePromise.then((memFile) => {
      if (newImageCloneRef.current === clonePromise) {
        setImageFile(memFile);
      }
    });
  };

  const applyNewAudioFile = (file: File, preferredTitle?: string) => {
    stopPreviewAudio();
    setFormError(null);
    if (musicPreviewUrl) URL.revokeObjectURL(musicPreviewUrl);
    setMusicFile(file);
    setMusicPreviewUrl(URL.createObjectURL(file));
    setShowNewSavedPicker(false);
    setMusicTitleDraft(
      preferredTitle || stripFileExtension(file.name) || 'Our Special Song',
    );
    const clonePromise = cloneFileToMemory(file);
    newMusicCloneRef.current = clonePromise;
    void clonePromise.then((memFile) => {
      if (newMusicCloneRef.current === clonePromise) {
        setMusicFile(memFile);
      }
    });
  };

  const handleNewMusicPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;

    const err = validateAudioFile(file);
    if (err) {
      setFormError(err);
      onToast(err);
      return;
    }
    applyNewAudioFile(file);
  };

  const handlePickSavedSongForNew = async (track: MusicTrackItem) => {
    setLoadingSavedSong(true);
    try {
      const file = await trackToAudioFile(track);
      applyNewAudioFile(file, stripFileExtension(track.name) || track.name);
      onToast(`Selected "${track.name}" 🎵`);
    } catch {
      onToast('Could not attach that saved song.');
    } finally {
      setLoadingSavedSong(false);
    }
  };

  const clearNewMusic = () => {
    if (previewPlayingKey === 'new') stopPreviewAudio();
    if (musicPreviewUrl) URL.revokeObjectURL(musicPreviewUrl);
    newMusicCloneRef.current = null;
    setMusicFile(null);
    setMusicPreviewUrl(null);
    setMusicTitleDraft('');
  };

  const resetNewForm = () => {
    stopPreviewAudio();
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    if (musicPreviewUrl) URL.revokeObjectURL(musicPreviewUrl);
    newImageCloneRef.current = null;
    newMusicCloneRef.current = null;
    setImageFile(null);
    setImagePreviewUrl(null);
    setTitleDraft('');
    setCaptionDraft('');
    setMusicFile(null);
    setMusicPreviewUrl(null);
    setMusicTitleDraft('');
    setShowNewSavedPicker(false);
    setFormError(null);
  };

  const handleSaveNewPhoto = async () => {
    if (!imageFile) {
      setFormError('Please select a photo (JPG, JPEG, PNG, or WEBP) first.');
      return;
    }
    const imgErr = validateImageFile(imageFile);
    if (imgErr) {
      setFormError(imgErr);
      return;
    }
    if (musicFile) {
      const audErr = validateAudioFile(musicFile);
      if (audErr) {
        setFormError(audErr);
        return;
      }
    }

    setSavingNew(true);
    setFormError(null);
    stopPreviewAudio();
    try {
      const safeImageFile = newImageCloneRef.current
        ? await newImageCloneRef.current
        : imageFile;
      const safeMusicFile = musicFile
        ? newMusicCloneRef.current
          ? await newMusicCloneRef.current
          : musicFile
        : null;

      const res = await createPhotoWithMusic({
        imageFile: safeImageFile,
        title: titleDraft,
        caption: captionDraft,
        musicFile: safeMusicFile,
        musicTitle: musicTitleDraft,
      });
      if (!res.savedLocally && !res.savedOnServer) {
        setFormError(
          res.error || 'Could not save photo. Storage may be unavailable.',
        );
        return;
      }
      const hadMusic = Boolean(safeMusicFile);
      resetNewForm();
      hasUserSwitchedTabRef.current = true;
      setSubTab('existing');
      await loadPhotos();
      onToast(
        hadMusic
          ? 'Photo with song saved permanently 💕🎵'
          : 'Photo saved permanently 📸',
      );
    } catch {
      setFormError('Could not save photo. Please select the file again.');
    } finally {
      setSavingNew(false);
    }
  };

  const startEditingPhoto = (photo: GalleryPhotoItem) => {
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
    window.setTimeout(() => {
      editSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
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

  const handleSaveEdit = async () => {
    if (!editingPhoto) return;
    if (editNewMusicFile) {
      const audErr = validateAudioFile(editNewMusicFile);
      if (audErr) {
        setEditError(audErr);
        return;
      }
    }
    setSavingEdit(true);
    setEditError(null);
    stopPreviewAudio();
    try {
      const safeNewMusicFile = editNewMusicFile
        ? editMusicCloneRef.current
          ? await editMusicCloneRef.current
          : editNewMusicFile
        : null;
      const changedAudio = Boolean(safeNewMusicFile || editRemoveMusic);
      if (changedAudio && photoCurrentId === editingPhoto.uid) {
        stopPhotoMusic();
      }
      const res = await updatePhotoWithMusic({
        uid: editingPhoto.uid,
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
        setEditError(res.error || 'Could not update photo.');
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
      setEditError('Failed to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePhoto = async (photo: GalleryPhotoItem) => {
    setDeletingUid(photo.uid);
    stopPreviewAudio();
    try {
      await deletePhotoRecord(photo.uid, photo.localId);
      setConfirmDeleteUid(null);
      if (editingPhoto?.uid === photo.uid) {
        setEditingPhoto(null);
      }
      onToast('Photo deleted 🗑️');
    } catch {
      onToast('Could not delete photo.');
    } finally {
      setDeletingUid(null);
    }
  };

  const effectiveEditAudioPreview = editRemoveMusic
    ? null
    : editMusicPreviewUrl || (editingPhoto?.hasMusic ? editingPhoto.musicUrl : null);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f2c8d8] bg-[#fff5f9] px-4 py-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#6a2c48]">
            <Camera className="h-4 w-4 text-[#c93b6b]" />
            <span>Photo With Music Studio ({photos.length} saved)</span>
          </p>
          <p className="text-[11px] text-[#8f5770]">
            Tap &ldquo;Set Music&rdquo; on any photo or upload a new photo with a song.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenGallery}
          className="h-8 cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-3.5 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
        >
          Open Gallery
        </button>
      </div>

      {/* Android-friendly 2-tab Switcher: Set Music on Existing Photos vs Add New Photo */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#f2c8d8] bg-[#fff7fa] p-1.5">
        <button
          type="button"
          onClick={() => {
            hasUserSwitchedTabRef.current = true;
            setSubTab('existing');
          }}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
            subTab === 'existing'
              ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
              : 'text-[#7d3655] hover:text-[#b8295c]'
          }`}
        >
          <Music2 className="h-3.5 w-3.5 shrink-0" />
          <span>Set Music ({photos.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            hasUserSwitchedTabRef.current = true;
            setSubTab('add');
          }}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
            subTab === 'add'
              ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
              : 'text-[#7d3655] hover:text-[#b8295c]'
          }`}
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>Add New Photo</span>
        </button>
      </div>

      {/* Edit Existing Photo Panel (placed at top when active so it's immediately visible on Android!) */}
      {editingPhoto ? (
        <div
          ref={editSectionRef}
          className="animate-pop-in space-y-4 rounded-2xl border-2 border-[#df6798] bg-[#fff8fb] p-4 shadow-md sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#f4d6e2] pb-2.5">
            <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#6a2c48]">
              <Music2 className="h-4 w-4 text-[#c93b6b]" />
              <span>Set Photo &amp; Music: {editingPhoto.title}</span>
            </h4>
            <button
              type="button"
              onClick={() => {
                stopPreviewAudio();
                setEditingPhoto(null);
              }}
              className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[#8f5770] hover:bg-white hover:text-[#b8295c]"
              aria-label="Cancel editing photo"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[100px_1fr]">
            <img
              src={editingPhoto.imageUrl}
              alt={editingPhoto.title}
              className="h-28 w-full rounded-xl object-cover sm:h-28 sm:w-[100px]"
            />
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#6a2c48]">
                  Photo Title
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#6a2c48]">
                  Photo Description / Caption
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full resize-y rounded-xl border border-[#f0c5d6] bg-white p-2.5 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                />
              </div>
            </div>
          </div>

          {/* Attached Song Controls for Existing Photo */}
          <div className="rounded-xl border border-[#f2c8d8] bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#6a2c48]">
                <Music2 className="h-3.5 w-3.5 text-[#c93b6b]" />
                <span>
                  {editRemoveMusic
                    ? 'Attached song will be removed'
                    : editNewMusicFile
                      ? 'New song ready to save'
                      : editingPhoto.hasMusic
                        ? 'Current attached song'
                        : 'No song attached yet'}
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

                <label className="no-glass relative inline-flex h-8 cursor-pointer items-center gap-1 overflow-hidden rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3 text-[11px] font-semibold text-[#b8295c] hover:border-[#df6798]">
                  <Upload className="h-3 w-3" />
                  <span>
                    {editingPhoto.hasMusic || editNewMusicFile
                      ? 'Upload New Song'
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
              <div className="mt-2.5 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#f4dce6] bg-[#fffafd] p-2">
                <p className="px-1 text-[11px] font-semibold text-[#8f5770]">
                  Tap any saved song to attach to this photo:
                </p>
                {savedAppSongs.map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    disabled={loadingSavedSong}
                    onClick={() => void handlePickSavedSongForEdit(track)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-transparent px-2.5 py-1.5 text-left text-xs font-medium text-[#5e2942] hover:border-[#f2c8d8] hover:bg-white"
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

            {!editRemoveMusic && (editingPhoto.hasMusic || editNewMusicFile) ? (
              <div className="mt-2.5">
                <label className="mb-1 block text-[11px] font-medium text-[#7f4e64]">
                  Music Title
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={editMusicTitle}
                  onChange={(e) => setEditMusicTitle(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-[#fffafd] px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                />
              </div>
            ) : null}
          </div>

          {editError ? (
            <p className="text-xs font-semibold text-[#c93b6b]" role="alert">
              {editError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                stopPreviewAudio();
                setEditingPhoto(null);
              }}
              className="h-9 cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => void handleSaveEdit()}
              className="h-9 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Add New Photo With Music Form */}
      {subTab === 'add' ? (
      <div className="space-y-4 rounded-2xl border border-[#f3cde0] bg-gradient-to-br from-[#fff9fc] to-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#5e2942]">
            <Plus className="h-4 w-4 text-[#c93b6b]" />
            <span>Add New Photo</span>
          </h3>
          {imageFile || titleDraft || captionDraft || musicFile ? (
            <button
              type="button"
              onClick={resetNewForm}
              className="cursor-pointer text-xs font-semibold text-[#8f5770] hover:text-[#b8295c]"
            >
              Clear form
            </button>
          ) : null}
        </div>

        {/* 1. Upload Photo (Required) + Live Preview */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
          <div className="space-y-2">
            <div className="relative grid h-36 w-full place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-[#eab4c9] bg-[#fff5f9]">
              {imagePreviewUrl ? (
                <img
                  src={imagePreviewUrl}
                  alt="Selected preview"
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
              <span>{imageFile ? 'Change Photo' : 'Upload Photo *'}</span>
              <input
                type="file"
                accept={IMAGE_FILE_ACCEPT}
                onChange={handleNewImagePick}
                className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </div>

          <div className="space-y-3">
            {/* 2. Photo Title */}
            <div>
              <label
                htmlFor="admin-new-photo-title"
                className="mb-1 block text-xs font-semibold text-[#6a2c48]"
              >
                Photo Title
              </label>
              <input
                id="admin-new-photo-title"
                type="text"
                maxLength={120}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="e.g., Our First Meeting"
                className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-white px-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b]"
              />
            </div>

            {/* 3. Photo Description / Caption */}
            <div>
              <label
                htmlFor="admin-new-photo-caption"
                className="mb-1 block text-xs font-semibold text-[#6a2c48]"
              >
                Photo Description or Caption
              </label>
              <textarea
                id="admin-new-photo-caption"
                rows={2}
                maxLength={500}
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Write a sweet memory or story behind this picture... 💕"
                className="w-full resize-y rounded-xl border border-[#f0c5d6] bg-white p-3 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b]"
              />
            </div>
          </div>
        </div>

        {/* 4. Upload Music (Optional) + 5. Music Title + Audio Preview + Saved Songs */}
        <div className="rounded-2xl border border-[#f4dce6] bg-[#fffafd] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#6a2c48]">
              <Music2 className="h-3.5 w-3.5 text-[#c93b6b]" />
              <span>Attach Song to This Photo (Optional)</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {musicPreviewUrl ? (
                <>
                  <button
                    type="button"
                    onClick={() => togglePreviewAudio('new', musicPreviewUrl)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3 text-xs font-semibold text-white"
                  >
                    {previewPlayingKey === 'new' ? (
                      <>
                        <Pause className="h-3 w-3" />
                        <span>Pause Preview</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        <span>Preview Song</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={clearNewMusic}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-2.5 text-xs font-semibold text-[#8f5770] hover:text-[#b8295c]"
                  >
                    <X className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                </>
              ) : null}

              <label className="no-glass relative inline-flex h-8 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#b8295c] hover:border-[#df6798]">
                <Upload className="h-3 w-3" />
                <span>{musicFile ? 'Replace Song' : 'Upload Audio'}</span>
                <input
                  type="file"
                  accept={AUDIO_FILE_ACCEPT}
                  onChange={handleNewMusicPick}
                  className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
              </label>

              <label className="no-glass relative inline-flex h-8 cursor-pointer items-center gap-1 overflow-hidden rounded-full border border-[#f2c8d8] bg-white px-2.5 text-xs font-semibold text-[#7d3655] hover:border-[#df6798]">
                <span>Browse Files</span>
                <input
                  type="file"
                  onChange={handleNewMusicPick}
                  className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
              </label>

              {savedAppSongs.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowNewSavedPicker((prev) => !prev)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655] hover:border-[#df6798]"
                >
                  <Library className="h-3 w-3" />
                  <span>Saved Songs ({savedAppSongs.length})</span>
                </button>
              ) : null}
            </div>
          </div>

          {showNewSavedPicker && savedAppSongs.length > 0 ? (
            <div className="mt-2.5 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#f4dce6] bg-white p-2">
              <p className="px-1 text-[11px] font-semibold text-[#8f5770]">
                Tap any saved song to attach:
              </p>
              {savedAppSongs.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  disabled={loadingSavedSong}
                  onClick={() => void handlePickSavedSongForNew(track)}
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

          {musicFile ? (
            <div className="mt-3">
              <label
                htmlFor="admin-new-music-title"
                className="mb-1 block text-[11px] font-semibold text-[#7f4e64]"
              >
                Music Title
              </label>
              <input
                id="admin-new-music-title"
                type="text"
                maxLength={120}
                value={musicTitleDraft}
                onChange={(e) => setMusicTitleDraft(e.target.value)}
                placeholder="Song title..."
                className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
              />
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-[#9c657d]">
              Supports MP3, WAV, M4A, OGG, AAC. Leave empty to save photo without music.
            </p>
          )}
        </div>

        {formError ? (
          <p className="text-xs font-semibold text-[#c93b6b]" role="alert">
            {formError}
          </p>
        ) : null}

        {/* 6. Save Photo Button */}
        <div className="flex justify-end">
          <button
            type="button"
            disabled={savingNew || !imageFile}
            onClick={() => void handleSaveNewPhoto()}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.28)] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savingNew ? 'Saving...' : 'Save Photo'}</span>
          </button>
        </div>
      </div>
      ) : null}

      {/* Uploaded Photos List */}
      {subTab === 'existing' ? (
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold tracking-wider text-[#9c657d] uppercase">
            Uploaded Photos ({photos.length})
          </h3>
          <button
            type="button"
            onClick={() => {
              hasUserSwitchedTabRef.current = true;
              setSubTab('add');
            }}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#b8295c] hover:underline"
          >
            <Plus className="h-3 w-3" />
            <span>Add New</span>
          </button>
        </div>

        {loading ? (
          <p className="text-xs text-[#9c657d]">Loading saved photos...</p>
        ) : photos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#ebd0de] bg-[#fffafd] px-4 py-6 text-center text-xs text-[#9c657d]">
            No photos uploaded yet. Tap &ldquo;Add New Photo&rdquo; above to add a photo with or without a song!
          </div>
        ) : (
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {photos.map((photo) => (
              <div
                key={photo.uid}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#f2d8e3] bg-white p-2.5 shadow-xs"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <img
                    src={photo.imageUrl}
                    alt={photo.title}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#5e2942]">
                      {photo.title}
                    </p>
                    <p className="line-clamp-1 text-[11px] text-[#8f5770]">
                      {photo.caption}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-medium text-[#b8295c]">
                      <Music2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {photo.hasMusic
                          ? photo.musicTitle || 'Attached Song'
                          : 'No music attached'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEditingPhoto(photo)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-gradient-to-r from-[#fff1f6] to-[#ffe6f0] px-3 text-[11px] font-bold text-[#b8295c] ring-1 ring-[#f2c8d8] hover:ring-[#df6798]"
                  >
                    <Music2 className="h-3 w-3" />
                    <span>{photo.hasMusic ? 'Change Song' : 'Set Music'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startEditingPhoto(photo)}
                    title="Edit photo title & note"
                    aria-label={`Edit ${photo.title}`}
                    className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  {confirmDeleteUid === photo.uid ? (
                    <button
                      type="button"
                      disabled={deletingUid === photo.uid}
                      onClick={() => void handleDeletePhoto(photo)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#c93b6b] px-3 text-[11px] font-semibold text-white"
                    >
                      {deletingUid === photo.uid ? 'Deleting...' : 'Confirm'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUid(photo.uid)}
                      aria-label={`Delete ${photo.title}`}
                      className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#9c657d] hover:bg-[#ffe5ef] hover:text-[#b8295c]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      ) : null}
    </div>
  );
}
