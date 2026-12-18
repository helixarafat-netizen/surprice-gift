import {useEffect, useRef, useState} from 'react';
import {Heart, X} from 'lucide-react';

interface SweetLoveNotificationProps {
  visible: boolean;
  onClose: () => void;
  durationMs?: number;
}

export function SweetLoveNotification({
  visible,
  onClose,
  durationMs = 5000,
}: SweetLoveNotificationProps) {
  const [closing, setClosing] = useState(false);
  const dismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!visible) {
      setClosing(false);
      return;
    }

    const fadeTimer = window.setTimeout(() => {
      setClosing(true);
    }, Math.max(400, durationMs - 380));

    const closeTimer = window.setTimeout(() => {
      onClose();
    }, durationMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(closeTimer);
    };
  }, [visible, durationMs, onClose]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  if (!visible) return null;

  const handleDismiss = () => {
    setClosing(true);
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 320);
  };

  return (
    <div
      className="pointer-events-none absolute top-full left-0 z-[70] mt-2 w-[min(220px,calc(100vw-24px))] sm:w-[242px]"
      role="status"
      aria-live="polite"
      aria-label="Sweet love notification"
    >
      <div
        className={`pointer-events-auto relative w-full overflow-hidden rounded-[14px] border border-[#f5a8cb]/85 bg-gradient-to-br from-white/92 via-[#fff2f8]/90 to-[#f4ebff]/90 px-2.5 py-2 text-left shadow-[0_10px_24px_rgba(208,68,128,0.2),0_0_14px_rgba(244,143,190,0.24),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-xl sm:px-3 sm:py-2 ${
          closing ? 'animate-love-notif-out' : 'animate-love-notif-in'
        }`}
      >
        {/* Tiny close button */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close love notification"
          className="no-glass absolute top-1.5 right-1.5 grid h-5 w-5 cursor-pointer place-items-center rounded-full border border-[#f2c6da]/80 bg-white/85 text-[#9c4c6f] transition-colors hover:border-[#df6798] hover:bg-white hover:text-[#b8295c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
        >
          <X className="h-2.5 w-2.5" />
        </button>

        {/* Compact header & single-line message */}
        <div className="flex items-start gap-2 pr-5">
          <span className="animate-notif-heart mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border border-[#f4bdd6] bg-gradient-to-br from-[#ffe2f0] to-[#efe3ff] text-[#d6336c] shadow-[0_2px_6px_rgba(214,51,108,0.16)]">
            <Heart className="h-2.5 w-2.5 fill-[#e64980] text-[#d6336c]" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-[11px] leading-tight font-bold tracking-wide text-[#9e1f53] sm:text-[12px]">
              HEY ANISHA MADAM !
            </p>
            <p className="mt-0.5 text-[10.5px] leading-snug font-medium text-[#5e2942] sm:text-[11px]">
              We are waiting for you miss.
            </p>
          </div>
        </div>

        {/* Soft auto-dismiss progress hairline */}
        <div
          aria-hidden="true"
          className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-[#f5d5e5]/70"
        >
          <div
            className="h-full origin-left rounded-full bg-gradient-to-r from-[#f06595] via-[#d6336c] to-[#9775fa]"
            style={{
              animation: `loveNotifProgress ${durationMs}ms linear forwards`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
