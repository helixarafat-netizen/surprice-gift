import {Cake, Heart, Sparkles, X} from 'lucide-react';
import {SpecialDayType} from '../utils/loveCalendar';
import {BubuDuduDuo} from './BubuDudu';

interface SpecialDayPopupProps {
  open: boolean;
  type: SpecialDayType | null;
  title: string;
  message: string;
  dateLabel: string;
  onClose: () => void;
  onSeeSurprise: (type: SpecialDayType) => void;
}

export function SpecialDayPopup({
  open,
  type,
  title,
  message,
  dateLabel,
  onClose,
  onSeeSurprise,
}: SpecialDayPopupProps) {
  if (!open || !type) return null;

  const isBirthday = type === 'birthday';

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-pop-in relative w-full max-w-lg overflow-hidden rounded-[34px] border p-6 text-center shadow-[0_28px_80px_rgba(61,24,40,0.4)] sm:p-8 ${
          isBirthday
            ? 'border-[#dfc5fa] bg-gradient-to-br from-[#ffe4f2] via-[#fff7fb] to-[#efe3ff]'
            : 'border-[#f4c7dc] bg-gradient-to-br from-[#ffe5f0] via-[#fff9fb] to-[#fdebf7]'
        }`}
      >
        {/* Decorative floating romantic emojis */}
        <span
          aria-hidden="true"
          className="animate-celebration-float pointer-events-none absolute top-4 left-5 text-2xl opacity-75 select-none"
        >
          {isBirthday ? '🎈' : '🌸'}
        </span>
        <span
          aria-hidden="true"
          className="animate-celebration-float pointer-events-none absolute bottom-5 left-7 text-xl opacity-75 select-none"
        >
          ✨
        </span>
        <span
          aria-hidden="true"
          className="animate-beat pointer-events-none absolute right-6 bottom-5 text-2xl opacity-80 select-none"
        >
          💗
        </span>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="absolute top-4 right-4 grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white/80 text-[#7d3655] shadow-sm hover:text-[#b8295c]"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {/* Glowing Center Icon */}
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-lg ${
            isBirthday
              ? 'bg-gradient-to-br from-[#9b51e0] to-[#e0487e]'
              : 'bg-gradient-to-br from-[#ee4f87] to-[#c93b6b]'
          }`}
        >
          {isBirthday ? (
            <Cake className="animate-beat h-8 w-8" />
          ) : (
            <Heart className="animate-beat h-8 w-8 fill-white" />
          )}
        </div>

        <p className="mt-4 text-[11px] font-bold tracking-[0.22em] text-[#9b4579] uppercase">
          {dateLabel}
        </p>

        <h2 className="mt-2 font-display text-2xl leading-tight font-bold text-[#881f4d] [text-wrap:balance] sm:text-3xl">
          {title}
        </h2>

        <p className="mx-auto mt-3.5 max-w-md text-sm leading-relaxed whitespace-pre-line text-[#5e2942] sm:text-base">
          {message}
        </p>

        <div className="mt-5 flex justify-center">
          <BubuDuduDuo size="sm" mood="happy" />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 cursor-pointer rounded-full border border-[#ecc4d6] bg-white px-6 text-sm font-semibold text-[#7c485f] shadow-sm hover:bg-[#fff2f7]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onSeeSurprise(type)}
            className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-6 text-sm font-semibold text-white shadow-md transition-transform hover:-translate-y-0.5 ${
              isBirthday
                ? 'bg-gradient-to-r from-[#9b51e0] to-[#e0487e]'
                : 'bg-gradient-to-r from-[#e0487e] to-[#c93b6b]'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>See My Surprise</span>
          </button>
        </div>
      </div>
    </div>
  );
}
