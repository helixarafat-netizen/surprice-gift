import {useCallback, useEffect, useRef, useState} from 'react';
import {Delete, RotateCcw} from 'lucide-react';
import {verifyPinOnServer} from '../utils/appSync';
import {BearMood, BubuDuduDuo} from './BubuDudu';
import {PWAInstallButton} from './PWAInstallButton';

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
    async (pinToTry: string) => {
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
      const serverCheck = await verifyPinOnServer(pinToTry);
      if (serverCheck.ok) {
        setError('');
        setMood('happy');
        moodTimerRef.current = window.setTimeout(() => {
          onUnlock();
        }, 180);
      } else {
        setError(
          serverCheck.error ||
            'Oops! Wrong PIN — Bubu & Dudu are pouting! 💢',
        );
        setMood('angry');
        setShake(true);
        window.setTimeout(() => setShake(false), 360);
        setEnteredPin('');
        moodTimerRef.current = window.setTimeout(() => {
          setMood('neutral');
        }, 1600);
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
          window.setTimeout(() => attemptUnlock(next), 60);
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
    <div className="relative z-30 flex w-full flex-1 items-center justify-center px-3 py-4 pb-8 sm:px-6 sm:py-6 sm:pb-10">
      <div className="animate-pop-in flex w-full max-w-[440px] flex-col items-center gap-4 rounded-[28px] border border-[#f5d5e1] bg-white/95 px-5 py-6 text-center shadow-[0_24px_65px_rgba(196,84,130,0.16)] transition-colors duration-200 hover:border-[#ebafc6] sm:gap-5 sm:rounded-[34px] sm:px-8 sm:py-8">
        {/* Top Greeting & Animated Bears */}
        <div className="flex w-full flex-col items-center">
          <div className="fit-bears-scale mb-2 flex justify-center">
            <BubuDuduDuo size="md" mood={mood} />
          </div>

          <p className="text-[clamp(10px,1.5dvh,12px)] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            A little surprise for you
          </p>

          <h1 className="mt-1 font-display text-[clamp(28px,5.2dvh,42px)] leading-tight font-bold italic tracking-tight text-[#6a2c48] [text-wrap:balance]">
            Hey, Sweetheart!
          </h1>

          <p className="mt-1 text-[clamp(12px,1.9dvh,15px)] text-[#8c5a71]">
            A tiny secret world is waiting inside...
          </p>
        </div>

        {/* PIN Indicator Dots */}
        <div
          className={`my-2 flex items-center justify-center gap-4 sm:gap-5 ${
            shake ? 'translate-x-1 transition-transform' : ''
          }`}
          aria-label={`Entered ${enteredPin.length} of 4 digits`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < enteredPin.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full transition-all duration-200 sm:h-4 sm:w-4 ${
                  filled
                    ? 'scale-125 bg-[#c93b6b] ring-4 ring-[#fbdce7]'
                    : 'bg-[#f4d3df]'
                }`}
              />
            );
          })}
        </div>

        {/* Full-Width Responsive Keypad */}
        <div className="mx-auto grid w-full max-w-[310px] grid-cols-3 gap-2.5 sm:max-w-[330px] sm:gap-3">
          {keys.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="group relative h-[clamp(48px,8.2dvh,66px)] cursor-pointer rounded-2xl border border-[#f5d5e1] bg-[#fff5f9] text-[clamp(18px,3dvh,23px)] font-bold text-[#7d3655] shadow-[0_4px_0_#f1c7d7] transition-transform duration-100 active:translate-y-0.5 active:shadow-[0_1px_0_#f1c7d7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear PIN"
            className="flex h-[clamp(48px,8.2dvh,66px)] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#f5d5e1] bg-white text-[clamp(11px,1.8dvh,13px)] font-semibold text-[#8e536d] shadow-[0_4px_0_#f1c7d7] transition-transform duration-100 active:translate-y-0.5 active:shadow-[0_1px_0_#f1c7d7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
          >
            <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-[clamp(48px,8.2dvh,66px)] cursor-pointer rounded-2xl border border-[#f5d5e1] bg-[#fff5f9] text-[clamp(18px,3dvh,23px)] font-bold text-[#7d3655] shadow-[0_4px_0_#f1c7d7] transition-transform duration-100 active:translate-y-0.5 active:shadow-[0_1px_0_#f1c7d7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="flex h-[clamp(48px,8.2dvh,66px)] cursor-pointer items-center justify-center rounded-2xl border border-[#f5d5e1] bg-white text-sm font-semibold text-[#8e536d] shadow-[0_4px_0_#f1c7d7] transition-transform duration-100 active:translate-y-0.5 active:shadow-[0_1px_0_#f1c7d7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
          >
            <Delete className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
          </button>
        </div>

        {/* Bottom Status & Signoff */}
        <div className="w-full">
          <div className="min-h-5 text-[clamp(11px,1.7dvh,13px)] font-medium text-[#c93b6b]" role="alert">
            {error}
          </div>
          <p className="mt-1 text-[clamp(11px,1.6dvh,13px)] text-[#9c6b80]">
            Made with love ♡
          </p>
          <div className="mt-2.5 flex justify-center empty:hidden">
            <PWAInstallButton compact />
          </div>
        </div>
      </div>
    </div>
  );
}
