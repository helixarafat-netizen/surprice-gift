import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Home,
  Lock,
  Menu,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {AdminPanelModal} from './components/AdminPanelModal';
import {BirthdayCelebration} from './components/BirthdayCelebration';
import {BreakBricksGame} from './components/BreakBricksGame';
import {BubbleGame} from './components/BubbleGame';
import {MovingBubuDuduLayer} from './components/BubuDudu';
import {DiarySection} from './components/DiarySection';
import {FallingStars} from './components/FallingStars';
import {FloatingStickers} from './components/FloatingStickers';
import {GiftPageId, HubPage} from './components/HubPage';
import {LockScreen} from './components/LockScreen';
import {LoveCalendarSection} from './components/LoveCalendarSection';
import {LoveLetterSection} from './components/LoveLetterSection';
import {MelodyPlayer} from './components/MelodyPlayer';
import {MemoriesGallery} from './components/MemoriesGallery';
import {PianoGame} from './components/PianoGame';
import {PuzzleGame} from './components/PuzzleGame';
import {SecretGiftSection} from './components/ReasonsAndGift';
import {SagaGame} from './components/SagaGame';
import {SpecialDayPopup} from './components/SpecialDayPopup';
import {
  FingerprintSection,
  QuestionSection,
} from './components/SurpriseFlowSections';
import {WelcomeCelebration} from './components/WelcomeCelebration';
import {
  getHomeScreenConfig,
  getQuestions,
  getSecretGiftConfig,
  HomeScreenConfig,
  QuestionItem,
  SecretGiftConfig,
} from './utils/adminAuth';
import {clearSavedAudio, getSavedAudio, saveAudioTrack} from './utils/audioDb';
import {
  getDhakaNow,
  getMonthlyAnniversaryWish,
  getSpecialDaysSettings,
  getTodaySpecialDay,
  saveSpecialDaysSettings,
  SpecialDaysSettings,
  SpecialDayType,
} from './utils/loveCalendar';
import {
  checkAndTriggerDueSpecialDayNotification,
  registerAppServiceWorker,
} from './utils/notificationService';
import {romanticMelody} from './utils/romanticMelody';

type AppStage =
  | 'locked'
  | 'questions'
  | 'fingerprint'
  | 'welcomeSplash'
  | 'unlocked';

const PAGE_ORDER: Array<{id: GiftPageId; label: string}> = [
  {id: 'memories', label: 'Photos'},
  {id: 'melody', label: 'Music'},
  {id: 'letter', label: 'Letter'},
  {id: 'calendar', label: 'Calendar'},
  {id: 'diary', label: 'Diary'},
  {id: 'gift', label: 'Gift'},
  {id: 'game', label: 'Game'},
];

export default function App() {
  const [stage, setStage] = useState<AppStage>('locked');
  const [activePage, setActivePage] = useState<GiftPageId>('welcome');
  const [activeGame, setActiveGame] = useState<
    'bricks' | 'puzzle' | 'bubble' | 'piano' | 'saga'
  >('bricks');
  const [answers, setAnswers] = useState<Record<number, 'Yes' | 'No'>>({});
  const [starBurstKey, setStarBurstKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Admin access state (read-only for everyone until admin logs in)
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<
    'controls' | 'questions' | 'specialDays' | 'security'
  >('controls');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [homeConfig, setHomeConfig] = useState<HomeScreenConfig>(() =>
    getHomeScreenConfig(),
  );
  const [secretGiftConfig, setSecretGiftConfig] = useState<SecretGiftConfig>(
    () => getSecretGiftConfig(),
  );
  const [questions, setQuestions] = useState<QuestionItem[]>(() =>
    getQuestions(),
  );
  const [specialDaysSettings, setSpecialDaysSettings] =
    useState<SpecialDaysSettings>(() => getSpecialDaysSettings());
  const [specialPopup, setSpecialPopup] = useState<{
    type: SpecialDayType;
    title: string;
    message: string;
    dateLabel: string;
  } | null>(null);
  const [birthdayCelebrationOpen, setBirthdayCelebrationOpen] = useState(false);

  // Persistent background audio state (Admin-only saved song) + session-only public music state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [trackName, setTrackName] = useState<string>('Play a song for us');
  const [publicAudioUrl, setPublicAudioUrl] = useState<string | null>(null);
  const [publicTrackName, setPublicTrackName] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [melodyPlaying, setMelodyPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  // Load saved admin song & register Service Worker on initial boot
  useEffect(() => {
    let active = true;
    void registerAppServiceWorker();
    void getSavedAudio().then((saved) => {
      if (!active || !saved) return;
      const url = URL.createObjectURL(saved.blob);
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setTrackName(saved.name);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
      if (publicAudioUrl) {
        URL.revokeObjectURL(publicAudioUrl);
      }
      romanticMelody.stop();
    };
  }, [audioUrl, publicAudioUrl]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const navigatePage = useCallback((nextPage: GiftPageId) => {
    setActivePage(nextPage);
    setMenuOpen(false);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleUnlockPin = useCallback(() => {
    setStage('questions');
    setActivePage('welcome');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleLockApp = useCallback(() => {
    setAnswers({});
    setIsAdmin(false);
    setAdminModalOpen(false);
    setMenuOpen(false);
    setStage('locked');
    setActivePage('welcome');
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    if (publicAudioUrl) {
      URL.revokeObjectURL(publicAudioUrl);
      setPublicAudioUrl(null);
      setPublicTrackName('');
    }
    romanticMelody.stop();
    setMelodyPlaying(false);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [publicAudioUrl]);

  const handleAnswer = useCallback((questionId: number, choice: 'Yes' | 'No') => {
    setAnswers((prev) => ({...prev, [questionId]: choice}));
    setStarBurstKey((k) => k + 1);
  }, []);

  const handleFinishQuestions = useCallback(() => {
    setStage('fingerprint');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleFingerprintComplete = useCallback(() => {
    // Request browser fullscreen safely when supported, while also showing the full-viewport animated welcome screen
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // Fullscreen API optional in embedded previews
    }

    // Start the Admin-saved song if available, otherwise play the built-in melody (only after fingerprint)
    if (audioUrl && audioRef.current) {
      romanticMelody.stop();
      setMelodyPlaying(false);
      audioRef.current.currentTime = 0;
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      const todaySpecial = getTodaySpecialDay();
      const started = romanticMelody.start(
        todaySpecial === 'birthday' ? 'birthday' : 'romantic',
      );
      setMelodyPlaying(started);
    }

    setStage('welcomeSplash');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [audioUrl]);

  const handleEnterFromCelebration = useCallback(() => {
    const todaySpecial = getTodaySpecialDay();
    // Ensure music starts smoothly on tap if browser blocked autoplay during hold
    if (audioUrl && audioRef.current && !isPlaying) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else if (!audioUrl && !romanticMelody.isPlaying()) {
      const started = romanticMelody.start(
        todaySpecial === 'birthday' ? 'birthday' : 'romantic',
      );
      setMelodyPlaying(started);
    }
    setStage('unlocked');
    setActivePage('welcome');
    showToast('Your surprise is ready, Anisha! 💞');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [audioUrl, isPlaying, showToast]);

  const handleBackFromCelebration = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    romanticMelody.stop();
    setMelodyPlaying(false);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    setStage('fingerprint');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const openSpecialPopupForType = useCallback(
    (type: SpecialDayType) => {
      const dhaka = getDhakaNow();
      if (type === 'birthday') {
        setSpecialPopup({
          type: 'birthday',
          title: specialDaysSettings.birthdayTitle,
          message: specialDaysSettings.birthdayMessage,
          dateLabel: 'February 10 · Special Birthday',
        });
      } else {
        setSpecialPopup({
          type: 'anniversary',
          title: specialDaysSettings.anniversaryTitle,
          message: getMonthlyAnniversaryWish(
            dhaka.monthKey,
            specialDaysSettings.anniversaryWishes,
          ),
          dateLabel: `23rd Monthly Anniversary · ${dhaka.formattedDate}`,
        });
      }
    },
    [specialDaysSettings],
  );

  const openBirthdayExperience = useCallback(() => {
    setSpecialPopup(null);
    setBirthdayCelebrationOpen(true);
    setStarBurstKey((k) => k + 1);
    const hasCustomAudio = Boolean(publicAudioUrl ?? audioUrl);
    if (!hasCustomAudio && (melodyPlaying || isPlaying)) {
      const started = romanticMelody.start('birthday');
      setMelodyPlaying(started);
    }
  }, [audioUrl, isPlaying, melodyPlaying, publicAudioUrl]);

  const closeBirthdayExperience = useCallback(() => {
    setBirthdayCelebrationOpen(false);
    const hasCustomAudio = Boolean(publicAudioUrl ?? audioUrl);
    if (!hasCustomAudio && melodyPlaying) {
      romanticMelody.start('romantic');
    }
  }, [audioUrl, melodyPlaying, publicAudioUrl]);

  // Show special day popup automatically once per session when unlocked on Feb 10 or 23rd
  useEffect(() => {
    if (stage !== 'unlocked') return;
    const todaySpecial = getTodaySpecialDay();
    if (!todaySpecial) return;
    const dhaka = getDhakaNow();
    const sessionKey = `sweetheartPopupShown_${dhaka.dateKey}`;
    try {
      if (window.sessionStorage.getItem(sessionKey)) return;
      window.sessionStorage.setItem(sessionKey, '1');
    } catch {
      // Proceed even if sessionStorage is restricted
    }
    openSpecialPopupForType(todaySpecial);
  }, [stage, openSpecialPopupForType]);

  // Periodic Asia/Dhaka notification trigger check (with duplicate protection)
  useEffect(() => {
    if (stage !== 'unlocked') return;
    const runCheck = () => {
      void checkAndTriggerDueSpecialDayNotification(specialDaysSettings).then(
        (entry) => {
          if (entry) {
            showToast(`${entry.title} — Reminder sent 🔔`);
          }
        },
      );
    };
    runCheck();
    const intervalId = window.setInterval(runCheck, 30_000);
    return () => window.clearInterval(intervalId);
  }, [stage, specialDaysSettings, showToast]);

  // Handle Service Worker notification clicks while app is open
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as {type?: string; url?: string} | undefined;
      if (payload?.type !== 'SPECIAL_DAY_NOTIFICATION_CLICK') return;
      if (stage !== 'unlocked') return;
      if (payload.url?.includes('special=birthday')) {
        openBirthdayExperience();
      } else if (payload.url?.includes('special=anniversary')) {
        setActivePage('calendar');
        openSpecialPopupForType('anniversary');
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [stage, openBirthdayExperience, openSpecialPopupForType]);

  const effectiveAudioUrl = publicAudioUrl ?? audioUrl;
  const effectiveTrackName = publicAudioUrl ? publicTrackName : trackName;

  const handleSelectAudioFile = useCallback(
    async (file: File) => {
      if (!isAdmin) {
        setAdminModalOpen(true);
        showToast('Admin login required to change background music 🔐');
        return;
      }
      romanticMelody.stop();
      setMelodyPlaying(false);
      if (publicAudioUrl) {
        URL.revokeObjectURL(publicAudioUrl);
        setPublicAudioUrl(null);
        setPublicTrackName('');
      }
      const saved = await saveAudioTrack(file);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const nextUrl = URL.createObjectURL(saved.blob);
      setAudioUrl(nextUrl);
      setTrackName(saved.name);
      setCurrentTime(0);
      setDuration(0);

      window.setTimeout(() => {
        const el = audioRef.current;
        if (!el) return;
        el.play()
          .then(() => {
            setIsPlaying(true);
            showToast('Background music saved & playing 🎵');
          })
          .catch(() => {
            setIsPlaying(false);
            showToast('Background song saved — press play to listen 🎵');
          });
      }, 60);
    },
    [isAdmin, audioUrl, publicAudioUrl, showToast],
  );

  const handleSelectPublicAudioFile = useCallback(
    (file: File) => {
      if (!isAdmin) {
        setAdminModalOpen(true);
        showToast('Admin login required to upload music 🔐');
        return;
      }
      romanticMelody.stop();
      setMelodyPlaying(false);
      if (publicAudioUrl) {
        URL.revokeObjectURL(publicAudioUrl);
      }
      const nextUrl = URL.createObjectURL(file);
      setPublicAudioUrl(nextUrl);
      setPublicTrackName(file.name.replace(/\.[^/.]+$/, ''));
      setCurrentTime(0);
      setDuration(0);

      window.setTimeout(() => {
        const el = audioRef.current;
        if (!el) return;
        el.play()
          .then(() => {
            setIsPlaying(true);
            showToast('Playing your selected song 🎵');
          })
          .catch(() => {
            setIsPlaying(false);
            showToast('Song ready — press play to listen 🎵');
          });
      }, 60);
    },
    [isAdmin, publicAudioUrl, showToast],
  );

  const handleClearPublicAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (publicAudioUrl) {
      URL.revokeObjectURL(publicAudioUrl);
    }
    setPublicAudioUrl(null);
    setPublicTrackName('');
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    showToast('Switched back to default music 🎵');
  }, [publicAudioUrl, showToast]);

  const handleRemoveAudio = useCallback(async () => {
    if (!isAdmin) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    await clearSavedAudio();
    setAudioUrl(null);
    setTrackName('Play a song for us');
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    showToast('Saved background song removed 🎵');
  }, [isAdmin, audioUrl, showToast]);

  const handleTogglePlay = useCallback(() => {
    if (stage !== 'unlocked' && stage !== 'welcomeSplash') return;
    const el = audioRef.current;
    if (!el || !effectiveAudioUrl) return;
    romanticMelody.stop();
    setMelodyPlaying(false);
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => showToast('Press play to start your music 🎵'));
    }
  }, [effectiveAudioUrl, isPlaying, showToast, stage]);

  const handleToggleWelcomeMusic = useCallback(() => {
    if (stage !== 'unlocked' && stage !== 'welcomeSplash') return;
    if (effectiveAudioUrl) {
      handleTogglePlay();
      return;
    }
    if (melodyPlaying) {
      romanticMelody.stop();
      setMelodyPlaying(false);
    } else {
      const theme =
        birthdayCelebrationOpen || getTodaySpecialDay() === 'birthday'
          ? 'birthday'
          : 'romantic';
      const started = romanticMelody.start(theme);
      setMelodyPlaying(started);
    }
  }, [birthdayCelebrationOpen, effectiveAudioUrl, handleTogglePlay, melodyPlaying, stage]);

  const handleSeek = useCallback((nextTime: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
    setCurrentTime(nextTime);
  }, []);

  const anyMusicPlaying = effectiveAudioUrl ? isPlaying : melodyPlaying;

  const allQuestionsAnswered =
    questions.length > 0 &&
    questions.every((q) => Boolean(answers[q.id]));
  const currentPageIdx = PAGE_ORDER.findIndex((p) => p.id === activePage);
  const prevPage =
    currentPageIdx > 0 ? PAGE_ORDER[currentPageIdx - 1] : null;
  const nextPage =
    currentPageIdx >= 0 && currentPageIdx < PAGE_ORDER.length - 1
      ? PAGE_ORDER[currentPageIdx + 1]
      : null;

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <FloatingStickers />
      <MovingBubuDuduLayer />
      <FallingStars triggerKey={starBurstKey} />

      {/* Persistent Audio Element */}
      <audio
        ref={audioRef}
        src={effectiveAudioUrl ?? undefined}
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) setDuration(audioRef.current.duration);
        }}
        onEnded={() => setIsPlaying(false)}
        className="hidden"
      />

      {stage === 'locked' ? (
        <LockScreen onUnlock={handleUnlockPin} />
      ) : stage === 'welcomeSplash' ? (
        <WelcomeCelebration
          isMusicPlaying={audioUrl ? isPlaying : melodyPlaying}
          musicLabel={audioUrl ? trackName : 'Romantic Melody'}
          onToggleMusic={handleToggleWelcomeMusic}
          onContinue={handleEnterFromCelebration}
          onBack={handleBackFromCelebration}
        />
      ) : (
        <main className="relative z-30 mx-auto max-w-[1140px] px-4 pt-5 pb-20 sm:px-7 sm:pt-6">
          {/* Top Bar: Menu on Left, Centered App Name (never truncated on Android) */}
          <header className="mb-5 grid grid-cols-[auto_1fr_auto] items-center gap-2 border-b border-[#f3d4e0] pb-4 sm:gap-4">
            <div ref={menuRef} className="relative z-40 shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className={`glass-menu-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:h-10 sm:gap-2 sm:px-4 sm:text-sm ${
                  menuOpen || isAdmin
                    ? 'text-[#b8295c]'
                    : 'text-[#7d3655] hover:text-[#b8295c]'
                }`}
              >
                <Menu className="h-4 w-4 shrink-0" />
                <span>Menu</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  aria-label="App menu"
                  className="animate-pop-in glass-menu-panel absolute left-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border p-1.5"
                >
                  {stage === 'unlocked' ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setAdminInitialTab('controls');
                        setAdminModalOpen(true);
                      }}
                      className="glass-menu-item flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-[#6a2c48] hover:text-[#b8295c]"
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[#c93b6b]" />
                      <span className="truncate">
                        {isAdmin ? 'Admin Panel (Active)' : 'Admin Panel'}
                      </span>
                    </button>
                  ) : null}

                  {stage === 'unlocked' ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        handleToggleWelcomeMusic();
                      }}
                      className="glass-menu-item flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-[#6a2c48] hover:text-[#b8295c]"
                    >
                      {anyMusicPlaying ? (
                        <>
                          <VolumeX className="h-4 w-4 shrink-0 text-[#c93b6b]" />
                          <span>Turn off music</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4 shrink-0 text-[#c93b6b]" />
                          <span>Play music</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLockApp}
                    className="glass-menu-item flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-[#6a2c48] hover:text-[#b8295c]"
                  >
                    <Lock className="h-4 w-4 shrink-0 text-[#c93b6b]" />
                    <span>Lock app</span>
                  </button>
                </div>
              ) : null}
            </div>

            <div className="min-w-0 px-1 text-center">
              <button
                type="button"
                onClick={() => {
                  if (stage === 'unlocked') navigatePage('welcome');
                }}
                className="no-glass inline-block w-full cursor-pointer font-display text-[15px] leading-snug font-bold italic tracking-tight text-[#6a2c48] [text-wrap:balance] sm:text-xl md:text-2xl"
              >
                🎀 Surprice Gift For Anisha's
              </button>
            </div>

            <div className="flex w-[64px] shrink-0 justify-end sm:w-[104px]">
              {stage === 'unlocked' ? (
                <button
                  type="button"
                  onClick={handleToggleWelcomeMusic}
                  aria-label={
                    anyMusicPlaying
                      ? 'Turn off background music'
                      : 'Play background music'
                  }
                  title={
                    anyMusicPlaying
                      ? 'Tap to turn off background music'
                      : 'Tap to play background music'
                  }
                  className={`glass-menu-btn inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:h-10 sm:px-3.5 sm:text-xs ${
                    anyMusicPlaying
                      ? 'text-[#b8295c]'
                      : 'text-[#8f5770] hover:text-[#b8295c]'
                  }`}
                >
                  {anyMusicPlaying ? (
                    <>
                      <Volume2 className="h-4 w-4 shrink-0" />
                      <span className="sm:hidden">On</span>
                      <span className="hidden sm:inline">Music On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-4 w-4 shrink-0" />
                      <span className="sm:hidden">Off</span>
                      <span className="hidden sm:inline">Music Off</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>
          </header>

          {/* Responsive Page Navigation with Frosted Glass Touch Effect */}
          {stage === 'unlocked' ? (
            <nav
              aria-label="Gift pages"
              className="mb-6 flex items-center gap-2 overflow-x-auto px-0.5 py-1.5 md:justify-center md:gap-4"
            >
              <button
                type="button"
                onClick={() => navigatePage('welcome')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:text-sm ${
                  activePage === 'welcome'
                    ? 'glass-menu-btn-active'
                    : 'glass-menu-btn text-[#7d3655] hover:text-[#b8295c]'
                }`}
              >
                <Home className="h-3.5 w-3.5" />
                <span>Home</span>
              </button>
              {PAGE_ORDER.map((item) => {
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigatePage(item.id)}
                    className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:text-sm ${
                      isActive
                        ? 'glass-menu-btn-active'
                        : 'glass-menu-btn text-[#7d3655] hover:text-[#b8295c]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : null}

          {/* Guided Step 1: One-by-One Questions Page */}
          {stage === 'questions' ? (
            <div className="animate-page-enter">
              <p className="text-[11px] font-semibold tracking-[0.24em] text-[#b45b81] uppercase">
                Step 1 of 2 · Before you enter
              </p>

              <QuestionSection
                questions={questions}
                answers={answers}
                onAnswer={handleAnswer}
                onFinishQuestions={handleFinishQuestions}
              />
            </div>
          ) : null}

          {/* Guided Step 2: Magic Fingerprint Page */}
          {stage === 'fingerprint' ? (
            <div className="animate-page-enter">
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold tracking-[0.24em] text-[#b45b81] uppercase">
                  Step 2 of 2 · Unlock Your Surprise
                </p>
                <button
                  type="button"
                  onClick={() => setStage('questions')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#7d3655] transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Questions</span>
                </button>
              </div>

              <FingerprintSection
                allQuestionsAnswered={allQuestionsAnswered}
                unlocked={false}
                onComplete={handleFingerprintComplete}
              />
            </div>
          ) : null}

          {/* Unlocked Separate Pages */}
          {stage === 'unlocked' ? (
            <div>
              {activePage !== 'welcome' ? (
                <div className="mb-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => navigatePage('welcome')}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#7d3655] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:text-[#b8295c]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to Home</span>
                  </button>

                  <span className="text-xs font-medium text-[#9c657d] tabular-nums">
                    {currentPageIdx >= 0
                      ? `Page ${currentPageIdx + 1} of ${PAGE_ORDER.length}`
                      : 'Admin Music Player'}
                  </span>
                </div>
              ) : null}

              {activePage === 'welcome' ? (
                <HubPage
                  homeConfig={homeConfig}
                  onBearHappy={() => setStarBurstKey((k) => k + 1)}
                />
              ) : null}

              {activePage === 'memories' ? (
                <div key="page-memories" className="animate-page-enter">
                  <MemoriesGallery
                    isAdmin={isAdmin}
                    onOpenAdmin={() => {
                      setAdminInitialTab('controls');
                      setAdminModalOpen(true);
                    }}
                    onToast={showToast}
                  />
                </div>
              ) : null}

              {activePage === 'melody' ? (
                <div key="page-melody" className="animate-page-enter">
                  <MelodyPlayer
                    isAdmin={isAdmin}
                    audioUrl={effectiveAudioUrl}
                    trackName={effectiveTrackName}
                    hasPublicOverride={Boolean(publicAudioUrl)}
                    isPlaying={isPlaying}
                    melodyPlaying={melodyPlaying}
                    currentTime={currentTime}
                    duration={duration}
                    onOpenAdmin={() => {
                      setAdminInitialTab('controls');
                      setAdminModalOpen(true);
                    }}
                    onSelectFile={handleSelectPublicAudioFile}
                    onClearPublicAudio={handleClearPublicAudio}
                    onTogglePlay={handleTogglePlay}
                    onToggleAnyMusic={handleToggleWelcomeMusic}
                    onSeek={handleSeek}
                  />
                </div>
              ) : null}

              {activePage === 'letter' ? (
                <div key="page-letter" className="animate-page-enter">
                  <LoveLetterSection
                    isAdmin={isAdmin}
                    onOpenAdmin={() => {
                      setAdminInitialTab('controls');
                      setAdminModalOpen(true);
                    }}
                    onToast={showToast}
                  />
                </div>
              ) : null}

              {activePage === 'calendar' ? (
                <div key="page-calendar" className="animate-page-enter">
                  <LoveCalendarSection
                    settings={specialDaysSettings}
                    isAdmin={isAdmin}
                    onOpenAdminNotifications={() => {
                      setAdminInitialTab('specialDays');
                      setAdminModalOpen(true);
                    }}
                    onUpdateSettings={(next) => {
                      const saved = saveSpecialDaysSettings(next);
                      setSpecialDaysSettings(saved);
                    }}
                    onOpenSpecialDay={(type) => openSpecialPopupForType(type)}
                    onOpenBirthdayCelebration={openBirthdayExperience}
                    onToast={showToast}
                  />
                </div>
              ) : null}

              {activePage === 'diary' ? (
                <div key="page-diary" className="animate-page-enter">
                  <DiarySection
                    isAdmin={isAdmin}
                    onOpenAdmin={() => setAdminModalOpen(true)}
                    onToast={showToast}
                  />
                </div>
              ) : null}

              {activePage === 'gift' ? (
                <div key="page-gift" className="animate-page-enter">
                  <SecretGiftSection
                    giftConfig={secretGiftConfig}
                    isAdmin={isAdmin}
                    onOpenAdmin={() => setAdminModalOpen(true)}
                    onGiftConfigUpdated={(nextConfig) =>
                      setSecretGiftConfig(nextConfig)
                    }
                    onToast={showToast}
                  />
                </div>
              ) : null}

              {activePage === 'game' ? (
                <div key="page-game" className="animate-page-enter">
                  <div className="mb-4 flex items-center justify-center sm:justify-start">
                    <div className="inline-flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-[#f2c8d8] bg-white p-1.5 shadow-sm">
                      <button
                        type="button"
                        onClick={() => setActiveGame('bricks')}
                        className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                          activeGame === 'bricks'
                            ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                            : 'text-[#7d3655] hover:text-[#b8295c]'
                        }`}
                      >
                        Break Bricks 🧱
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveGame('puzzle')}
                        className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                          activeGame === 'puzzle'
                            ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                            : 'text-[#7d3655] hover:text-[#b8295c]'
                        }`}
                      >
                        Puzzle Game 🧩
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveGame('bubble')}
                        className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                          activeGame === 'bubble'
                            ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                            : 'text-[#7d3655] hover:text-[#b8295c]'
                        }`}
                      >
                        Bubble Shooter 🫧
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveGame('piano')}
                        className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                          activeGame === 'piano'
                            ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                            : 'text-[#7d3655] hover:text-[#b8295c]'
                        }`}
                      >
                        Piano Game 🎹
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveGame('saga')}
                        className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                          activeGame === 'saga'
                            ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                            : 'text-[#7d3655] hover:text-[#b8295c]'
                        }`}
                      >
                        Candy Crush Saga 🍬
                      </button>
                    </div>
                  </div>

                  {activeGame === 'bricks' ? (
                    <BreakBricksGame />
                  ) : activeGame === 'puzzle' ? (
                    <PuzzleGame />
                  ) : activeGame === 'bubble' ? (
                    <BubbleGame />
                  ) : activeGame === 'piano' ? (
                    <PianoGame />
                  ) : (
                    <SagaGame />
                  )}
                </div>
              ) : null}

              {/* Bottom Page Stepper */}
              {activePage !== 'welcome' ? (
                <div className="mt-12 flex items-center justify-between gap-4 border-t border-[#f3d4e0] pt-6">
                  {prevPage ? (
                    <button
                      type="button"
                      onClick={() => navigatePage(prevPage.id)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-5 py-2.5 text-sm font-semibold text-[#7d3655] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:text-[#b8295c]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>{prevPage.label}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigatePage('welcome')}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-5 py-2.5 text-sm font-semibold text-[#7d3655] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:text-[#b8295c]"
                    >
                      <Home className="h-4 w-4" />
                      <span>Home</span>
                    </button>
                  )}

                  {nextPage ? (
                    <button
                      type="button"
                      onClick={() => navigatePage(nextPage.id)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.26)] transition-all hover:-translate-y-0.5"
                    >
                      <span>Next: {nextPage.label}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigatePage('welcome')}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.26)] transition-all hover:-translate-y-0.5"
                    >
                      <Home className="h-4 w-4" />
                      <span>Back to Home</span>
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

          <footer className="mt-16 border-t border-[#f3d4e0] pt-8 text-center text-sm text-[#9c657d]">
            <p className="font-medium text-[#7e4a61]">
              Made with endless love 💗
            </p>
            <p className="mt-1 text-xs text-[#ad778e]">
              Our little world, just for us.
            </p>
          </footer>
        </main>
      )}

      {/* Special Day Popup (Feb 10 Birthday & 23rd Anniversary) */}
      <SpecialDayPopup
        open={Boolean(specialPopup)}
        type={specialPopup?.type ?? null}
        title={specialPopup?.title ?? ''}
        message={specialPopup?.message ?? ''}
        dateLabel={specialPopup?.dateLabel ?? ''}
        onClose={() => setSpecialPopup(null)}
        onSeeSurprise={(type) => {
          setSpecialPopup(null);
          setStarBurstKey((k) => k + 1);
          if (type === 'birthday') {
            openBirthdayExperience();
          } else {
            navigatePage('calendar');
            showToast('Happy Monthly Anniversary, My Love! 💗');
          }
        }}
      />

      {/* Full-Screen February 10 Birthday Celebration & Surprise Page */}
      {birthdayCelebrationOpen ? (
        <BirthdayCelebration
          title={specialDaysSettings.birthdayTitle}
          message={specialDaysSettings.birthdayMessage}
          isMusicPlaying={anyMusicPlaying}
          onToggleMusic={() => {
            if (effectiveAudioUrl) {
              handleTogglePlay();
            } else if (melodyPlaying) {
              romanticMelody.stop();
              setMelodyPlaying(false);
            } else {
              const started = romanticMelody.start('birthday');
              setMelodyPlaying(started);
            }
          }}
          onClose={closeBirthdayExperience}
        />
      ) : null}

      {/* Admin Panel & Login Modal */}
      <AdminPanelModal
        open={adminModalOpen}
        isAdmin={isAdmin}
        initialTab={adminInitialTab}
        trackName={trackName}
        hasAudio={Boolean(audioUrl)}
        isMusicPlaying={anyMusicPlaying}
        onClose={() => setAdminModalOpen(false)}
        onLoginSuccess={() => setIsAdmin(true)}
        onLogout={() => {
          setIsAdmin(false);
          showToast('Admin mode locked 🔒');
        }}
        onNavigate={navigatePage}
        onSelectAudioFile={(file) => void handleSelectAudioFile(file)}
        onRemoveAudio={() => void handleRemoveAudio()}
        onToggleMusic={handleToggleWelcomeMusic}
        onHomeConfigUpdated={(nextConfig) => setHomeConfig(nextConfig)}
        onSecretGiftUpdated={(nextConfig) => setSecretGiftConfig(nextConfig)}
        onQuestionsUpdated={(nextQuestions) => {
          setQuestions(nextQuestions);
          setAnswers({});
        }}
        onSpecialDaysUpdated={(nextSettings) =>
          setSpecialDaysSettings(nextSettings)
        }
        onPreviewSpecialDay={(type, fullCelebration) => {
          if (fullCelebration && type === 'birthday') {
            openBirthdayExperience();
          } else {
            openSpecialPopupForType(type);
          }
        }}
        onToast={showToast}
      />

      {/* Toast Notification */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="animate-pop-in fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/20 bg-[#7d3152] px-5 py-2.5 text-sm font-medium text-white shadow-[0_10px_28px_rgba(61,24,40,0.3)]"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}
