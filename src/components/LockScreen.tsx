import {useCallback, useEffect, useRef, useState} from 'react';
import {Delete, RotateCcw} from 'lucide-react';
import {getAppPin} from '../utils/adminAuth';
import {BearMood, BubuDuduDuo} from './BubuDudu';

interface LockScreenProps {
  onUnlock: () => void;
}

export function LockScreen({onUnlock}: LockScreenProps) {
  const [enteredPin, setEnteredPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [mood, setMood] = useState<BearMood>('neutral');
  const moodTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    };
  }, []);

  const attemptUnlock = useCallback(
    (pinToTry: string) => {
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
      if (pinToTry === getAppPin()) {
        setError('');
        setMood('happy');
        moodTimerRef.current = window.setTimeout(() => {
          onUnlock();
        }, 420);
      } else {
        setError('Oops! Wrong PIN — Bubu & Dudu are pouting! 💢');
        setMood('angry');
        setShake(true);
        window.setTimeout(() => setShake(false), 400);
        setEnteredPin('');
        moodTimerRef.current = window.setTimeout(() => {
          setMood('neutral');
        }, 1800);
      }
    },
    [onUnlock],
  );

  const handleDigit = useCallback(
    (digit: string) => {
      setError('');
      setMood('neutral');
      setEnteredPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          window.setTimeout(() => attemptUnlock(next), 180);
        }
        return next;
      });
    },
    [attemptUnlock],
  );

  const handleClear = useCallback(() => {
    setEnteredPin('');
    setError('');
    setMood('neutral');
  }, []);

  const handleBackspace = useCallback(() => {
    setEnteredPin((prev) => prev.slice(0, -1));
    setError('');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape' || e.key === 'Delete') {
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleBackspace, handleClear]);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="relative z-30 grid min-h-screen place-items-center px-5 py-8">
      <div className="animate-pop-in w-full max-w-[430px] rounded-[32px] border border-[#f5d5e1] bg-white/85 px-7 py-8 text-center shadow-[0_24px_65px_rgba(196,84,130,0.16)] backdrop-blur-xl transition-all duration-300 hover:border-[#ebafc6] hover:shadow-[0_28px_75px_rgba(196,84,130,0.22)]">
        <div className="mb-2 flex justify-center">
          <BubuDuduDuo size="sm" mood={mood} />
        </div>

        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
          A little surprise for you
        </p>

        <h1 className="mt-2 font-display text-4xl font-bold italic tracking-tight text-[#6a2c48] [text-wrap:balance]">
          Hey, Sweetheart!
        </h1>

        <p className="mt-1.5 text-sm text-[#8c5a71]">
          A tiny secret world is waiting inside...
        </p>

        {/* PIN Indicator Dots */}
        <div
          className={`my-6 flex items-center justify-center gap-4 ${
            shake ? 'translate-x-1 transition-transform' : ''
          }`}
          aria-label={`Entered ${enteredPin.length} of 4 digits`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < enteredPin.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full transition-all duration-200 ${
                  filled
                    ? 'scale-125 bg-[#c93b6b] ring-4 ring-[#fbdce7]'
                    : 'bg-[#f4d3df]'
                }`}
              />
            );
          })}
        </div>

        {/* Keypad */}
        <div className="mx-auto grid max-w-[276px] grid-cols-3 gap-2.5">
          {keys.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="group relative h-14 cursor-pointer rounded-2xl border border-[#f5d5e1] bg-[#fff5f9] text-lg font-bold text-[#7d3655] shadow-[0_4px_0_#f1c7d7] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#e69eb9] hover:bg-[#ffe9f1] hover:text-[#b8295c] active:translate-y-0.5 active:shadow-[0_1px_0_#f1c7d7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear PIN"
            className="flex h-14 cursor-pointer items-center justify-center gap-1 rounded-2xl border border-[#f5d5e1] bg-white text-xs font-semibold text-[#8e536d] shadow-[0_4px_0_#f1c7d7] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#fff5f9] hover:text-[#b8295c] active:translate-y-0.5 active:shadow-[0_1px_0_#f1c7d7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-14 cursor-pointer rounded-2xl border border-[#f5d5e1] bg-[#fff5f9] text-lg font-bold text-[#7d3655] shadow-[0_4px_0_#f1c7d7] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#e69eb9] hover:bg-[#ffe9f1] hover:text-[#b8295c] active:translate-y-0.5 active:shadow-[0_1px_0_#f1c7d7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="flex h-14 cursor-pointer items-center justify-center rounded-2xl border border-[#f5d5e1] bg-white text-sm font-semibold text-[#8e536d] shadow-[0_4px_0_#f1c7d7] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#fff5f9] hover:text-[#b8295c] active:translate-y-0.5 active:shadow-[0_1px_0_#f1c7d7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
          >
            <Delete className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 min-h-5 text-xs font-medium text-[#c93b6b]" role="alert">
          {error}
        </div>

        <p className="mt-2 text-xs text-[#9c6b80]">Made with love ♡</p>
      </div>
    </div>
  );
}
