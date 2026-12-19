import {type CSSProperties, useCallback, useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, Music2, Pause, Play, Sparkles} from 'lucide-react';
import {
  DEFAULT_WELCOME_CELEBRATION_CONFIG,
  type WelcomeCelebrationConfig,
} from '../utils/adminAuth';
import {BubuDuduDuo} from './BubuDudu';
import {SweetLoveNotification} from './SweetLoveNotification';

interface WelcomeCelebrationProps {
  config?: WelcomeCelebrationConfig;
  isMusicPlaying: boolean;
  musicLabel: string;
  onToggleMusic: () => void;
  onContinue: () => void;
  onBack: () => void;
}

const RISING_EMOJIS = [
  {icon: '❤️', left: '6%', size: 'clamp(20px,3.2vw,28px)', dur: '16s', del: '-2s', sway: '16px', rot: '-8deg'},
  {icon: '🌸', left: '16%', size: 'clamp(22px,3.5vw,30px)', dur: '19s', del: '-9s', sway: '-18px', rot: '10deg'},
  {icon: '💗', left: '26%', size: 'clamp(19px,3vw,26px)', dur: '15s', del: '-5s', sway: '14px', rot: '-6deg'},
  {icon: '🦋', left: '36%', size: 'clamp(22px,3.6vw,32px)', dur: '21s', del: '-14s', sway: '22px', rot: '9deg'},
  {icon: '✨', left: '47%', size: 'clamp(18px,2.8vw,24px)', dur: '14s', del: '-7s', sway: '-12px', rot: '-10deg'},
  {icon: '🌷', left: '58%', size: 'clamp(20px,3.2vw,27px)', dur: '18s', del: '-11s', sway: '16px', rot: '8deg'},
  {icon: '💕', left: '68%', size: 'clamp(20px,3.2vw,27px)', dur: '17s', del: '-3s', sway: '-20px', rot: '-9deg'},
  {icon: '🎀', left: '78%', size: 'clamp(21px,3.3vw,28px)', dur: '20s', del: '-15s', sway: '15px', rot: '11deg'},
  {icon: '💖', left: '88%', size: 'clamp(21px,3.4vw,29px)', dur: '16.5s', del: '-8s', sway: '-14px', rot: '-7deg'},
  {icon: '🧸', left: '11%', size: 'clamp(20px,3.2vw,27px)', dur: '22s', del: '-13s', sway: '18px', rot: '6deg'},
  {icon: '🥰', left: '83%', size: 'clamp(20px,3.2vw,27px)', dur: '19.5s', del: '-1s', sway: '-16px', rot: '-8deg'},
  {icon: '💞', left: '42%', size: 'clamp(18px,2.9vw,25px)', dur: '18.5s', del: '-16s', sway: '20px', rot: '7deg'},
  {icon: '🌸', left: '93%', size: 'clamp(20px,3vw,26px)', dur: '17.5s', del: '-12s', sway: '-14px', rot: '10deg'},
  {icon: '❤️', left: '2%', size: 'clamp(19px,3vw,25px)', dur: '20.5s', del: '-6s', sway: '14px', rot: '-9deg'},
];

export function WelcomeCelebration({
  config = DEFAULT_WELCOME_CELEBRATION_CONFIG,
  isMusicPlaying,
  musicLabel,
  onToggleMusic,
  onContinue,
  onBack,
}: WelcomeCelebrationProps) {
  // Show sweet love notification only after entering the Welcome Page
  const [showLoveNotif, setShowLoveNotif] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowLoveNotif(true);
    }, 180);
    return () => window.clearTimeout(timer);
  }, []);

  const handleCloseNotif = useCallback(() => {
    setShowLoveNotif(false);
  }, []);

  return (
    <div
      className="animate-welcome-screen-enter fixed inset-0 z-50 flex flex-col overflow-x-hidden overflow-y-auto bg-gradient-to-br from-[#ffd6ea] via-[#fff4fa] to-[#ede2ff] px-3 pt-3 pb-3 text-center sm:px-6 sm:pt-5 sm:pb-5"
      role="dialog"
      aria-modal="true"
      aria-label={config.heading}
    >
      {/* Ambient soft glowing pink & lavender light orbs */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="animate-love-orb absolute -top-20 -left-16 h-64 w-64 rounded-full bg-[#ffadd2]/45 blur-3xl sm:h-96 sm:w-96" />
        <div
          className="animate-love-orb absolute -right-16 -bottom-24 h-72 w-72 rounded-full bg-[#d8b4fe]/42 blur-3xl sm:h-[420px] sm:w-[420px]"
          style={{animationDelay: '-3.5s'}}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.82)_0%,rgba(255,222,238,0.22)_54%,transparent_80%)]" />
      </div>

      {/* Slow bottom-to-top floating romantic emojis */}
      <div
        className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
        aria-hidden="true"
      >
        {RISING_EMOJIS.map((item, idx) => (
          <span
            key={idx}
            className="animate-welcome-emoji-rise absolute -bottom-12 select-none drop-shadow-[0_4px_12px_rgba(214,68,125,0.22)]"
            style={
              {
                left: item.left,
                fontSize: item.size,
                '--rise-dur': item.dur,
                '--rise-del': item.del,
                '--rise-sway': item.sway,
                '--rise-rot': item.rot,
              } as CSSProperties
            }
          >
            {item.icon}
          </span>
        ))}
      </div>

      {/* Clean Top Action Bar (zero empty gap above card) */}
      <div className="relative z-40 mx-auto mb-2.5 flex w-full max-w-3xl shrink-0 items-center justify-between gap-2 sm:mb-3.5">
        <div className="relative">
          <button
            type="button"
            onClick={onBack}
            className="animate-welcome-rise inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white/88 px-3.5 py-2 text-xs font-semibold text-[#7d3655] shadow-[0_6px_20px_rgba(184,72,117,0.14)] backdrop-blur-md transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-white hover:text-[#b8295c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
          >
            <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Back</span>
          </button>

          {/* Sweet Love Notification sliding from the left right below the Back button (auto-hides after 5s) */}
          <SweetLoveNotification
            visible={showLoveNotif}
            onClose={handleCloseNotif}
            durationMs={5000}
          />
        </div>

        <button
          type="button"
          onClick={onToggleMusic}
          className="animate-welcome-rise inline-flex max-w-[175px] cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white/88 px-3.5 py-2 text-[11px] font-semibold text-[#7d3655] shadow-[0_6px_20px_rgba(184,72,117,0.14)] backdrop-blur-md transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-white hover:text-[#b8295c] sm:max-w-[210px] sm:gap-2 sm:px-4 sm:py-2.5 sm:text-xs"
        >
          {isMusicPlaying ? (
            <Pause className="h-3.5 w-3.5 shrink-0 text-[#c93b6b]" />
          ) : (
            <Play className="h-3.5 w-3.5 shrink-0 text-[#c93b6b]" />
          )}
          <Music2 className="h-3.5 w-3.5 shrink-0 text-[#c93b6b]" />
          <span className="truncate">
            {isMusicPlaying ? musicLabel : 'Play song'}
          </span>
        </button>
      </div>

      {/* Main animated glassmorphism welcome card filling the viewport evenly with no empty gap */}
      <div className="animate-welcome-rise welcome-fit-card relative z-[25] mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-evenly gap-4 rounded-[28px] border border-white/80 bg-white/58 px-5 py-7 shadow-[0_24px_64px_rgba(196,74,132,0.18),0_0_36px_rgba(216,180,254,0.25),inset_0_1px_1px_rgba(255,255,255,0.92)] backdrop-blur-xl sm:gap-6 sm:rounded-[36px] sm:px-10 sm:py-10">
        <div className="animate-welcome-rise fit-bears-scale flex justify-center">
          <BubuDuduDuo size="lg" />
        </div>

        <div className="flex flex-col items-center gap-3 sm:gap-4">
          <p
            className="animate-welcome-rise inline-flex items-center gap-1.5 text-[clamp(11px,1.7dvh,13px)] font-semibold tracking-[0.22em] text-[#b45b81] uppercase sm:gap-2 sm:tracking-[0.26em]"
            style={{animationDelay: '120ms'}}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#c93b6b]" />
            <span>{config.eyebrow}</span>
            <Sparkles className="h-3.5 w-3.5 text-[#9c4edd]" />
          </p>

          <h1
            className="animate-welcome-zoom bg-gradient-to-r from-[#9e1f53] via-[#d6336c] to-[#7c3aed] bg-clip-text font-display text-[clamp(30px,min(9.5vw,6.8dvh),62px)] leading-[1.08] font-bold italic tracking-tight text-transparent drop-shadow-[0_6px_18px_rgba(201,59,107,0.16)] [text-wrap:balance]"
            style={{animationDelay: '220ms'}}
          >
            {config.heading}
          </h1>

          <p
            className="animate-welcome-rise mx-auto max-w-xl text-[clamp(14px,min(4vw,2.5dvh),20px)] leading-relaxed font-medium text-[#6b394f]"
            style={{animationDelay: '420ms'}}
          >
            {config.subtitle}
          </p>
        </div>

        <div
          className="animate-welcome-rise flex w-full max-w-md flex-nowrap items-center justify-center gap-2 sm:gap-3"
          style={{animationDelay: '600ms'}}
        >
          <button
            type="button"
            onClick={onBack}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#f0c5d6] bg-white/92 px-3.5 py-2 text-xs font-semibold text-[#7d3655] shadow-[0_6px_18px_rgba(184,72,117,0.12)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-white hover:text-[#b8295c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c93b6b] sm:gap-1.5 sm:px-4 sm:py-2.5 sm:text-[13px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={onContinue}
            className="inline-flex min-w-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#e64980] via-[#d6336c] to-[#845ef7] px-5 py-2.5 text-[clamp(13px,3.6vw,16px)] font-semibold whitespace-nowrap text-white shadow-[0_14px_34px_rgba(201,59,107,0.34)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_42px_rgba(166,77,209,0.4)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c93b6b] sm:gap-2.5 sm:px-8 sm:py-3.5"
          >
            <span className="truncate">{config.buttonLabel}</span>
            <ArrowRight className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
