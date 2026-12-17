import {useCallback, useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, Home, Lock} from 'lucide-react';
import {BreakBricksGame} from './components/BreakBricksGame';
import {BubbleGame} from './components/BubbleGame';
import {MovingBubuDuduLayer} from './components/BubuDudu';
import {FallingStars} from './components/FallingStars';
import {FloatingStickers} from './components/FloatingStickers';
import {GiftPageId, HubPage} from './components/HubPage';
import {LockScreen} from './components/LockScreen';
import {LoveLetterSection} from './components/LoveLetterSection';
import {MelodyPlayer} from './components/MelodyPlayer';
import {MemoriesGallery} from './components/MemoriesGallery';
import {PianoGame} from './components/PianoGame';
import {PuzzleGame} from './components/PuzzleGame';
import {SecretGiftSection} from './components/ReasonsAndGift';
import {SagaGame} from './components/SagaGame';
import {
  FingerprintSection,
  QuestionSection,
} from './components/SurpriseFlowSections';
import {WelcomeCelebration} from './components/WelcomeCelebration';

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

  // Persistent background audio state so music keeps playing across pages
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [trackName, setTrackName] = useState<string>('Play a song for us');
  const [isPlaying, setIsPlaying] = useState(false);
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

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  const navigatePage = useCallback((nextPage: GiftPageId) => {
    setActivePage(nextPage);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleUnlockPin = useCallback(() => {
    setStage('questions');
    setActivePage('welcome');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleLockApp = useCallback(() => {
    setAnswers({});
    setStage('locked');
    setActivePage('welcome');
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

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
    setStage('welcomeSplash');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleEnterFromCelebration = useCallback(() => {
    setStage('unlocked');
    setActivePage('welcome');
    showToast('Your surprise is ready, Anisha! 💞');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [showToast]);

  const handleBackFromCelebration = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    setStage('fingerprint');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleSelectAudioFile = useCallback(
    (file: File) => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const nextUrl = URL.createObjectURL(file);
      setAudioUrl(nextUrl);
      setTrackName(file.name.replace(/\.[^/.]+$/, ''));
      setCurrentTime(0);
      setDuration(0);

      window.setTimeout(() => {
        const el = audioRef.current;
        if (!el) return;
        el.play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            setIsPlaying(false);
            showToast('Press play to start your music 🎵');
          });
      }, 60);
    },
    [audioUrl, showToast],
  );

  const handleTogglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => showToast('Press play to start your music 🎵'));
    }
  }, [audioUrl, isPlaying, showToast]);

  const handleSeek = useCallback((nextTime: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
    setCurrentTime(nextTime);
  }, []);

  const allQuestionsAnswered = Object.keys(answers).length === 5;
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
        src={audioUrl ?? undefined}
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
          onContinue={handleEnterFromCelebration}
          onBack={handleBackFromCelebration}
        />
      ) : (
        <main className="relative z-30 mx-auto max-w-[1140px] px-4 pt-6 pb-20 sm:px-7">
          {/* 3-Zone Top Bar */}
          <header className="mb-6 flex items-center justify-between gap-8 border-b border-[#f3d4e0] pb-4">
            <button
              type="button"
              onClick={() => {
                if (stage === 'unlocked') navigatePage('welcome');
              }}
              className="cursor-pointer font-display text-xl font-bold italic tracking-tight text-[#6a2c48] whitespace-nowrap shrink-0 sm:text-2xl"
            >
              🎀 Surprice Gift For Anisha's
            </button>

            {stage === 'unlocked' ? (
              <nav
                aria-label="Gift pages"
                className="hidden items-center gap-7 text-sm font-medium text-[#7e4a61] md:flex"
              >
                {PAGE_ORDER.map((item) => {
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigatePage(item.id)}
                      className={`relative cursor-pointer pb-1 whitespace-nowrap shrink-0 transition-colors ${
                        isActive
                          ? 'font-semibold text-[#b8295c]'
                          : 'text-[#7e4a61] hover:text-[#b8295c]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {isActive ? (
                        <span className="absolute inset-x-0 -bottom-[17px] h-0.5 rounded-full bg-[#c93b6b]" />
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            ) : (
              <div className="hidden md:block" />
            )}

            <button
              type="button"
              onClick={handleLockApp}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-sm font-semibold text-[#7d3655] whitespace-nowrap shrink-0 shadow-[0_5px_16px_rgba(184,72,117,0.09)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#fff5f9] hover:text-[#b8295c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>Lock app</span>
            </button>
          </header>

          {/* Compact Mobile Page Switcher when unlocked */}
          {stage === 'unlocked' ? (
            <nav
              aria-label="Mobile page switcher"
              className="mb-6 flex items-center gap-2 overflow-x-auto pb-1 md:hidden"
            >
              <button
                type="button"
                onClick={() => navigatePage('welcome')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activePage === 'welcome'
                    ? 'border-[#c93b6b] bg-[#c93b6b] text-white'
                    : 'border-[#f3ccdb] bg-white text-[#7d3655]'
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
                    className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'border-[#c93b6b] bg-[#c93b6b] text-white'
                        : 'border-[#f3ccdb] bg-white text-[#7d3655]'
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
                    Page {currentPageIdx + 1} of {PAGE_ORDER.length}
                  </span>
                </div>
              ) : null}

              {activePage === 'welcome' ? (
                <HubPage onNavigate={navigatePage} />
              ) : null}

              {activePage === 'memories' ? (
                <div key="page-memories" className="animate-page-enter">
                  <MemoriesGallery onToast={showToast} />
                </div>
              ) : null}

              {activePage === 'melody' ? (
                <div key="page-melody" className="animate-page-enter">
                  <MelodyPlayer
                    audioUrl={audioUrl}
                    trackName={trackName}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    duration={duration}
                    onSelectFile={handleSelectAudioFile}
                    onTogglePlay={handleTogglePlay}
                    onSeek={handleSeek}
                  />
                </div>
              ) : null}

              {activePage === 'letter' ? (
                <div key="page-letter" className="animate-page-enter">
                  <LoveLetterSection onToast={showToast} />
                </div>
              ) : null}

              {activePage === 'gift' ? (
                <div key="page-gift" className="animate-page-enter">
                  <SecretGiftSection />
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
