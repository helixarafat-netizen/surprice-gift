import type {CSSProperties} from 'react';
import {ArrowLeft, ArrowRight, Music2, Pause, Play, Sparkles} from 'lucide-react';
import {BubuDuduDuo} from './BubuDudu';

interface WelcomeCelebrationProps {
  isMusicPlaying: boolean;
  musicLabel: string;
  onToggleMusic: () => void;
  onContinue: () => void;
  onBack: () => void;
}

const CELEBRATION_EMOJIS = [
  {icon: '💗', left: '10%', top: '16%', size: '34px', dur: '4.2s', del: '0s'},
  {icon: '🌸', left: '84%', top: '14%', size: '32px', dur: '4.8s', del: '0.4s'},
  {icon: '🎀', left: '16%', top: '76%', size: '32px', dur: '5.1s', del: '0.8s'},
  {icon: '🦋', left: '82%', top: '74%', size: '34px', dur: '4.6s', del: '0.2s'},
  {icon: '✨', left: '49%', top: '10%', size: '28px', dur: '3.9s', del: '0.6s'},
  {icon: '🌷', left: '28%', top: '24%', size: '26px', dur: '5.4s', del: '1.1s'},
  {icon: '💕', left: '72%', top: '28%', size: '28px', dur: '4.3s', del: '0.9s'},
  {icon: '💗', left: '52%', top: '84%', size: '30px', dur: '4.9s', del: '0.5s'},
];

export function WelcomeCelebration({
  isMusicPlaying,
  musicLabel,
  onToggleMusic,
  onContinue,
  onBack,
}: WelcomeCelebrationProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#ffd9e7] via-[#fff2f7] to-[#fde0d9] px-6 py-10 text-center"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome Anisha Pakhi"
    >
      {/* Top-Left Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="animate-welcome-rise absolute top-5 left-5 z-20 inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white/90 px-4 py-2.5 text-sm font-semibold text-[#7d3655] shadow-[0_6px_20px_rgba(184,72,117,0.14)] backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-white hover:text-[#b8295c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back</span>
      </button>

      {/* Top-Right Song Control */}
      <button
        type="button"
        onClick={onToggleMusic}
        className="animate-welcome-rise absolute top-5 right-5 z-20 inline-flex max-w-[190px] cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white/90 px-3.5 py-2.5 text-xs font-semibold text-[#7d3655] shadow-[0_6px_20px_rgba(184,72,117,0.14)] backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-white hover:text-[#b8295c]"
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

      {/* Soft radial glow */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.85)_0%,rgba(255,222,235,0.25)_55%,transparent_80%)]"
        aria-hidden="true"
      />

      {/* Floating decorative hearts & petals */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {CELEBRATION_EMOJIS.map((item, idx) => (
          <span
            key={idx}
            className="animate-celebration-float absolute select-none drop-shadow-[0_6px_12px_rgba(201,59,107,0.2)]"
            style={
              {
                left: item.left,
                top: item.top,
                fontSize: item.size,
                '--dur': item.dur,
                '--del': item.del,
              } as CSSProperties
            }
          >
            {item.icon}
          </span>
        ))}
      </div>

      {/* Main animated welcome content */}
      <div className="relative z-10 mx-auto max-w-3xl">
        <div className="animate-welcome-rise mb-3 flex justify-center">
          <BubuDuduDuo size="lg" />
        </div>

        <p
          className="animate-welcome-rise inline-flex items-center gap-2 text-xs font-semibold tracking-[0.28em] text-[#b45b81] uppercase"
          style={{animationDelay: '120ms'}}
        >
          <Sparkles className="h-3.5 w-3.5 text-[#c93b6b]" />
          <span>Secret Unlocked · I Love You Lokki</span>
          <Sparkles className="h-3.5 w-3.5 text-[#c93b6b]" />
        </p>

        <h1
          className="animate-welcome-zoom mt-4 font-display text-5xl leading-[1.06] font-bold italic tracking-tight text-[#a83160] [text-wrap:balance] sm:text-7xl"
          style={{animationDelay: '220ms'}}
        >
          WELLCOME ANISHA PAKHI 💗
        </h1>

        <p
          className="animate-welcome-rise mx-auto mt-5 max-w-xl text-base leading-relaxed text-[#6b394f] sm:text-lg"
          style={{animationDelay: '420ms'}}
        >
          Every picture holds a memory, every little moment means the world. Welcome to our tiny corner of happiness.
        </p>

        <div
          className="animate-welcome-rise mt-9 flex flex-wrap items-center justify-center gap-3"
          style={{animationDelay: '600ms'}}
        >
          <button
            type="button"
            onClick={onBack}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f0c5d6] bg-white/90 px-6 py-4 text-sm font-semibold text-[#7d3655] shadow-[0_8px_22px_rgba(184,72,117,0.12)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-white hover:text-[#b8295c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c93b6b]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={onContinue}
            className="inline-flex cursor-pointer items-center gap-2.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-8 py-4 text-base font-semibold text-white shadow-[0_14px_34px_rgba(201,59,107,0.34)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_42px_rgba(201,59,107,0.44)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c93b6b]"
          >
            <span>Enter Our World 💗</span>
            <ArrowRight className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
