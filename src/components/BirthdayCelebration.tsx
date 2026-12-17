import {useMemo, useState} from 'react';
import {
  ArrowLeft,
  Cake,
  Flower2,
  Heart,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {BubuDuduDuo} from './BubuDudu';

interface BirthdayCelebrationProps {
  title: string;
  message: string;
  isMusicPlaying: boolean;
  onToggleMusic: () => void;
  onClose: () => void;
}

const CONFETTI_PIECES = [
  {left: '6%', delay: '0s', duration: '5.5s', color: '#ff4d8d', shape: '🎀'},
  {left: '14%', delay: '0.7s', duration: '6.2s', color: '#a855f7', shape: '✨'},
  {left: '23%', delay: '0.3s', duration: '5.1s', color: '#fb7185', shape: '🌸'},
  {left: '34%', delay: '1.1s', duration: '6.4s', color: '#f472b6', shape: '💗'},
  {left: '46%', delay: '0.2s', duration: '5.8s', color: '#c084fc', shape: '🎉'},
  {left: '57%', delay: '0.9s', duration: '5.4s', color: '#ec4899', shape: '🎈'},
  {left: '68%', delay: '0.5s', duration: '6.1s', color: '#f43f5e', shape: '🌸'},
  {left: '79%', delay: '1.3s', duration: '5.7s', color: '#a855f7', shape: '💖'},
  {left: '89%', delay: '0.4s', duration: '6.3s', color: '#fb7185', shape: '✨'},
  {left: '95%', delay: '1.0s', duration: '5.2s', color: '#e879f9', shape: '🎈'},
];

const BIRTHDAY_PROMISES = [
  {
    icon: '🎂',
    title: 'Every Birthday Together',
    text: 'No matter how many February 10ths come and go, I want to be the first person celebrating your smile every single year.',
  },
  {
    icon: '🌸',
    title: 'Your Happiness First',
    text: 'I promise to protect your peace, cheer for every dream you chase, and fill your life with gentle love.',
  },
  {
    icon: '💍',
    title: 'Forever My Anisha',
    text: 'You are my favorite blessing in this whole universe. Today and every tomorrow belong to us.',
  },
];

export function BirthdayCelebration({
  title,
  message,
  isMusicPlaying,
  onToggleMusic,
  onClose,
}: BirthdayCelebrationProps) {
  const [view, setView] = useState<'celebration' | 'surprise'>('celebration');
  const [candlesBlown, setCandlesBlown] = useState(false);

  const balloons = useMemo(
    () => [
      {left: '6%', top: '14%', emoji: '🎈', delay: '0s'},
      {left: '88%', top: '16%', emoji: '🎈', delay: '0.8s'},
      {left: '10%', top: '72%', emoji: '🌸', delay: '0.4s'},
      {left: '86%', top: '74%', emoji: '💐', delay: '1.1s'},
    ],
    [],
  );

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-gradient-to-br from-[#ffd9ea] via-[#fff2f8] to-[#ede2ff]"
      role="dialog"
      aria-modal="true"
      aria-label="Anisha Birthday Celebration"
    >
      {/* Floating Balloons & Flowers */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden select-none">
        {balloons.map((b, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            style={{left: b.left, top: b.top, animationDelay: b.delay}}
            className="animate-celebration-float absolute text-4xl opacity-80 sm:text-6xl"
          >
            {b.emoji}
          </span>
        ))}

        {CONFETTI_PIECES.map((piece, idx) => (
          <span
            key={`conf-${idx}`}
            aria-hidden="true"
            style={{
              left: piece.left,
              animationDelay: piece.delay,
              animationDuration: piece.duration,
            }}
            className="animate-star-fall absolute -top-8 text-xl sm:text-2xl"
          >
            {piece.shape}
          </span>
        ))}
      </div>

      {/* Top Sticky Controls */}
      <div className="relative z-20 mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 pt-5 sm:px-8">
        <button
          type="button"
          onClick={
            view === 'surprise' ? () => setView('celebration') : onClose
          }
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-white/80 bg-white/85 px-4 text-xs font-semibold text-[#6a2c48] shadow-sm backdrop-blur-md"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{view === 'surprise' ? 'Back to Celebration' : 'Back to Gift'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMusic}
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-white/80 bg-white/85 px-4 text-xs font-semibold text-[#b8295c] shadow-sm backdrop-blur-md"
        >
          {isMusicPlaying ? (
            <>
              <Volume2 className="h-4 w-4" />
              <span>Birthday Music On</span>
            </>
          ) : (
            <>
              <VolumeX className="h-4 w-4" />
              <span>Play Birthday Music</span>
            </>
          )}
        </button>
      </div>

      {view === 'celebration' ? (
        /* Full-Screen Birthday Celebration View */
        <div className="relative z-10 mx-auto flex min-h-[calc(100vh-80px)] max-w-3xl flex-col items-center justify-center px-4 py-10 text-center">
          <div className="animate-pop-in w-full rounded-[36px] border border-white/90 bg-white/85 p-7 shadow-[0_28px_80px_rgba(184,72,117,0.22)] backdrop-blur-xl sm:p-11">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#e74b83] to-[#9b51e0] text-3xl text-white shadow-lg">
              <Cake className="animate-beat h-8 w-8" />
            </div>

            <p className="mt-4 text-xs font-bold tracking-[0.25em] text-[#9b4579] uppercase">
              February 10 · Special Birthday Celebration
            </p>

            <h1 className="animate-welcome-zoom mt-3 bg-gradient-to-r from-[#c92a6d] via-[#e0487e] to-[#8b3dff] bg-clip-text font-display text-4xl leading-tight font-extrabold text-transparent [text-wrap:balance] sm:text-6xl">
              {title || 'HAPPY BIRTHDAY ANISHA 🎂❤️'}
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed whitespace-pre-line text-[#5e2942] sm:text-lg">
              {message}
            </p>

            <div className="mt-6 flex justify-center">
              <BubuDuduDuo size="md" mood="happy" />
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setView('surprise')}
                className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#e0487e] via-[#d93870] to-[#9b51e0] px-7 text-sm font-bold text-white shadow-[0_12px_30px_rgba(201,59,107,0.34)] transition-transform hover:-translate-y-0.5 sm:text-base"
              >
                <Sparkles className="h-4.5 w-4.5" />
                <span>Open Your Birthday Surprise</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Birthday Surprise Page View */
        <div className="relative z-10 mx-auto max-w-4xl px-4 py-8 sm:px-8">
          <div className="animate-pop-in rounded-[36px] border border-white/90 bg-white/90 p-6 shadow-[0_24px_70px_rgba(155,81,224,0.18)] backdrop-blur-xl sm:p-10">
            <div className="text-center">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.24em] text-[#8b3dff] uppercase">
                <Flower2 className="h-4 w-4 text-[#e0487e]" />
                <span>Anisha&apos;s Birthday Surprise</span>
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-[#8f2454] sm:text-5xl">
                Make a Birthday Wish, My Queen 🎀
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#6b3957] sm:text-base">
                Close your eyes, make a wish with all your heart, and tap the birthday cake below.
              </p>
            </div>

            {/* Interactive Birthday Cake Candle Wish */}
            <div className="mx-auto mt-7 max-w-md rounded-[28px] border border-[#f2c8df] bg-gradient-to-br from-[#fff2f8] to-[#f6edff] p-6 text-center shadow-inner">
              <div className="text-6xl select-none" aria-hidden="true">
                {candlesBlown ? '🍰✨' : '🎂🕯️'}
              </div>
              <p className="mt-3 font-display text-xl font-bold text-[#6a2c48]">
                {candlesBlown
                  ? 'Wish Sent to the Stars! 🌟💗'
                  : 'Candles Are Glowing For You'}
              </p>
              <p className="mt-1.5 text-xs text-[#7d4967]">
                {candlesBlown
                  ? 'May every single wish of yours come true — I will always be right beside you.'
                  : 'Tap below to blow out the candles and seal our birthday wish.'}
              </p>
              <button
                type="button"
                onClick={() => setCandlesBlown((prev) => !prev)}
                className="mt-4 inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#e0487e] to-[#9b51e0] px-5 text-xs font-semibold text-white shadow-md"
              >
                <Heart className="h-3.5 w-3.5 fill-white" />
                <span>
                  {candlesBlown
                    ? 'Relight Candles 🕯️'
                    : 'Blow Out Candles & Make a Wish'}
                </span>
              </button>
            </div>

            {/* 3 Birthday Promise Cards */}
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {BIRTHDAY_PROMISES.map((card) => (
                <div
                  key={card.title}
                  className="glass-touch-card rounded-2xl border border-[#f2cde0] bg-white p-5 shadow-sm"
                >
                  <div className="text-2xl">{card.icon}</div>
                  <h3 className="mt-2 font-display text-lg font-bold text-[#7c2652]">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6b3957] sm:text-sm">
                    {card.text}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-7 text-sm font-semibold text-white shadow-md"
              >
                <span>Back to Main Surprise Gift</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
