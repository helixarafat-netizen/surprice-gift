import {useEffect, useMemo, useRef, useState} from 'react';
import {HomeScreenConfig} from '../utils/adminAuth';
import {getRelationshipStats, pad2} from '../utils/loveCalendar';
import {BubuDuduDuo} from './BubuDudu';
import {DraggableEmoji} from './DraggableEmoji';

export type GiftPageId =
  | 'welcome'
  | 'calendar'
  | 'memories'
  | 'melody'
  | 'letter'
  | 'diary'
  | 'gift'
  | 'game';

interface HubPageProps {
  homeConfig: HomeScreenConfig;
  onBearHappy?: () => void;
}

const HAPPY_REACTIONS = [
  'Yayy! You touched us — Bubu & Dudu are super happy! 💗✨',
  'Hehe! Sending warm plush hugs to our Anisha! 🤗💞',
  'Look how joyful Bubu & Dudu are because of your touch! 🥰🌸',
  'Every tap fills our tiny world with endless love! 💖🎀',
];

const HAPPY_PETALS = ['💗', '✨', '💞', '🌸', '🥰', '💖'];

export function HubPage({homeConfig, onBearHappy}: HubPageProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [bearHappy, setBearHappy] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const happyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (happyTimerRef.current) {
        window.clearTimeout(happyTimerRef.current);
      }
    };
  }, []);

  const stats = useMemo(() => getRelationshipStats(nowMs), [nowMs]);
  const upcoming = stats.today23rd ?? stats.next23rd;

  const handleTouchBubuDudu = () => {
    setBearHappy(true);
    setTapCount((c) => c + 1);
    onBearHappy?.();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(30);
      } catch {
        // Vibration optional
      }
    }
    if (happyTimerRef.current) {
      window.clearTimeout(happyTimerRef.current);
    }
    happyTimerRef.current = window.setTimeout(() => {
      setBearHappy(false);
    }, 4200);
  };

  const currentReaction =
    HAPPY_REACTIONS[(Math.max(1, tapCount) - 1) % HAPPY_REACTIONS.length];

  return (
    <div className="animate-page-enter flex w-full flex-1 flex-col justify-center">
      {/* Editorial Hero Keepsake Banner with Stylish Romantic Typography */}
      <section className="relative mt-1 rounded-[28px] border border-[#f2c4da] bg-gradient-to-br from-[#ffe0ee] via-[#fff5f9] to-[#f3e7ff] px-5 py-7 text-center shadow-[0_22px_56px_rgba(196,84,130,0.16)] backdrop-blur-sm transition-all duration-300 hover:border-[#eab1c7] hover:shadow-[0_28px_68px_rgba(196,84,130,0.22)] sm:rounded-[34px] sm:px-10 sm:py-10 lg:py-12">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[28px] sm:rounded-[34px]"
          aria-hidden="true"
        >
          <div className="animate-love-orb absolute -top-16 -left-12 h-56 w-56 rounded-full bg-[#ffadd2]/35 blur-3xl sm:h-72 sm:w-72" />
          <div
            className="animate-love-orb absolute -right-12 -bottom-20 h-60 w-60 rounded-full bg-[#d8b4fe]/32 blur-3xl sm:h-80 sm:w-80"
            style={{animationDelay: '-3.5s'}}
          />
        </div>
        <DraggableEmoji
          ariaLabel="Drag heart and release to float up"
          className="pointer-events-none absolute top-3 left-4 z-20 sm:left-5"
          buttonClassName="p-1 font-display text-5xl text-white/75 sm:text-7xl lg:text-8xl"
        >
          ♡
        </DraggableEmoji>
        <DraggableEmoji
          ariaLabel="Drag heart and release to float up"
          className="pointer-events-none absolute right-4 bottom-1 z-20 sm:right-6"
          buttonClassName="p-1 font-display text-5xl text-white/75 sm:text-7xl lg:text-8xl"
        >
          ♡
        </DraggableEmoji>
        <DraggableEmoji
          ariaLabel="Drag sparkle emoji and release to float up"
          className="pointer-events-none absolute top-5 right-5 z-20 sm:top-6 sm:right-7"
          buttonClassName="grid h-10 w-10 place-items-center text-2xl opacity-85 sm:text-3xl"
          idleClassName="animate-celebration-float"
        >
          ✨
        </DraggableEmoji>
        <DraggableEmoji
          ariaLabel="Drag flower emoji and release to float up"
          className="pointer-events-none absolute bottom-5 left-5 z-20 sm:bottom-6 sm:left-8"
          buttonClassName="grid h-10 w-10 place-items-center text-2xl opacity-85"
          idleClassName="animate-celebration-float"
        >
          🌸
        </DraggableEmoji>

        {/* Stylish Cursive Eyebrow with Ornamental Dividers */}
        <div className="relative flex items-center justify-center gap-3">
          <span
            className="h-px w-8 bg-gradient-to-r from-transparent to-[#d4729a] sm:w-14"
            aria-hidden="true"
          />
          <p
            style={{fontFamily: '"Dancing Script", cursive'}}
            className="text-xl font-bold tracking-wide text-[#b03e6e] drop-shadow-[0_2px_6px_rgba(255,255,255,0.9)] sm:text-2xl"
          >
            ✦ {homeConfig.eyebrow} ✦
          </p>
          <span
            className="h-px w-8 bg-gradient-to-l from-transparent to-[#d4729a] sm:w-14"
            aria-hidden="true"
          />
        </div>

        {/* Rich Gradient Italic Display Heading */}
        <h1 className="relative mx-auto mt-3 max-w-3xl bg-gradient-to-r from-[#9e1f53] via-[#d6336c] to-[#8338ec] bg-clip-text font-display text-4xl leading-[1.12] font-extrabold italic tracking-tight text-transparent drop-shadow-[0_6px_18px_rgba(201,59,107,0.16)] [text-wrap:balance] sm:text-6xl">
          {homeConfig.heading}
        </h1>

        {/* Decorative Heart Divider */}
        <div className="relative mx-auto mt-4 flex items-center justify-center gap-2 text-xs text-[#c95986]">
          <span className="h-px w-10 bg-[#ebb6cc]" aria-hidden="true" />
          <DraggableEmoji
            ariaLabel="Drag pink heart emoji and release to float up"
            className="pointer-events-none relative z-20"
            buttonClassName="p-1 text-base"
            idleClassName="animate-beat"
          >
            💗
          </DraggableEmoji>
          <span className="h-px w-10 bg-[#ebb6cc]" aria-hidden="true" />
        </div>

        {/* Frosted Romantic Keepsake Subtitle Card */}
        <div className="relative mx-auto mt-5 max-w-xl rounded-[24px] border border-white/85 bg-white/82 px-5 py-4 shadow-[0_10px_28px_rgba(184,72,117,0.09)] sm:px-7 sm:py-5">
          <p className="font-display text-base leading-relaxed font-medium italic whitespace-pre-line text-[#5e2942] sm:text-[19px]">
            “{homeConfig.subtitle}”
          </p>
        </div>

        {/* Live Relationship Counter Strip (Since Feb 23, 2026) */}
        <div className="relative mx-auto mt-6 grid max-w-2xl grid-cols-1 gap-3 text-left sm:grid-cols-2">
          <div className="rounded-2xl border border-white/85 bg-white/88 px-4 py-3.5 shadow-sm">
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#b45b81] uppercase">
              Together Since Feb 23, 2026 💗
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-[#a82458] tabular-nums">
              {stats.totalDays} Days Together
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#6e3a59] tabular-nums">
              {stats.years > 0 ? `${stats.years}y ` : ''}
              {stats.months} {stats.months === 1 ? 'Month' : 'Months'},{' '}
              {stats.days} {stats.days === 1 ? 'Day' : 'Days'} ·{' '}
              {pad2(stats.hours)}:{pad2(stats.minutes)}:{pad2(stats.seconds)}
            </p>
          </div>

          <div className="rounded-2xl border border-white/85 bg-white/88 px-4 py-3.5 shadow-sm">
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#7e3af2] uppercase">
              {stats.is23rdToday
                ? `Today · ${upcoming.formattedDate} 🎉`
                : `Next 23rd · ${upcoming.formattedDate}`}
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-[#6d28d9] tabular-nums">
              {upcoming.totalDays} Days Milestone
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#634182] tabular-nums">
              {upcoming.years > 0 ? `${upcoming.years} Year ` : ''}
              {upcoming.remainingMonths > 0 || upcoming.years === 0
                ? `${upcoming.remainingMonths} ${upcoming.remainingMonths === 1 ? 'Month' : 'Months'}`
                : ''}{' '}
              ({upcoming.totalMonths} Total Months)
            </p>
          </div>
        </div>

        {/* Interactive Realistic Bubu & Dudu (Tap / Touch to make them Happy!) */}
        <div className="relative mt-8 flex flex-col items-center justify-center">
          <div className="relative inline-flex items-center justify-center">
            {bearHappy ? (
              <div
                key={tapCount}
                className="pointer-events-none absolute -inset-6 flex items-center justify-around"
                aria-hidden="true"
              >
                {HAPPY_PETALS.map((petal, idx) => (
                  <span
                    key={idx}
                    className="animate-petal text-xl sm:text-2xl"
                    style={{animationDelay: `${idx * 60}ms`}}
                  >
                    {petal}
                  </span>
                ))}
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleTouchBubuDudu}
              aria-label="Touch Bubu and Dudu to make them happy"
              className={`group relative z-40 min-h-[48px] min-w-[48px] cursor-pointer rounded-[34px] p-1.5 transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c93b6b] ${
                bearHappy
                  ? 'ring-4 ring-[#f59ec0]/60 shadow-[0_0_32px_rgba(224,72,126,0.34)]'
                  : 'hover:scale-[1.03]'
              }`}
            >
              <BubuDuduDuo size="md" mood={bearHappy ? 'happy' : 'neutral'} />
            </button>
          </div>

          <p
            aria-live="polite"
            className={`mt-3 max-w-sm text-xs font-semibold transition-all duration-200 sm:text-sm ${
              bearHappy
                ? 'rounded-2xl border border-[#f2c4da] bg-white/85 px-4 py-2 text-[#b8295c] shadow-sm'
                : 'text-[#8c5270]'
            }`}
          >
            {bearHappy
              ? currentReaction
              : 'Touch Bubu & Dudu to make them happy 💗'}
          </p>
        </div>
      </section>
    </div>
  );
}
