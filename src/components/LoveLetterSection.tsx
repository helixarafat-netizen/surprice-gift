import {useEffect, useState} from 'react';
import {Heart, Pencil, X} from 'lucide-react';
import {HoverText} from './HoverText';

const STORAGE_KEY = 'sweetheartLetter';

const DEFAULT_LETTER = `My Sweetheart,

You make ordinary days feel special. Thank you for every smile, every little memory, and every moment we share. No matter how simple the day is, it becomes beautiful with you in it.

This little gift is just a reminder that you are loved, appreciated, and truly special. Here's to making many more lovely memories together. 💗`;

interface LoveLetterSectionProps {
  onToast: (message: string) => void;
}

export function LoveLetterSection({onToast}: LoveLetterSectionProps) {
  const [letterText, setLetterText] = useState<string>(DEFAULT_LETTER);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setLetterText(saved);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const openEditor = () => {
    setDraft(letterText);
    setModalOpen(true);
  };

  const handleSave = () => {
    const cleaned = draft.trim() || 'A little note, written with love. 💗';
    setLetterText(cleaned);
    try {
      localStorage.setItem(STORAGE_KEY, cleaned);
    } catch {
      // Ignore storage write errors
    }
    setModalOpen(false);
    onToast('Your letter is saved 💌');
  };

  return (
    <section id="letterSection" className="mt-12">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            <HoverText text="A note from the heart" />
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
            <HoverText text="A Little Love Letter 💌" variant="display" />
          </h2>
        </div>

        <button
          type="button"
          onClick={openEditor}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-sm font-semibold text-[#8d3a5c] whitespace-nowrap shadow-[0_6px_16px_rgba(184,72,117,0.08)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#fff5f9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
        >
          <Pencil className="h-3.5 w-3.5" />
          <HoverText text="Edit letter" />
        </button>
      </div>

      {/* Stationery Letter Card */}
      <article className="letter-paper group relative overflow-hidden rounded-[28px] border border-[#f5d2df] px-6 py-8 shadow-[0_14px_40px_rgba(184,72,117,0.09)] sm:px-10 sm:py-10">
        {/* Decorative top envelope fold shimmer */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#f7d0df] via-[#df6798] to-[#f2c4a8] opacity-75 transition-opacity duration-300 group-hover:opacity-100"
          aria-hidden="true"
        />

        {/* Wax Seal Ornament */}
        <div
          className="mx-auto mb-6 grid h-12 w-12 place-items-center rounded-full border border-[#efb7cc] bg-gradient-to-br from-[#e75c8b] to-[#b8295c] text-white shadow-[0_6px_18px_rgba(184,41,92,0.28)] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-12 sm:float-right sm:mb-2 sm:ml-6"
          aria-hidden="true"
        >
          <Heart className="h-5 w-5 fill-white/90" />
        </div>

        <div className="font-display text-xl leading-[1.85] font-medium text-[#532339] sm:text-[22px]">
          <HoverText text={letterText} variant="soft" preserveNewlines />
        </div>

        <div className="mt-7 border-t border-[#f4d6e2] pt-5 text-right font-display text-2xl font-semibold italic text-[#b8295c]">
          <HoverText text="With lots of love, always ♡" variant="display" />
        </div>
      </article>

      {/* Edit Letter Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit love letter"
        >
          <div className="animate-pop-in w-full max-w-xl rounded-[28px] border border-[#f5d5e1] bg-[#fffdfd] p-6 shadow-[0_24px_70px_rgba(84,40,61,0.35)] sm:p-7">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="font-display text-3xl font-semibold text-[#6a2c48]">
                <HoverText text="Edit your love letter 💌" variant="display" />
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close editor"
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#8f5770] transition-colors hover:bg-[#fff0f6] hover:text-[#b8295c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={3000}
              placeholder="Write something sweet..."
              className="min-h-[240px] w-full resize-y rounded-2xl border border-[#f0c5d6] bg-[#fff8fb] p-4 text-base leading-relaxed text-[#4a2535] outline-none transition-colors focus:border-[#c93b6b] focus:bg-white"
            />

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs text-[#9c6b80] tabular-nums">
                {draft.length} / 3000
              </span>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 py-2 text-sm font-medium text-[#7c485f] transition-colors hover:bg-[#fff2f7]"
                >
                  <HoverText text="Cancel" />
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.28)] transition-all hover:-translate-y-0.5"
                >
                  <HoverText text="Save letter 💗" variant="onAccent" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
