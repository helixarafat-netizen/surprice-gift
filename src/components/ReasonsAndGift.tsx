import {useState} from 'react';
import {Gift, Sparkles} from 'lucide-react';
import {HoverText} from './HoverText';

const REASONS = [
  'Your beautiful smile 😊',
  'Your kind heart 💗',
  'The way you make me laugh ✨',
  'All our little memories 📸',
  'Simply being you 🦋',
  'You make ordinary days lovely 🌸',
];

const PETALS = ['💗', '🌸', '✨', '🌷', '💕', '🎀'];

export function ReasonsSection() {
  return (
    <section id="reasonsSection" className="mt-12">
      <div className="mb-5">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
          <HoverText text="A few things I adore" />
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
          <HoverText text="Reasons You Are Special 🌷" variant="display" />
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {REASONS.map((reason, idx) => (
          <div
            key={idx}
            className="group flex items-center justify-center rounded-[22px] border border-[#f5d5e1] bg-white/90 px-5 py-6 text-center shadow-[0_8px_24px_rgba(184,72,117,0.06)] transition-all duration-200 hover:-translate-y-1 hover:border-[#e69eb9] hover:bg-gradient-to-b hover:from-white hover:to-[#fff5f9] hover:shadow-[0_16px_34px_rgba(184,72,117,0.14)]"
          >
            <p className="text-base font-medium text-[#642b45]">
              <HoverText text={reason} />
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SecretGiftSection() {
  const [opened, setOpened] = useState(false);
  const [burstKey, setBurstKey] = useState(0);

  const toggleGift = () => {
    setOpened((prev) => {
      const next = !prev;
      if (next) setBurstKey((k) => k + 1);
      return next;
    });
  };

  return (
    <section id="giftSection" className="mt-12">
      <div className="mb-5">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
          <HoverText text="One last little surprise" />
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
          <HoverText text="Open Your Secret Gift 🎁" variant="display" />
        </h2>
      </div>

      <div className="relative overflow-hidden rounded-[28px] border border-[#f5d5e1] bg-white/90 px-6 py-9 text-center shadow-[0_14px_40px_rgba(184,72,117,0.09)] transition-all duration-300 hover:border-[#ebafc6] sm:px-10">
        {opened ? (
          <div
            key={burstKey}
            className="pointer-events-none absolute inset-x-0 top-1/2 flex justify-around"
            aria-hidden="true"
          >
            {PETALS.map((petal, idx) => (
              <span
                key={idx}
                className="animate-petal text-xl"
                style={{animationDelay: `${idx * 70}ms`}}
              >
                {petal}
              </span>
            ))}
          </div>
        ) : null}

        <p className="text-base text-[#7c485f]">
          <HoverText text="There is one more tiny message waiting for you..." />
        </p>

        <button
          type="button"
          onClick={toggleGift}
          className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-7 py-3 text-sm font-semibold text-white whitespace-nowrap shadow-[0_10px_26px_rgba(201,59,107,0.3)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(201,59,107,0.38)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
        >
          {opened ? (
            <>
              <Sparkles className="h-4 w-4" />
              <HoverText text="Close surprise 💗" variant="onAccent" />
            </>
          ) : (
            <>
              <Gift className="h-4 w-4" />
              <HoverText text="Open my surprise 🎀" variant="onAccent" />
            </>
          )}
        </button>

        {opened ? (
          <div className="animate-pop-in mt-6 rounded-[22px] border border-[#f4c7d8] bg-gradient-to-br from-[#fff3f8] via-[#ffe6ef] to-[#fff6fa] p-6 shadow-inner sm:p-8">
            <p className="font-display text-2xl leading-relaxed font-semibold text-[#7d2448] sm:text-[26px]">
              <HoverText
                text="Anisha Phaki, you are my favourite person to make memories with. I hope this little corner makes you feel as special as you are. I love you, Lokki! 💗🌷✨"
                variant="display"
              />
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
