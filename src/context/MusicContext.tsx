import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {AUDIO_LIBRARY_SYNC_EVENT} from '../utils/appSync';
import {
  createTrackId,
  type MusicTrackItem,
  removeAudioTrackFromLibrary,
  saveAudioTrackToLibrary,
  setActiveAudioTrack,
  syncAndLoadMusicLibrary,
} from '../utils/audioDb';
import {cloneFileToMemory} from '../utils/photoDb';
import {type MelodyTheme, romanticMelody} from '../utils/romanticMelody';

export type RepeatMode = 'off' | 'all' | 'one';

interface DualMusicPreferences {
  bgEnabled: boolean;
  bgVolume: number;
  playlistEnabled: boolean;
  playlistVolume: number;
  playlistShuffle: boolean;
  playlistRepeat: RepeatMode;
  photoVolume: number;
}

const PREFS_STORAGE_KEY = 'sweetheartDualMusicPrefs_v1';

const DEFAULT_PREFS: DualMusicPreferences = {
  bgEnabled: true,
  bgVolume: 0.7,
  playlistEnabled: true,
  playlistVolume: 0.85,
  playlistShuffle: false,
  playlistRepeat: 'all',
  photoVolume: 0.9,
};

function readStoredPrefs(): DualMusicPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<DualMusicPreferences>;
    const clampVol = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v)
        ? Math.max(0, Math.min(1, v))
        : fallback;
    const repeat: RepeatMode =
      parsed.playlistRepeat === 'off' ||
      parsed.playlistRepeat === 'all' ||
      parsed.playlistRepeat === 'one'
        ? parsed.playlistRepeat
        : DEFAULT_PREFS.playlistRepeat;

    return {
      bgEnabled:
        typeof parsed.bgEnabled === 'boolean'
          ? parsed.bgEnabled
          : DEFAULT_PREFS.bgEnabled,
      bgVolume: clampVol(parsed.bgVolume, DEFAULT_PREFS.bgVolume),
      playlistEnabled:
        typeof parsed.playlistEnabled === 'boolean'
          ? parsed.playlistEnabled
          : DEFAULT_PREFS.playlistEnabled,
      playlistVolume: clampVol(
        parsed.playlistVolume,
        DEFAULT_PREFS.playlistVolume,
      ),
      playlistShuffle:
        typeof parsed.playlistShuffle === 'boolean'
          ? parsed.playlistShuffle
          : DEFAULT_PREFS.playlistShuffle,
      playlistRepeat: repeat,
      photoVolume: clampVol(parsed.photoVolume, DEFAULT_PREFS.photoVolume),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function saveStoredPrefs(prefs: DualMusicPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private mode issues
  }
}

function isAutoplayRejection(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as {name?: string}).name;
  const msg = String((err as {message?: string}).message || '');
  return (
    name === 'NotAllowedError' ||
    msg.toLowerCase().includes('user didn\'t interact') ||
    msg.toLowerCase().includes('not allowed') ||
    msg.toLowerCase().includes('autoplay')
  );
}

export interface MusicControllerContextValue {
  // Audio refs (strictly three separate HTMLAudioElements)
  backgroundAudioRef: React.RefObject<HTMLAudioElement | null>;
  playlistAudioRef: React.RefObject<HTMLAudioElement | null>;
  photoAudioRef: React.RefObject<HTMLAudioElement | null>;

  // Background Music State
  bgTracks: MusicTrackItem[];
  bgActiveTrackId: string | null;
  bgCurrentTrack: MusicTrackItem | null;
  bgTrackTitle: string;
  bgEnabled: boolean;
  bgIsPlaying: boolean;
  bgVolume: number;
  bgAutoplayBlocked: boolean;
  bgError: string | null;

  // Playlist Music State
  playlistTracks: MusicTrackItem[];
  playlistActiveTrackId: string | null;
  playlistCurrentTrack: MusicTrackItem | null;
  playlistTrackTitle: string;
  playlistEnabled: boolean;
  playlistIsPlaying: boolean;
  playlistVolume: number;
  playlistShuffle: boolean;
  playlistRepeat: RepeatMode;
  playlistAutoplayBlocked: boolean;
  playlistError: string | null;

  // Photo Music State (3rd Independent Player for Photo Gallery)
  photoCurrentId: string | null;
  photoCurrentTitle: string;
  photoCurrentSrc: string | null;
  photoIsPlaying: boolean;
  photoVolume: number;
  photoAutoplayBlocked: boolean;
  photoError: string | null;

  // Combined status
  anyAudioPlaying: boolean;

  // Background Music Actions (NEVER affects Playlist or Photo Audio)
  playBackground: (theme?: MelodyTheme) => Promise<boolean>;
  pauseBackground: () => void;
  toggleBackgroundPlay: (theme?: MelodyTheme) => Promise<void>;
  setBackgroundEnabled: (enabled: boolean, theme?: MelodyTheme) => void;
  toggleBackgroundEnabled: (theme?: MelodyTheme) => void;
  setBackgroundVolume: (volume: number) => void;
  setBackgroundTheme: (theme: MelodyTheme) => void;
  selectBackgroundTrack: (trackId: string | null, autoPlay?: boolean) => void;
  uploadBackgroundFiles: (files: File[], isAdmin: boolean) => Promise<boolean>;
  deleteBackgroundTrack: (trackId: string, isAdmin: boolean) => Promise<void>;
  dismissBackgroundAutoplayNotice: () => void;

  // Playlist Music Actions (NEVER affects Background or Photo Audio)
  playPlaylist: () => Promise<boolean>;
  pausePlaylist: () => void;
  stopPlaylist: () => void;
  togglePlaylistPlay: () => Promise<void>;
  setPlaylistEnabled: (enabled: boolean) => void;
  togglePlaylistEnabled: () => void;
  nextPlaylistTrack: () => void;
  prevPlaylistTrack: () => void;
  seekPlaylist: (time: number) => void;
  setPlaylistVolume: (volume: number) => void;
  togglePlaylistShuffle: () => void;
  cyclePlaylistRepeat: () => void;
  selectPlaylistTrack: (trackId: string) => void;
  uploadPlaylistFiles: (files: File[], isAdmin: boolean) => Promise<boolean>;
  deletePlaylistTrack: (trackId: string, isAdmin: boolean) => Promise<void>;
  dismissPlaylistAutoplayNotice: () => void;

  // Photo Music Actions (NEVER affects Background or Playlist Audio)
  openPhotoMusic: (params: {
    photoId: string;
    musicUrl: string | null;
    musicTitle: string;
  }) => Promise<boolean>;
  playPhotoMusic: () => Promise<boolean>;
  pausePhotoMusic: () => void;
  stopPhotoMusic: () => void;
  togglePhotoMusicPlay: () => Promise<void>;
  seekPhotoMusic: (time: number) => void;
  setPhotoVolume: (volume: number) => void;
  dismissPhotoAutoplayNotice: () => void;

  // App lifecycle helpers
  pauseAllPlayers: () => void;
  registerNotifier: (fn: ((message: string) => void) | null) => void;
}

export interface MusicProgressContextValue {
  currentTime: number;
  duration: number;
}

const MusicControllerContext =
  createContext<MusicControllerContextValue | null>(null);
const MusicProgressContext = createContext<MusicProgressContextValue>({
  currentTime: 0,
  duration: 0,
});
const PhotoMusicProgressContext = createContext<MusicProgressContextValue>({
  currentTime: 0,
  duration: 0,
});

export function MusicProvider({children}: {children: ReactNode}) {
  // THREE COMPLETELY INDEPENDENT HTMLAudioElement REFS
  const backgroundAudioRef = useRef<HTMLAudioElement | null>(null);
  const playlistAudioRef = useRef<HTMLAudioElement | null>(null);
  const photoAudioRef = useRef<HTMLAudioElement | null>(null);

  const blobUrlsRef = useRef<Map<string, string>>(new Map());
  const notifierRef = useRef<((message: string) => void) | null>(null);
  const bgThemeRef = useRef<MelodyTheme>('romantic');

  const initialPrefs = useMemo(() => readStoredPrefs(), []);

  // Background Music State
  const [bgTracks, setBgTracks] = useState<MusicTrackItem[]>([]);
  const [bgActiveTrackId, setBgActiveTrackId] = useState<string | null>(null);
  const [bgEnabled, setBgEnabledState] = useState<boolean>(
    initialPrefs.bgEnabled,
  );
  const [bgVolume, setBgVolumeState] = useState<number>(initialPrefs.bgVolume);
  const [bgAudioPlaying, setBgAudioPlaying] = useState(false);
  const [bgMelodyPlaying, setBgMelodyPlaying] = useState(false);
  const [bgAutoplayBlocked, setBgAutoplayBlocked] = useState(false);
  const [bgError, setBgError] = useState<string | null>(null);

  // Playlist Music State
  const [playlistTracks, setPlaylistTracks] = useState<MusicTrackItem[]>([]);
  const [playlistActiveTrackId, setPlaylistActiveTrackId] = useState<
    string | null
  >(null);
  const [playlistEnabled, setPlaylistEnabledState] = useState<boolean>(
    initialPrefs.playlistEnabled,
  );
  const [playlistVolume, setPlaylistVolumeState] = useState<number>(
    initialPrefs.playlistVolume,
  );
  const [playlistShuffle, setPlaylistShuffleState] = useState<boolean>(
    initialPrefs.playlistShuffle,
  );
  const [playlistRepeat, setPlaylistRepeatState] = useState<RepeatMode>(
    initialPrefs.playlistRepeat,
  );
  const [playlistIsPlaying, setPlaylistIsPlaying] = useState(false);
  const [playlistAutoplayBlocked, setPlaylistAutoplayBlocked] = useState(false);
  const [playlistError, setPlaylistError] = useState<string | null>(null);

  // Photo Music State (3rd Independent Player)
  const [photoCurrentId, setPhotoCurrentId] = useState<string | null>(null);
  const [photoCurrentTitle, setPhotoCurrentTitle] = useState<string>('');
  const [photoCurrentSrc, setPhotoCurrentSrc] = useState<string | null>(null);
  const [photoVolume, setPhotoVolumeState] = useState<number>(
    initialPrefs.photoVolume,
  );
  const [photoIsPlaying, setPhotoIsPlaying] = useState(false);
  const [photoAutoplayBlocked, setPhotoAutoplayBlocked] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Separate progress context state (avoids whole-app re-renders during playback)
  const [playlistCurrentTime, setPlaylistCurrentTime] = useState(0);
  const [playlistDuration, setPlaylistDuration] = useState(0);
  const [photoCurrentTime, setPhotoCurrentTime] = useState(0);
  const [photoDuration, setPhotoDuration] = useState(0);

  const notify = useCallback((message: string) => {
    notifierRef.current?.(message);
  }, []);

  const registerNotifier = useCallback(
    (fn: ((message: string) => void) | null) => {
      notifierRef.current = fn;
    },
    [],
  );

  // Persist user preferences whenever any preference changes
  useEffect(() => {
    saveStoredPrefs({
      bgEnabled,
      bgVolume,
      playlistEnabled,
      playlistVolume,
      playlistShuffle,
      playlistRepeat,
      photoVolume,
    });
  }, [
    bgEnabled,
    bgVolume,
    playlistEnabled,
    playlistVolume,
    playlistShuffle,
    playlistRepeat,
    photoVolume,
  ]);

  // Apply independent volumes cleanly to each audio target
  useEffect(() => {
    romanticMelody.setVolume(bgVolume);
    if (backgroundAudioRef.current) {
      backgroundAudioRef.current.volume = bgVolume;
    }
  }, [bgVolume]);

  useEffect(() => {
    if (playlistAudioRef.current) {
      playlistAudioRef.current.volume = playlistVolume;
    }
  }, [playlistVolume]);

  useEffect(() => {
    if (photoAudioRef.current) {
      photoAudioRef.current.volume = photoVolume;
    }
  }, [photoVolume]);

  // Load both persisted audio libraries on boot & refresh live on remote updates
  useEffect(() => {
    let active = true;
    const loadLibraries = () => {
      void Promise.all([
        syncAndLoadMusicLibrary('welcome'),
        syncAndLoadMusicLibrary('music'),
      ]).then(([bgLib, plLib]) => {
        const registerOrCleanup = (
          tracks: MusicTrackItem[],
          scope: 'welcome' | 'music',
        ) => {
          for (const t of tracks) {
            if (t.isBlobUrl && t.url.startsWith('blob:')) {
              if (active) {
                blobUrlsRef.current.set(`${scope}:${t.id}`, t.url);
              } else {
                URL.revokeObjectURL(t.url);
              }
            }
          }
        };
        registerOrCleanup(bgLib.tracks, 'welcome');
        registerOrCleanup(plLib.tracks, 'music');

        if (!active) return;
        setBgTracks(bgLib.tracks);
        setBgActiveTrackId(bgLib.activeTrackId);
        setPlaylistTracks(plLib.tracks);
        setPlaylistActiveTrackId(plLib.activeTrackId);
      });
    };

    loadLibraries();
    window.addEventListener(AUDIO_LIBRARY_SYNC_EVENT, loadLibraries);

    return () => {
      active = false;
      window.removeEventListener(AUDIO_LIBRARY_SYNC_EVENT, loadLibraries);
    };
  }, []);

  // Cleanup all blob URLs & melody engine on full provider unmount
  useEffect(() => {
    return () => {
      for (const url of blobUrlsRef.current.values()) {
        if (url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      }
      blobUrlsRef.current.clear();
      romanticMelody.stop();
    };
  }, []);

  // Automatically turn off all app music when leaving, backgrounding, or closing the app
  useEffect(() => {
    const stopAllAudioOnLeave = () => {
      if (backgroundAudioRef.current) {
        backgroundAudioRef.current.pause();
      }
      romanticMelody.stop();
      setBgAudioPlaying(false);
      setBgMelodyPlaying(false);
      setBgAutoplayBlocked(false);

      if (playlistAudioRef.current) {
        playlistAudioRef.current.pause();
      }
      setPlaylistIsPlaying(false);
      setPlaylistAutoplayBlocked(false);

      if (photoAudioRef.current) {
        photoAudioRef.current.pause();
      }
      setPhotoIsPlaying(false);
      setPhotoAutoplayBlocked(false);

      // Pause any auxiliary preview or media elements
      try {
        document.querySelectorAll('audio, video').forEach((media) => {
          if (media instanceof HTMLMediaElement && !media.paused) {
            media.pause();
          }
        });
      } catch {
        // Ignore DOM errors during unload
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        stopAllAudioOnLeave();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', stopAllAudioOnLeave);
    window.addEventListener('beforeunload', stopAllAudioOnLeave);
    window.addEventListener('unload', stopAllAudioOnLeave);
    document.addEventListener('freeze', stopAllAudioOnLeave);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', stopAllAudioOnLeave);
      window.removeEventListener('beforeunload', stopAllAudioOnLeave);
      window.removeEventListener('unload', stopAllAudioOnLeave);
      document.removeEventListener('freeze', stopAllAudioOnLeave);
    };
  }, []);

  const bgCurrentTrack = useMemo(
    () =>
      bgActiveTrackId
        ? (bgTracks.find((t) => t.id === bgActiveTrackId) ?? null)
        : null,
    [bgActiveTrackId, bgTracks],
  );

  const playlistCurrentTrack = useMemo(
    () =>
      playlistActiveTrackId
        ? (playlistTracks.find((t) => t.id === playlistActiveTrackId) ??
          playlistTracks[0] ??
          null)
        : (playlistTracks[0] ?? null),
    [playlistActiveTrackId, playlistTracks],
  );

  // Sync audio element src ONLY when not already synced synchronously during a user gesture
  useEffect(() => {
    const el = backgroundAudioRef.current;
    if (!el) return;
    const desired = bgCurrentTrack?.url ?? '';
    const current = el.getAttribute('data-track-src') ?? '';
    if (current === desired) return;

    if (!desired) {
      el.pause();
      el.removeAttribute('src');
      el.removeAttribute('data-track-src');
      el.load();
    } else {
      el.pause();
      el.src = desired;
      el.setAttribute('data-track-src', desired);
      el.load();
    }
  }, [bgCurrentTrack?.url]);

  useEffect(() => {
    const el = playlistAudioRef.current;
    if (!el) return;
    const desired = playlistCurrentTrack?.url ?? '';
    const current = el.getAttribute('data-track-src') ?? '';
    if (current === desired) return;

    if (!desired) {
      el.pause();
      el.removeAttribute('src');
      el.removeAttribute('data-track-src');
      el.load();
    } else {
      el.pause();
      el.src = desired;
      el.setAttribute('data-track-src', desired);
      el.load();
    }
  }, [playlistCurrentTrack?.url]);

  const bgIsPlaying = bgCurrentTrack ? bgAudioPlaying : bgMelodyPlaying;
  const bgTrackTitle = bgCurrentTrack
    ? bgCurrentTrack.name
    : 'Romantic Melody (Built-in)';
  const playlistTrackTitle = playlistCurrentTrack
    ? playlistCurrentTrack.name
    : 'No song selected';

  // Helper: safely play an <audio> element with canplay retry & autoplay restriction handling
  const playHtmlAudioElement = useCallback(
    async (
      el: HTMLAudioElement | null,
      nextSrc: string | null,
      volume: number,
      onSuccess: () => void,
      onAutoplayBlocked: () => void,
      onLoadError: (msg: string) => void,
    ): Promise<boolean> => {
      if (!el || !nextSrc) return false;
      const isPageHidden = () =>
        document.hidden || document.visibilityState === 'hidden';
      if (isPageHidden()) {
        el.pause();
        return false;
      }
      el.volume = volume;

      const needsReload =
        el.getAttribute('data-track-src') !== nextSrc || !el.src;
      if (needsReload) {
        el.pause();
        el.src = nextSrc;
        el.setAttribute('data-track-src', nextSrc);
        el.currentTime = 0;
        el.load();
      }

      try {
        await el.play();
        if (isPageHidden()) {
          el.pause();
          return false;
        }
        onSuccess();
        return true;
      } catch (err) {
        if (isAutoplayRejection(err)) {
          onAutoplayBlocked();
          return false;
        }
        // Retry once on canplay if play() was aborted by immediate load()
        return await new Promise<boolean>((resolve) => {
          let settled = false;
          const cleanup = () => {
            el.removeEventListener('canplay', handleCanPlay);
            el.removeEventListener('error', handleErr);
          };
          const handleCanPlay = () => {
            if (settled) return;
            settled = true;
            cleanup();
            if (isPageHidden()) {
              el.pause();
              resolve(false);
              return;
            }
            el.play()
              .then(() => {
                if (isPageHidden()) {
                  el.pause();
                  resolve(false);
                  return;
                }
                onSuccess();
                resolve(true);
              })
              .catch((retryErr) => {
                if (isAutoplayRejection(retryErr)) {
                  onAutoplayBlocked();
                } else {
                  onLoadError('Could not play this audio format.');
                }
                resolve(false);
              });
          };
          const handleErr = () => {
            if (settled) return;
            settled = true;
            cleanup();
            onLoadError('Audio file could not be loaded.');
            resolve(false);
          };
          el.addEventListener('canplay', handleCanPlay, {once: true});
          el.addEventListener('error', handleErr, {once: true});
          window.setTimeout(() => {
            if (!settled) {
              settled = true;
              cleanup();
              resolve(false);
            }
          }, 2500);
        });
      }
    },
    [],
  );

  // ==================== BACKGROUND MUSIC ACTIONS ====================
  // Strictly manipulates ONLY backgroundAudioRef / romanticMelody. Never touches playlistAudioRef.

  const pauseBackground = useCallback(() => {
    if (backgroundAudioRef.current) {
      backgroundAudioRef.current.pause();
    }
    romanticMelody.stop();
    setBgAudioPlaying(false);
    setBgMelodyPlaying(false);
    setBgAutoplayBlocked(false);
  }, []);

  const playBackground = useCallback(
    async (theme?: MelodyTheme): Promise<boolean> => {
      const targetTheme = theme ?? bgThemeRef.current;
      bgThemeRef.current = targetTheme;
      setBgEnabledState(true);
      setBgError(null);

      if (bgCurrentTrack?.url) {
        romanticMelody.stop();
        setBgMelodyPlaying(false);
        return await playHtmlAudioElement(
          backgroundAudioRef.current,
          bgCurrentTrack.url,
          bgVolume,
          () => {
            setBgAudioPlaying(true);
            setBgAutoplayBlocked(false);
            setBgError(null);
          },
          () => {
            setBgAudioPlaying(false);
            setBgAutoplayBlocked(true);
          },
          (msg) => {
            setBgAudioPlaying(false);
            setBgError(msg);
          },
        );
      }

      // Built-in Romantic Melody fallback for background
      if (backgroundAudioRef.current) {
        backgroundAudioRef.current.pause();
      }
      setBgAudioPlaying(false);
      if (document.hidden || document.visibilityState === 'hidden') {
        romanticMelody.stop();
        setBgMelodyPlaying(false);
        return false;
      }
      romanticMelody.setVolume(bgVolume);
      const started = romanticMelody.start(targetTheme);
      setBgMelodyPlaying(started);
      if (!started) {
        setBgAutoplayBlocked(true);
      } else {
        setBgAutoplayBlocked(false);
      }
      return started;
    },
    [bgCurrentTrack, bgVolume, playHtmlAudioElement],
  );

  const toggleBackgroundPlay = useCallback(
    async (theme?: MelodyTheme) => {
      if (bgIsPlaying) {
        pauseBackground();
      } else {
        await playBackground(theme);
      }
    },
    [bgIsPlaying, pauseBackground, playBackground],
  );

  const setBackgroundEnabled = useCallback(
    (enabled: boolean, theme?: MelodyTheme) => {
      setBgEnabledState(enabled);
      if (!enabled) {
        pauseBackground();
      } else {
        void playBackground(theme);
      }
    },
    [pauseBackground, playBackground],
  );

  const toggleBackgroundEnabled = useCallback(
    (theme?: MelodyTheme) => {
      setBackgroundEnabled(!bgEnabled, theme);
    },
    [bgEnabled, setBackgroundEnabled],
  );

  const setBackgroundVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    setBgVolumeState(clamped);
    romanticMelody.setVolume(clamped);
    if (backgroundAudioRef.current) {
      backgroundAudioRef.current.volume = clamped;
    }
  }, []);

  const setBackgroundTheme = useCallback(
    (theme: MelodyTheme) => {
      bgThemeRef.current = theme;
      if (!bgCurrentTrack && bgMelodyPlaying && bgEnabled) {
        const started = romanticMelody.start(theme);
        setBgMelodyPlaying(started);
      }
    },
    [bgCurrentTrack, bgEnabled, bgMelodyPlaying],
  );

  const selectBackgroundTrack = useCallback(
    (trackId: string | null, autoPlay = true) => {
      setBgError(null);
      setBgAutoplayBlocked(false);

      if (trackId === null) {
        if (backgroundAudioRef.current) {
          backgroundAudioRef.current.pause();
          backgroundAudioRef.current.removeAttribute('src');
          backgroundAudioRef.current.removeAttribute('data-track-src');
          backgroundAudioRef.current.load();
        }
        setBgAudioPlaying(false);
        setBgActiveTrackId(null);
        void setActiveAudioTrack(null, 'welcome');

        if (autoPlay) {
          setBgEnabledState(true);
          romanticMelody.setVolume(bgVolume);
          const started = romanticMelody.start(bgThemeRef.current);
          setBgMelodyPlaying(started);
          setBgAutoplayBlocked(!started);
        } else {
          romanticMelody.stop();
          setBgMelodyPlaying(false);
        }
        return;
      }

      const target = bgTracks.find((t) => t.id === trackId);
      if (!target) return;

      romanticMelody.stop();
      setBgMelodyPlaying(false);
      setBgActiveTrackId(target.id);
      void setActiveAudioTrack(target.id, 'welcome');

      if (autoPlay) {
        setBgEnabledState(true);
        void playHtmlAudioElement(
          backgroundAudioRef.current,
          target.url,
          bgVolume,
          () => {
            setBgAudioPlaying(true);
            setBgAutoplayBlocked(false);
            setBgError(null);
          },
          () => {
            setBgAudioPlaying(false);
            setBgAutoplayBlocked(true);
          },
          (msg) => {
            setBgAudioPlaying(false);
            setBgError(msg);
          },
        );
      }
    },
    [bgTracks, bgVolume, playHtmlAudioElement],
  );

  const uploadBackgroundFiles = useCallback(
    async (files: File[], isAdmin: boolean): Promise<boolean> => {
      if (!isAdmin) {
        notify('Admin login required to upload background music 🔐');
        return false;
      }
      if (files.length === 0) return false;

      romanticMelody.stop();
      setBgMelodyPlaying(false);
      setBgEnabledState(true);
      setBgError(null);

      const createdAtBase = Date.now();
      const pending = files.map((file, index) => {
        const id = createTrackId();
        const cleanName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Our Song';
        const url = URL.createObjectURL(file);
        blobUrlsRef.current.set(`welcome:${id}`, url);
        const item: MusicTrackItem = {
          id,
          name: cleanName,
          mimeType: file.type || 'audio/mpeg',
          size: file.size,
          createdAt: createdAtBase + index,
          url,
          isBlobUrl: true,
        };
        return {filePromise: cloneFileToMemory(file), item};
      });

      const firstItem = pending[0].item;
      const addedItems = pending.map((p) => p.item);
      setBgTracks((prev) => [...prev, ...addedItems]);
      setBgActiveTrackId(firstItem.id);

      // Start synchronously inside user gesture
      void playHtmlAudioElement(
        backgroundAudioRef.current,
        firstItem.url,
        bgVolume,
        () => {
          setBgAudioPlaying(true);
          setBgAutoplayBlocked(false);
        },
        () => {
          setBgAudioPlaying(false);
          setBgAutoplayBlocked(true);
        },
        (msg) => {
          setBgAudioPlaying(false);
          setBgError(msg);
        },
      );

      const results = await Promise.all(
        pending.map(async ({filePromise, item}) => {
          const safeFile = await filePromise;
          return {
            id: item.id,
            ...(await saveAudioTrackToLibrary(safeFile, item.id, 'welcome')),
          };
        }),
      );

      const savedIds = new Set(
        results
          .filter((r) => r.savedLocally || r.savedOnServer)
          .map((r) => r.id),
      );
      if (savedIds.size === 0) {
        const failedIds = new Set(pending.map((p) => p.item.id));
        setBgTracks((prev) => prev.filter((t) => !failedIds.has(t.id)));
        const firstErr = results.find((r) => r.error)?.error;
        notify(firstErr || 'Could not save background music.');
        return false;
      }

      if (pending.length > 1 && savedIds.has(firstItem.id)) {
        await setActiveAudioTrack(firstItem.id, 'welcome');
      }

      notify(
        savedIds.size > 1
          ? `Added ${savedIds.size} background songs & saved permanently 🎵`
          : 'Background music saved permanently & playing 🎵',
      );
      return true;
    },
    [bgVolume, notify, playHtmlAudioElement],
  );

  const deleteBackgroundTrack = useCallback(
    async (trackId: string, isAdmin: boolean) => {
      if (!isAdmin) return;
      const key = `welcome:${trackId}`;
      const oldBlob = blobUrlsRef.current.get(key);
      if (oldBlob && oldBlob.startsWith('blob:')) {
        URL.revokeObjectURL(oldBlob);
      }
      blobUrlsRef.current.delete(key);

      const remaining = bgTracks.filter((t) => t.id !== trackId);
      setBgTracks(remaining);

      if (bgActiveTrackId === trackId) {
        const nextTrack = remaining[0] ?? null;
        setBgActiveTrackId(nextTrack?.id ?? null);
        if (nextTrack) {
          if (bgAudioPlaying && bgEnabled) {
            void playHtmlAudioElement(
              backgroundAudioRef.current,
              nextTrack.url,
              bgVolume,
              () => setBgAudioPlaying(true),
              () => {
                setBgAudioPlaying(false);
                setBgAutoplayBlocked(true);
              },
              (msg) => setBgError(msg),
            );
          } else if (backgroundAudioRef.current) {
            backgroundAudioRef.current.pause();
            backgroundAudioRef.current.src = nextTrack.url;
            backgroundAudioRef.current.setAttribute(
              'data-track-src',
              nextTrack.url,
            );
            backgroundAudioRef.current.load();
          }
        } else {
          if (backgroundAudioRef.current) {
            backgroundAudioRef.current.pause();
            backgroundAudioRef.current.removeAttribute('src');
            backgroundAudioRef.current.removeAttribute('data-track-src');
            backgroundAudioRef.current.load();
          }
          setBgAudioPlaying(false);
        }
        void setActiveAudioTrack(nextTrack?.id ?? null, 'welcome');
      }

      await removeAudioTrackFromLibrary(trackId, 'welcome');
      notify('Background song deleted 🎵');
    },
    [
      bgActiveTrackId,
      bgAudioPlaying,
      bgEnabled,
      bgTracks,
      bgVolume,
      notify,
      playHtmlAudioElement,
    ],
  );

  const dismissBackgroundAutoplayNotice = useCallback(() => {
    setBgAutoplayBlocked(false);
  }, []);

  // ==================== PLAYLIST MUSIC ACTIONS ====================
  // Strictly manipulates ONLY playlistAudioRef. NEVER touches backgroundAudioRef or romanticMelody.

  const playPlaylistTrackItem = useCallback(
    async (track: MusicTrackItem | null): Promise<boolean> => {
      if (!track) return false;
      setPlaylistEnabledState(true);
      setPlaylistError(null);
      setPlaylistActiveTrackId(track.id);
      void setActiveAudioTrack(track.id, 'music');

      return await playHtmlAudioElement(
        playlistAudioRef.current,
        track.url,
        playlistVolume,
        () => {
          setPlaylistIsPlaying(true);
          setPlaylistAutoplayBlocked(false);
          setPlaylistError(null);
        },
        () => {
          setPlaylistIsPlaying(false);
          setPlaylistAutoplayBlocked(true);
        },
        (msg) => {
          setPlaylistIsPlaying(false);
          setPlaylistError(msg);
        },
      );
    },
    [playHtmlAudioElement, playlistVolume],
  );

  const playPlaylist = useCallback(async (): Promise<boolean> => {
    if (!playlistCurrentTrack) {
      notify('Add a song to the playlist first 🎧');
      return false;
    }
    return await playPlaylistTrackItem(playlistCurrentTrack);
  }, [notify, playPlaylistTrackItem, playlistCurrentTrack]);

  const pausePlaylist = useCallback(() => {
    if (playlistAudioRef.current) {
      playlistAudioRef.current.pause();
    }
    setPlaylistIsPlaying(false);
    setPlaylistAutoplayBlocked(false);
  }, []);

  const stopPlaylist = useCallback(() => {
    if (playlistAudioRef.current) {
      playlistAudioRef.current.pause();
      playlistAudioRef.current.currentTime = 0;
    }
    setPlaylistIsPlaying(false);
    setPlaylistCurrentTime(0);
    setPlaylistAutoplayBlocked(false);
  }, []);

  const togglePlaylistPlay = useCallback(async () => {
    if (playlistIsPlaying) {
      pausePlaylist();
    } else {
      await playPlaylist();
    }
  }, [pausePlaylist, playPlaylist, playlistIsPlaying]);

  const setPlaylistEnabled = useCallback(
    (enabled: boolean) => {
      setPlaylistEnabledState(enabled);
      if (!enabled) {
        stopPlaylist();
      } else if (playlistCurrentTrack) {
        void playPlaylistTrackItem(playlistCurrentTrack);
      }
    },
    [playPlaylistTrackItem, playlistCurrentTrack, stopPlaylist],
  );

  const togglePlaylistEnabled = useCallback(() => {
    setPlaylistEnabled(!playlistEnabled);
  }, [playlistEnabled, setPlaylistEnabled]);

  const pickNextTrack = useCallback(
    (direction: 'next' | 'prev'): MusicTrackItem | null => {
      if (playlistTracks.length === 0) return null;
      const currentIdx = playlistCurrentTrack
        ? playlistTracks.findIndex((t) => t.id === playlistCurrentTrack.id)
        : -1;

      if (playlistShuffle && playlistTracks.length > 1) {
        let randIdx = currentIdx;
        while (randIdx === currentIdx) {
          randIdx = Math.floor(Math.random() * playlistTracks.length);
        }
        return playlistTracks[randIdx];
      }

      if (direction === 'next') {
        const nextIdx =
          currentIdx >= 0 ? (currentIdx + 1) % playlistTracks.length : 0;
        return playlistTracks[nextIdx];
      }
      const prevIdx =
        currentIdx >= 0
          ? (currentIdx - 1 + playlistTracks.length) % playlistTracks.length
          : playlistTracks.length - 1;
      return playlistTracks[prevIdx];
    },
    [playlistCurrentTrack, playlistShuffle, playlistTracks],
  );

  const nextPlaylistTrack = useCallback(() => {
    const next = pickNextTrack('next');
    if (!next) return;
    setPlaylistCurrentTime(0);
    setPlaylistDuration(0);
    void playPlaylistTrackItem(next);
  }, [pickNextTrack, playPlaylistTrackItem]);

  const prevPlaylistTrack = useCallback(() => {
    // If more than 3 seconds into song, restart current song first; else go previous
    if (
      playlistAudioRef.current &&
      playlistAudioRef.current.currentTime > 3 &&
      playlistCurrentTrack
    ) {
      playlistAudioRef.current.currentTime = 0;
      setPlaylistCurrentTime(0);
      return;
    }
    const prev = pickNextTrack('prev');
    if (!prev) return;
    setPlaylistCurrentTime(0);
    setPlaylistDuration(0);
    void playPlaylistTrackItem(prev);
  }, [pickNextTrack, playPlaylistTrackItem, playlistCurrentTrack]);

  const seekPlaylist = useCallback((time: number) => {
    const safeTime = Math.max(0, Number.isFinite(time) ? time : 0);
    if (playlistAudioRef.current) {
      playlistAudioRef.current.currentTime = safeTime;
    }
    setPlaylistCurrentTime(safeTime);
  }, []);

  const setPlaylistVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    setPlaylistVolumeState(clamped);
    if (playlistAudioRef.current) {
      playlistAudioRef.current.volume = clamped;
    }
  }, []);

  const togglePlaylistShuffle = useCallback(() => {
    setPlaylistShuffleState((prev) => !prev);
  }, []);

  const cyclePlaylistRepeat = useCallback(() => {
    setPlaylistRepeatState((prev) =>
      prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off',
    );
  }, []);

  const selectPlaylistTrack = useCallback(
    (trackId: string) => {
      const target = playlistTracks.find((t) => t.id === trackId);
      if (!target) return;

      if (playlistCurrentTrack?.id === target.id && playlistIsPlaying) {
        pausePlaylist();
        return;
      }

      if (playlistCurrentTrack?.id !== target.id) {
        setPlaylistCurrentTime(0);
        setPlaylistDuration(0);
      }
      void playPlaylistTrackItem(target);
    },
    [
      pausePlaylist,
      playPlaylistTrackItem,
      playlistCurrentTrack,
      playlistIsPlaying,
      playlistTracks,
    ],
  );

  const uploadPlaylistFiles = useCallback(
    async (files: File[], isAdmin: boolean): Promise<boolean> => {
      if (!isAdmin) {
        notify('Admin login required to add playlist songs 🔐');
        return false;
      }
      if (files.length === 0) return false;

      setPlaylistEnabledState(true);
      setPlaylistError(null);

      const createdAtBase = Date.now();
      const pending = files.map((file, index) => {
        const id = createTrackId();
        const cleanName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Our Song';
        const url = URL.createObjectURL(file);
        blobUrlsRef.current.set(`music:${id}`, url);
        const item: MusicTrackItem = {
          id,
          name: cleanName,
          mimeType: file.type || 'audio/mpeg',
          size: file.size,
          createdAt: createdAtBase + index,
          url,
          isBlobUrl: true,
        };
        return {filePromise: cloneFileToMemory(file), item};
      });

      const firstItem = pending[0].item;
      const addedItems = pending.map((p) => p.item);
      setPlaylistTracks((prev) => [...prev, ...addedItems]);
      setPlaylistActiveTrackId(firstItem.id);
      setPlaylistCurrentTime(0);
      setPlaylistDuration(0);

      // Play synchronously inside file picker user gesture (never touches backgroundAudioRef)
      void playPlaylistTrackItem(firstItem);

      const results = await Promise.all(
        pending.map(async ({filePromise, item}) => {
          const safeFile = await filePromise;
          return {
            id: item.id,
            ...(await saveAudioTrackToLibrary(safeFile, item.id, 'music')),
          };
        }),
      );

      const savedIds = new Set(
        results
          .filter((r) => r.savedLocally || r.savedOnServer)
          .map((r) => r.id),
      );
      if (savedIds.size === 0) {
        const failedIds = new Set(pending.map((p) => p.item.id));
        setPlaylistTracks((prev) => prev.filter((t) => !failedIds.has(t.id)));
        const firstErr = results.find((r) => r.error)?.error;
        notify(firstErr || 'Could not save playlist song.');
        return false;
      }

      if (pending.length > 1 && savedIds.has(firstItem.id)) {
        await setActiveAudioTrack(firstItem.id, 'music');
      }

      notify(
        savedIds.size > 1
          ? `Added ${savedIds.size} songs to Playlist & playing 🎧`
          : 'Song added to Playlist & saved permanently 🎧',
      );
      return true;
    },
    [notify, playPlaylistTrackItem],
  );

  const deletePlaylistTrack = useCallback(
    async (trackId: string, isAdmin: boolean) => {
      if (!isAdmin) return;
      const key = `music:${trackId}`;
      const oldBlob = blobUrlsRef.current.get(key);
      if (oldBlob && oldBlob.startsWith('blob:')) {
        URL.revokeObjectURL(oldBlob);
      }
      blobUrlsRef.current.delete(key);

      const remaining = playlistTracks.filter((t) => t.id !== trackId);
      setPlaylistTracks(remaining);

      if (playlistActiveTrackId === trackId) {
        const nextTrack = remaining[0] ?? null;
        setPlaylistActiveTrackId(nextTrack?.id ?? null);
        setPlaylistCurrentTime(0);
        setPlaylistDuration(0);

        if (nextTrack) {
          if (playlistIsPlaying && playlistEnabled) {
            void playPlaylistTrackItem(nextTrack);
          } else if (playlistAudioRef.current) {
            playlistAudioRef.current.pause();
            playlistAudioRef.current.src = nextTrack.url;
            playlistAudioRef.current.setAttribute(
              'data-track-src',
              nextTrack.url,
            );
            playlistAudioRef.current.load();
          }
        } else {
          if (playlistAudioRef.current) {
            playlistAudioRef.current.pause();
            playlistAudioRef.current.removeAttribute('src');
            playlistAudioRef.current.removeAttribute('data-track-src');
            playlistAudioRef.current.load();
          }
          setPlaylistIsPlaying(false);
        }
        void setActiveAudioTrack(nextTrack?.id ?? null, 'music');
      }

      await removeAudioTrackFromLibrary(trackId, 'music');
      notify('Song removed from playlist 🎧');
    },
    [
      notify,
      playPlaylistTrackItem,
      playlistActiveTrackId,
      playlistEnabled,
      playlistIsPlaying,
      playlistTracks,
    ],
  );

  const dismissPlaylistAutoplayNotice = useCallback(() => {
    setPlaylistAutoplayBlocked(false);
  }, []);

  // ==================== PHOTO MUSIC ACTIONS ====================
  // Strictly manipulates ONLY photoAudioRef. NEVER touches backgroundAudioRef or playlistAudioRef.

  const stopPhotoMusic = useCallback(() => {
    const el = photoAudioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
      el.removeAttribute('src');
      el.removeAttribute('data-track-src');
      el.load();
    }
    setPhotoCurrentId(null);
    setPhotoCurrentTitle('');
    setPhotoCurrentSrc(null);
    setPhotoIsPlaying(false);
    setPhotoCurrentTime(0);
    setPhotoDuration(0);
    setPhotoAutoplayBlocked(false);
    setPhotoError(null);
  }, []);

  const pausePhotoMusic = useCallback(() => {
    if (photoAudioRef.current) {
      photoAudioRef.current.pause();
    }
    setPhotoIsPlaying(false);
    setPhotoAutoplayBlocked(false);
  }, []);

  const openPhotoMusic = useCallback(
    async ({
      photoId,
      musicUrl,
      musicTitle,
    }: {
      photoId: string;
      musicUrl: string | null;
      musicTitle: string;
    }): Promise<boolean> => {
      const el = photoAudioRef.current;
      if (el) {
        el.pause();
        el.currentTime = 0;
      }
      setPhotoCurrentTime(0);
      setPhotoDuration(0);
      setPhotoError(null);
      setPhotoAutoplayBlocked(false);

      if (!musicUrl) {
        if (el) {
          el.removeAttribute('src');
          el.removeAttribute('data-track-src');
          el.load();
        }
        setPhotoCurrentId(null);
        setPhotoCurrentTitle('');
        setPhotoCurrentSrc(null);
        setPhotoIsPlaying(false);
        return false;
      }

      setPhotoCurrentId(photoId);
      setPhotoCurrentTitle(musicTitle || 'Attached Song');
      setPhotoCurrentSrc(musicUrl);

      return await playHtmlAudioElement(
        el,
        musicUrl,
        photoVolume,
        () => {
          setPhotoIsPlaying(true);
          setPhotoAutoplayBlocked(false);
          setPhotoError(null);
        },
        () => {
          setPhotoIsPlaying(false);
          setPhotoAutoplayBlocked(true);
        },
        (msg) => {
          setPhotoIsPlaying(false);
          setPhotoError(msg);
        },
      );
    },
    [photoVolume, playHtmlAudioElement],
  );

  const playPhotoMusic = useCallback(async (): Promise<boolean> => {
    if (!photoCurrentSrc) return false;
    setPhotoError(null);
    return await playHtmlAudioElement(
      photoAudioRef.current,
      photoCurrentSrc,
      photoVolume,
      () => {
        setPhotoIsPlaying(true);
        setPhotoAutoplayBlocked(false);
        setPhotoError(null);
      },
      () => {
        setPhotoIsPlaying(false);
        setPhotoAutoplayBlocked(true);
      },
      (msg) => {
        setPhotoIsPlaying(false);
        setPhotoError(msg);
      },
    );
  }, [photoCurrentSrc, photoVolume, playHtmlAudioElement]);

  const togglePhotoMusicPlay = useCallback(async () => {
    if (photoIsPlaying) {
      pausePhotoMusic();
    } else {
      await playPhotoMusic();
    }
  }, [pausePhotoMusic, photoIsPlaying, playPhotoMusic]);

  const seekPhotoMusic = useCallback((time: number) => {
    const safeTime = Math.max(0, Number.isFinite(time) ? time : 0);
    if (photoAudioRef.current) {
      photoAudioRef.current.currentTime = safeTime;
    }
    setPhotoCurrentTime(safeTime);
  }, []);

  const setPhotoVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    setPhotoVolumeState(clamped);
    if (photoAudioRef.current) {
      photoAudioRef.current.volume = clamped;
    }
  }, []);

  const dismissPhotoAutoplayNotice = useCallback(() => {
    setPhotoAutoplayBlocked(false);
  }, []);

  const pauseAllPlayers = useCallback(() => {
    pauseBackground();
    pausePlaylist();
    stopPhotoMusic();
  }, [pauseBackground, pausePlaylist, stopPhotoMusic]);

  // Playlist Audio Ended handler (handles Repeat One / Repeat All / Shuffle / Off)
  const handlePlaylistEnded = useCallback(() => {
    if (playlistRepeat === 'one' && playlistAudioRef.current) {
      playlistAudioRef.current.currentTime = 0;
      setPlaylistCurrentTime(0);
      playlistAudioRef.current
        .play()
        .then(() => setPlaylistIsPlaying(true))
        .catch(() => setPlaylistIsPlaying(false));
      return;
    }

    if (playlistTracks.length === 0) {
      setPlaylistIsPlaying(false);
      return;
    }

    const currentIdx = playlistCurrentTrack
      ? playlistTracks.findIndex((t) => t.id === playlistCurrentTrack.id)
      : -1;

    if (playlistShuffle && playlistTracks.length > 1) {
      const next = pickNextTrack('next');
      if (next) {
        setPlaylistCurrentTime(0);
        setPlaylistDuration(0);
        void playPlaylistTrackItem(next);
        return;
      }
    }

    if (playlistRepeat === 'all') {
      const nextIdx =
        currentIdx >= 0 ? (currentIdx + 1) % playlistTracks.length : 0;
      const next = playlistTracks[nextIdx];
      if (next) {
        if (next.id === playlistCurrentTrack?.id && playlistAudioRef.current) {
          playlistAudioRef.current.currentTime = 0;
          setPlaylistCurrentTime(0);
          void playlistAudioRef.current.play();
        } else {
          setPlaylistCurrentTime(0);
          setPlaylistDuration(0);
          void playPlaylistTrackItem(next);
        }
        return;
      }
    }

    // Repeat is 'off'
    if (currentIdx >= 0 && currentIdx < playlistTracks.length - 1) {
      const next = playlistTracks[currentIdx + 1];
      setPlaylistCurrentTime(0);
      setPlaylistDuration(0);
      void playPlaylistTrackItem(next);
    } else {
      setPlaylistIsPlaying(false);
      setPlaylistCurrentTime(0);
    }
  }, [
    pickNextTrack,
    playPlaylistTrackItem,
    playlistCurrentTrack,
    playlistRepeat,
    playlistShuffle,
    playlistTracks,
  ]);

  const anyAudioPlaying = bgIsPlaying || playlistIsPlaying || photoIsPlaying;

  const controllerValue = useMemo<MusicControllerContextValue>(
    () => ({
      backgroundAudioRef,
      playlistAudioRef,
      photoAudioRef,
      bgTracks,
      bgActiveTrackId,
      bgCurrentTrack,
      bgTrackTitle,
      bgEnabled,
      bgIsPlaying,
      bgVolume,
      bgAutoplayBlocked,
      bgError,
      playlistTracks,
      playlistActiveTrackId,
      playlistCurrentTrack,
      playlistTrackTitle,
      playlistEnabled,
      playlistIsPlaying,
      playlistVolume,
      playlistShuffle,
      playlistRepeat,
      playlistAutoplayBlocked,
      playlistError,
      photoCurrentId,
      photoCurrentTitle,
      photoCurrentSrc,
      photoIsPlaying,
      photoVolume,
      photoAutoplayBlocked,
      photoError,
      anyAudioPlaying,
      playBackground,
      pauseBackground,
      toggleBackgroundPlay,
      setBackgroundEnabled,
      toggleBackgroundEnabled,
      setBackgroundVolume,
      setBackgroundTheme,
      selectBackgroundTrack,
      uploadBackgroundFiles,
      deleteBackgroundTrack,
      dismissBackgroundAutoplayNotice,
      playPlaylist,
      pausePlaylist,
      stopPlaylist,
      togglePlaylistPlay,
      setPlaylistEnabled,
      togglePlaylistEnabled,
      nextPlaylistTrack,
      prevPlaylistTrack,
      seekPlaylist,
      setPlaylistVolume,
      togglePlaylistShuffle,
      cyclePlaylistRepeat,
      selectPlaylistTrack,
      uploadPlaylistFiles,
      deletePlaylistTrack,
      dismissPlaylistAutoplayNotice,
      openPhotoMusic,
      playPhotoMusic,
      pausePhotoMusic,
      stopPhotoMusic,
      togglePhotoMusicPlay,
      seekPhotoMusic,
      setPhotoVolume,
      dismissPhotoAutoplayNotice,
      pauseAllPlayers,
      registerNotifier,
    }),
    [
      anyAudioPlaying,
      bgActiveTrackId,
      bgAutoplayBlocked,
      bgCurrentTrack,
      bgEnabled,
      bgError,
      bgIsPlaying,
      bgTrackTitle,
      bgTracks,
      bgVolume,
      cyclePlaylistRepeat,
      deleteBackgroundTrack,
      deletePlaylistTrack,
      dismissBackgroundAutoplayNotice,
      dismissPhotoAutoplayNotice,
      dismissPlaylistAutoplayNotice,
      nextPlaylistTrack,
      openPhotoMusic,
      pauseAllPlayers,
      pauseBackground,
      pausePhotoMusic,
      pausePlaylist,
      photoAutoplayBlocked,
      photoCurrentId,
      photoCurrentSrc,
      photoCurrentTitle,
      photoError,
      photoIsPlaying,
      photoVolume,
      playBackground,
      playPhotoMusic,
      playPlaylist,
      playlistActiveTrackId,
      playlistAutoplayBlocked,
      playlistCurrentTrack,
      playlistEnabled,
      playlistError,
      playlistIsPlaying,
      playlistRepeat,
      playlistShuffle,
      playlistTrackTitle,
      playlistTracks,
      playlistVolume,
      prevPlaylistTrack,
      registerNotifier,
      seekPhotoMusic,
      seekPlaylist,
      selectBackgroundTrack,
      selectPlaylistTrack,
      setBackgroundEnabled,
      setBackgroundTheme,
      setBackgroundVolume,
      setPhotoVolume,
      setPlaylistEnabled,
      setPlaylistVolume,
      stopPhotoMusic,
      stopPlaylist,
      toggleBackgroundEnabled,
      toggleBackgroundPlay,
      togglePhotoMusicPlay,
      togglePlaylistEnabled,
      togglePlaylistPlay,
      togglePlaylistShuffle,
      uploadBackgroundFiles,
      uploadPlaylistFiles,
    ],
  );

  const progressValue = useMemo<MusicProgressContextValue>(
    () => ({
      currentTime: playlistCurrentTime,
      duration: playlistDuration,
    }),
    [playlistCurrentTime, playlistDuration],
  );

  const photoProgressValue = useMemo<MusicProgressContextValue>(
    () => ({
      currentTime: photoCurrentTime,
      duration: photoDuration,
    }),
    [photoCurrentTime, photoDuration],
  );

  return (
    <MusicControllerContext.Provider value={controllerValue}>
      <MusicProgressContext.Provider value={progressValue}>
        <PhotoMusicProgressContext.Provider value={photoProgressValue}>
          {/* Audio Element 1: Dedicated Background Music System */}
          <audio
            ref={backgroundAudioRef}
            loop
            preload="auto"
            playsInline
            onPlay={() => {
              setBgAudioPlaying(true);
              setBgAutoplayBlocked(false);
              setBgError(null);
            }}
            onPause={() => setBgAudioPlaying(false)}
            onError={() => {
              setBgAudioPlaying(false);
              if (bgCurrentTrack?.url) {
                setBgError('Unable to load background audio file.');
              }
            }}
            className="hidden"
          />

          {/* Audio Element 2: Completely Independent Playlist Music System */}
          <audio
            ref={playlistAudioRef}
            preload="auto"
            playsInline
            onPlay={() => {
              setPlaylistIsPlaying(true);
              setPlaylistAutoplayBlocked(false);
              setPlaylistError(null);
            }}
            onPause={() => setPlaylistIsPlaying(false)}
            onTimeUpdate={() => {
              const el = playlistAudioRef.current;
              if (!el) return;
              const t = el.currentTime;
              setPlaylistCurrentTime((prev) =>
                Math.abs(t - prev) >= 0.4 ? t : prev,
              );
            }}
            onLoadedMetadata={() => {
              const el = playlistAudioRef.current;
              if (el) {
                setPlaylistDuration(
                  Number.isFinite(el.duration) ? el.duration : 0,
                );
              }
            }}
            onEnded={handlePlaylistEnded}
            onError={() => {
              setPlaylistIsPlaying(false);
              if (playlistCurrentTrack?.url) {
                setPlaylistError('Unable to load playlist song.');
              }
            }}
            className="hidden"
          />

          {/* Audio Element 3: Completely Independent Photo Gallery Music System */}
          <audio
            ref={photoAudioRef}
            preload="auto"
            playsInline
            onPlay={() => {
              setPhotoIsPlaying(true);
              setPhotoAutoplayBlocked(false);
              setPhotoError(null);
            }}
            onPause={() => setPhotoIsPlaying(false)}
            onTimeUpdate={() => {
              const el = photoAudioRef.current;
              if (!el) return;
              const t = el.currentTime;
              setPhotoCurrentTime((prev) =>
                Math.abs(t - prev) >= 0.25 ? t : prev,
              );
            }}
            onLoadedMetadata={() => {
              const el = photoAudioRef.current;
              if (el) {
                setPhotoDuration(
                  Number.isFinite(el.duration) ? el.duration : 0,
                );
              }
            }}
            onEnded={() => {
              setPhotoIsPlaying(false);
              setPhotoCurrentTime(0);
              if (photoAudioRef.current) {
                photoAudioRef.current.currentTime = 0;
              }
            }}
            onError={() => {
              setPhotoIsPlaying(false);
              if (photoCurrentSrc) {
                setPhotoError('Unable to play this photo song.');
              }
            }}
            className="hidden"
          />

          {children}
        </PhotoMusicProgressContext.Provider>
      </MusicProgressContext.Provider>
    </MusicControllerContext.Provider>
  );
}

export function useMusic(): MusicControllerContextValue {
  const ctx = useContext(MusicControllerContext);
  if (!ctx) {
    throw new Error('useMusic must be used inside MusicProvider');
  }
  return ctx;
}

export function useMusicProgress(): MusicProgressContextValue {
  return useContext(MusicProgressContext);
}

export function usePhotoMusicProgress(): MusicProgressContextValue {
  return useContext(PhotoMusicProgressContext);
}
