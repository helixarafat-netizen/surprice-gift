import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Home,
  Lock,
  Menu,
  Play,
  Settings2,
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
import {MusicSettingsModal} from './components/MusicSettingsPanel';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PianoGame} from './components/PianoGame';
import {PWAInstallButton} from './components/PWAInstallButton';
import {PuzzleGame} from './components/PuzzleGame';
import {SecretGiftSection} from './components/ReasonsAndGift';
import {SagaGame} from './components/SagaGame';
import {SpecialDayPopup} from './components/SpecialDayPopup';
import {
  FingerprintSection,
  QuestionSection,
} from './components/SurpriseFlowSections';
import {WelcomeCelebration} from './components/WelcomeCelebration';
import {useMusic} from './context/MusicContext';
import {
  getHomeScreenConfig,
  getQuestions,
  getSecretGiftConfig,
  getWelcomeCelebrationConfig,
  HomeScreenConfig,
  QuestionItem,
  SecretGiftConfig,
  WelcomeCelebrationConfig,
} from './utils/adminAuth';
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
  APP_FORCE_LOCK_EVENT,
  APP_REMOTE_NOTICE_EVENT,
  APP_STATE_SYNCED_EVENT,
  logoutAdminOnServer,
  pushSharedStatePatch,
  sendDeviceHeartbeat,
  startRealtimeSync,
} from './utils/appSync';
import {
  checkAndTriggerDueSpecialDayNotification,
  registerAppServiceWorker,
} from './utils/notificationService';
import {
  signOutCloudAdmin,
  subscribeToFirebaseAuth,
} from './firebase/firestoreSync';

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
  const pageScrollRef = useRef<HTMLDivElement | null>(null);

  // Admin access state (read-only for everyone until admin logs in)
  const [serverIsAdmin, setServerIsAdmin] = useState(false);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [cloudAdminEmail, setCloudAdminEmail] = useState<string | null>(null);
  const isAdmin = serverIsAdmin || isCloudAdmin;
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<
    'controls' | 'photos' | 'questions' | 'specialDays' | 'security'
  >('controls');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [homeConfig, setHomeConfig] = useState<HomeScreenConfig>(() =>
    getHomeScreenConfig(),
  );
  const [welcomeConfig, setWelcomeConfig] = useState<WelcomeCelebrationConfig>(
    () => getWelcomeCelebrationConfig(),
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
  const [musicSettingsOpen, setMusicSettingsOpen] = useState(false);

  // Dual independent root music controller (Background Audio + Playlist Audio)
  const {
    bgTrackTitle,
    bgEnabled,
    bgIsPlaying,
    bgAutoplayBlocked,
    playlistIsPlaying,
    playlistAutoplayBlocked,
    playBackground,
    pauseBackground,
    toggleBackgroundPlay,
    setBackgroundTheme,
    playPlaylist,
    pauseAllPlayers,
    registerNotifier,
    dismissBackgroundAutoplayNotice,
    dismissPlaylistAutoplayNotice,
  } = useMusic();

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  useEffect(() => {
    registerNotifier(showToast);
    return () => registerNotifier(null);
  }, [registerNotifier, showToast]);

  // Register Service Worker & start real-time cross-device sync on boot
  useEffect(() => {
    void registerAppServiceWorker();
    const stopSync = startRealtimeSync();
    const stopAuth = subscribeToFirebaseAuth((user, cloudAdmin) => {
      setIsCloudAdmin(cloudAdmin);
      setCloudAdminEmail(cloudAdmin ? user?.email ?? null : null);
      void sendDeviceHeartbeat();
    });
    const handleRemoteState = () => {
      setHomeConfig(getHomeScreenConfig());
      setWelcomeConfig(getWelcomeCelebrationConfig());
      setSecretGiftConfig(getSecretGiftConfig());
      setQuestions(getQuestions());
      setSpecialDaysSettings(getSpecialDaysSettings());
    };
    window.addEventListener(APP_STATE_SYNCED_EVENT, handleRemoteState);
    return () => {
      stopSync();
      stopAuth();
      window.removeEventListener(APP_STATE_SYNCED_EVENT, handleRemoteState);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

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
    pageScrollRef.current?.scrollTo({top: 0});
    window.scrollTo(0, 0);
  }, []);

  const handleUnlockPin = useCallback(() => {
    setStage('questions');
    setActivePage('welcome');
    window.scrollTo(0, 0);
  }, []);

  const handleLockApp = useCallback(() => {
    void logoutAdminOnServer();
    void signOutCloudAdmin();
    setAnswers({});
    setServerIsAdmin(false);
    setAdminModalOpen(false);
    setMusicSettingsOpen(false);
    setMenuOpen(false);
    setStage('locked');
    setActivePage('welcome');
    pauseAllPlayers();
    window.scrollTo(0, 0);
  }, [pauseAllPlayers]);

  useEffect(() => {
    const handleForceLock = () => {
      handleLockApp();
    };
    const handleRemoteNotice = (event: Event) => {
      const detail = (event as CustomEvent<{message?: string}>).detail;
      if (detail?.message) {
        showToast(detail.message);
      }
    };
    window.addEventListener(APP_FORCE_LOCK_EVENT, handleForceLock);
    window.addEventListener(APP_REMOTE_NOTICE_EVENT, handleRemoteNotice);
    return () => {
      window.removeEventListener(APP_FORCE_LOCK_EVENT, handleForceLock);
      window.removeEventListener(APP_REMOTE_NOTICE_EVENT, handleRemoteNotice);
    };
  }, [handleLockApp, showToast]);

  const handleAnswer = useCallback((questionId: number, choice: 'Yes' | 'No') => {
    setAnswers((prev) => ({...prev, [questionId]: choice}));
    setStarBurstKey((k) => k + 1);
  }, []);

  const handleFinishQuestions = useCallback(() => {
    setStage('fingerprint');
    window.scrollTo(0, 0);
  }, []);

  const handleFingerprintComplete = useCallback(() => {
    if (bgEnabled) {
      const todaySpecial = getTodaySpecialDay();
      void playBackground(
        todaySpecial === 'birthday' ? 'birthday' : 'romantic',
      );
    }
    setStage('welcomeSplash');
    window.scrollTo(0, 0);
  }, [bgEnabled, playBackground]);

  const handleEnterFromCelebration = useCallback(() => {
    if (bgEnabled && !bgIsPlaying) {
      const todaySpecial = getTodaySpecialDay();
      void playBackground(
        todaySpecial === 'birthday' ? 'birthday' : 'romantic',
      );
    }
    setStage('unlocked');
    setActivePage('welcome');
    showToast('Your surprise is ready, Anisha! 💞');
    window.scrollTo(0, 0);
  }, [bgEnabled, bgIsPlaying, playBackground, showToast]);

  const handleBackFromCelebration = useCallback(() => {
    pauseBackground();
    setStage('fingerprint');
    window.scrollTo(0, 0);
  }, [pauseBackground]);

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
    setBackgroundTheme('birthday');
  }, [setBackgroundTheme]);

  const closeBirthdayExperience = useCallback(() => {
    setBirthdayCelebrationOpen(false);
    setBackgroundTheme('romantic');
  }, [setBackgroundTheme]);

  // Show special day popup automatically once per session when unlocked on Feb 10 or 23rd (or notification launch param)
  useEffect(() => {
    if (stage !== 'unlocked') return;
    let querySpecial: SpecialDayType | null = null;
    try {
      const params = new URLSearchParams(window.location.search);
      const sp = params.get('special');
      if (sp === 'birthday' || sp === 'anniversary') {
        querySpecial = sp;
        params.delete('special');
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      // Ignore URL parsing errors
    }

    if (querySpecial === 'birthday') {
      openBirthdayExperience();
      return;
    }
    if (querySpecial === 'anniversary') {
      setActivePage('calendar');
      openSpecialPopupForType('anniversary');
      return;
    }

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
  }, [stage, openSpecialPopupForType, openBirthdayExperience]);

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
      const payload = event.data as
        | {type?: string; url?: string; data?: {url?: string}}
        | undefined;
      if (payload?.type !== 'SPECIAL_DAY_NOTIFICATION_CLICK') return;
      if (stage !== 'unlocked') return;
      const targetUrl = payload.data?.url || payload.url || '';
      if (targetUrl.includes('special=birthday')) {
        openBirthdayExperience();
      } else if (targetUrl.includes('special=anniversary')) {
        setActivePage('calendar');
        openSpecialPopupForType('anniversary');
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [stage, openBirthdayExperience, openSpecialPopupForType]);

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

  const isLockedStage = stage === 'locked' || stage === 'questions';
  const isFingerStage = stage === 'fingerprint';
  const isWelcomeStage = stage === 'welcomeSplash';
  const isHomeStage = stage === 'unlocked';
  const pageScrollClass = isLockedStage
    ? 'lock-page'
    : isFingerStage
      ? 'finger-page'
      : isWelcomeStage
        ? 'welcome-page'
        : 'home-page';

  return (
    <div className={`${pageScrollClass} relative flex flex-col`}>
      {isHomeStage ? <FloatingStickers /> : null}
      <MovingBubuDuduLayer />
      <FallingStars triggerKey={starBurstKey} />
      <OfflineIndicator />

      {stage === 'locked' ? (
        <LockScreen onUnlock={handleUnlockPin} />
      ) : stage === 'welcomeSplash' ? (
        <WelcomeCelebration
          config={welcomeConfig}
          isMusicPlaying={bgIsPlaying}
          musicLabel={bgTrackTitle}
          onToggleMusic={() => void toggleBackgroundPlay()}
          onContinue={handleEnterFromCelebration}
          onBack={handleBackFromCelebration}
        />
      ) : (
        <main
          className={`relative mx-auto flex w-full max-w-[1140px] flex-1 flex-col px-3 pt-3 sm:px-6 sm:pt-5 ${
            isLockedStage || isFingerStage
              ? 'pb-6 sm:pb-8'
              : 'pb-10 sm:pb-12'
          }`}
        >
          {/* Top Bar: Menu on Left, Centered App Name, Music Settings & Background Audio Toggle on Right */}
          <header className="relative z-[45] mb-3 grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-2 border-b border-[#f3d4e0] pb-2.5 sm:mb-4 sm:gap-4 sm:pb-3.5">
            <div ref={menuRef} className="relative z-[45] shrink-0">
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
                        setMusicSettingsOpen(true);
                      }}
                      className="glass-menu-item flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-[#6a2c48] hover:text-[#b8295c]"
                    >
                      <Settings2 className="h-4 w-4 shrink-0 text-[#c93b6b]" />
                      <span>Music Settings</span>
                    </button>
                  ) : null}

                  {stage === 'unlocked' ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        void toggleBackgroundPlay();
                      }}
                      className="glass-menu-item flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-[#6a2c48] hover:text-[#b8295c]"
                    >
                      {bgIsPlaying ? (
                        <>
                          <VolumeX className="h-4 w-4 shrink-0 text-[#c93b6b]" />
                          <span>Pause background</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4 shrink-0 text-[#c93b6b]" />
                          <span>Play background</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  <PWAInstallButton
                    variant="menuItem"
                    onAction={() => setMenuOpen(false)}
                  />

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

            <div className="flex shrink-0 items-center justify-end gap-1.5">
              {stage === 'unlocked' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMusicSettingsOpen(true)}
                    aria-label="Open music settings"
                    title="Music Settings (Background & Playlist)"
                    className={`glass-menu-btn inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:h-10 sm:w-10 ${
                      playlistIsPlaying
                        ? 'text-[#b8295c]'
                        : 'text-[#7d3655] hover:text-[#b8295c]'
                    }`}
                  >
                    <Settings2 className="h-4 w-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleBackgroundPlay()}
                    aria-label={
                      bgIsPlaying
                        ? 'Pause background music'
                        : 'Play background music'
                    }
                    title={
                      bgIsPlaying
                        ? 'Tap to pause background music'
                        : 'Tap to play background music'
                    }
                    className={`glass-menu-btn inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:h-10 sm:px-3.5 sm:text-xs ${
                      bgIsPlaying
                        ? 'text-[#b8295c]'
                        : 'text-[#8f5770] hover:text-[#b8295c]'
                    }`}
                  >
                    {bgIsPlaying ? (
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
                </>
              ) : null}
            </div>
          </header>

          {/* Responsive Page Navigation with Frosted Glass Touch Effect (no horizontal scrolling) */}
          {stage === 'unlocked' ? (
            <nav
              aria-label="Gift pages"
              className="relative z-[38] mb-3 flex shrink-0 flex-wrap items-center justify-center gap-2 px-1 py-1 sm:mb-4 sm:gap-3 md:gap-3.5"
            >
              <button
                type="button"
                onClick={() => navigatePage('welcome')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm ${
                  activePage === 'welcome'
                    ? 'glass-menu-btn-active'
                    : 'glass-menu-btn text-[#7d3655] hover:text-[#b8295c]'
                }`}
              >
                <Home className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>Home</span>
              </button>
              {PAGE_ORDER.map((item) => {
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigatePage(item.id)}
                    className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:px-5 sm:py-2.5 sm:text-sm ${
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
            <div className="animate-page-enter flex w-full flex-1 flex-col">
              <p className="shrink-0 text-[10px] font-semibold tracking-[0.2em] text-[#b45b81] uppercase sm:text-[11px]">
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
            <div className="animate-page-enter flex w-full flex-1 flex-col">
              <div className="relative z-40 mb-1.5 flex shrink-0 items-center justify-between gap-2 sm:mb-2">
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#b45b81] uppercase sm:text-[11px]">
                  Step 2 of 2 · Unlock Your Surprise
                </p>
                <button
                  type="button"
                  onClick={() => setStage('questions')}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-3 py-1 text-[11px] font-semibold text-[#7d3655] transition-colors hover:border-[#df6798] hover:text-[#b8295c] sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
                >
                  <ArrowLeft className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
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

          {/* Unlocked Separate Pages (natural vertical scrolling enabled on .home-page) */}
          {stage === 'unlocked' ? (
            <div ref={pageScrollRef} className="flex w-full flex-1 flex-col">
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
                      setAdminInitialTab('photos');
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
                    onOpenAdmin={() => {
                      setAdminInitialTab('controls');
                      setAdminModalOpen(true);
                    }}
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
                      if (isAdmin) {
                        void pushSharedStatePatch({specialDaysSettings: saved});
                      }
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
                <div className="mt-6 flex items-center justify-between gap-4 border-t border-[#f3d4e0] pt-4">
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

          <footer className="mt-5 shrink-0 border-t border-[#f3d4e0] pt-4 text-center text-sm text-[#9c657d]">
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
          isMusicPlaying={bgIsPlaying}
          onToggleMusic={() => void toggleBackgroundPlay('birthday')}
          onClose={closeBirthdayExperience}
        />
      ) : null}

      {/* Admin Panel & Login Modal */}
      <AdminPanelModal
        open={adminModalOpen}
        isAdmin={isAdmin}
        isCloudAdmin={isCloudAdmin}
        cloudAdminEmail={cloudAdminEmail}
        initialTab={adminInitialTab}
        onClose={() => setAdminModalOpen(false)}
        onLoginSuccess={() => setServerIsAdmin(true)}
        onLogout={() => {
          void logoutAdminOnServer();
          void signOutCloudAdmin();
          setServerIsAdmin(false);
          showToast('Admin mode locked 🔒');
        }}
        onNavigate={navigatePage}
        onHomeConfigUpdated={(nextConfig) => setHomeConfig(nextConfig)}
        onWelcomeConfigUpdated={(nextConfig) => setWelcomeConfig(nextConfig)}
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

      {/* Quick Dual-Audio Music Settings Modal */}
      <MusicSettingsModal
        open={musicSettingsOpen}
        onClose={() => setMusicSettingsOpen(false)}
        onOpenMusicPage={() => navigatePage('melody')}
      />

      {/* Browser Autoplay Prompt (shown only when playback is blocked away from the Music page) */}
      {(stage === 'welcomeSplash' || stage === 'unlocked') &&
      activePage !== 'melody' &&
      (bgAutoplayBlocked || playlistAutoplayBlocked) ? (
        <div className="animate-pop-in fixed right-4 bottom-20 z-40 flex flex-wrap items-center gap-2 rounded-2xl border border-[#eb9bbb] bg-[#fff5f9]/95 px-3.5 py-2.5 text-xs text-[#6a2c48] shadow-[0_12px_28px_rgba(184,72,117,0.18)] backdrop-blur-sm sm:right-6">
          {bgAutoplayBlocked ? (
            <button
              type="button"
              onClick={() => void playBackground()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3.5 text-xs font-semibold text-white shadow-sm"
            >
              <Play className="h-3 w-3" />
              <span>Tap to Start Background Music</span>
            </button>
          ) : null}
          {playlistAutoplayBlocked ? (
            <button
              type="button"
              onClick={() => void playPlaylist()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3.5 text-xs font-semibold text-white shadow-sm"
            >
              <Play className="h-3 w-3" />
              <span>Tap to Start Playlist</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              dismissBackgroundAutoplayNotice();
              dismissPlaylistAutoplayNotice();
            }}
            className="cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#8f5770]"
          >
            Dismiss
          </button>
        </div>
      ) : null}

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
