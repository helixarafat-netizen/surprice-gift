import {ArrowRight, Camera, Mail, Music2} from 'lucide-react';
import {BubuDuduDuo} from './BubuDudu';

export type GiftPageId =
  | 'welcome'
  | 'memories'
  | 'melody'
  | 'letter'
  | 'gift'
  | 'game';

interface HubPageProps {
  onNavigate: (page: GiftPageId) => void;
}

const HOME_OPTIONS: Array<{
  id: GiftPageId;
  eyebrow: string;
  title: string;
  description: string;
  icon: typeof Camera;
}> = [
  {
    id: 'memories',
    eyebrow: '01 · Photo Wall',
    title: 'Add Photos 📸',
    description: 'Open our polaroid gallery and add your favourite photos together.',
    icon: Camera,
  },
  {
    id: 'melody',
    eyebrow: '02 · Music Player',
    title: 'Add Music 🎵',
    description: 'Choose a song from your device and listen while browsing.',
    icon: Music2,
  },
  {
    id: 'letter',
    eyebrow: '03 · Heartfelt Note',
    title: 'A Little Love Letter 💌',
    description: 'Read a special keepsake letter written just for you, or edit it anytime.',
    icon: Mail,
  },
];

export function HubPage({onNavigate}: HubPageProps) {
  return (
    <div className="animate-page-enter">
      {/* Editorial Hero Keepsake Banner */}
      <section className="relative overflow-hidden rounded-[34px] border border-[#f4cedc] bg-gradient-to-br from-[#ffe2ec] via-[#fff3f7] to-[#fde3dc] px-6 py-12 text-center shadow-[0_22px_55px_rgba(196,84,130,0.14)] transition-all duration-300 hover:border-[#eab1c7] hover:shadow-[0_28px_68px_rgba(196,84,130,0.2)] sm:px-12 sm:py-14">
        <span
          className="pointer-events-none absolute top-4 left-6 font-display text-7xl text-white/70 select-none sm:text-8xl"
          aria-hidden="true"
        >
          ♡
        </span>
        <span
          className="pointer-events-none absolute right-7 bottom-2 font-display text-7xl text-white/70 select-none sm:text-8xl"
          aria-hidden="true"
        >
          ♡
        </span>

        <p className="relative text-[11px] font-semibold tracking-[0.26em] text-[#b45b81] uppercase">
          A special little place
        </p>

        <h1 className="relative mx-auto mt-3 max-w-3xl font-display text-4xl leading-[1.08] font-bold tracking-tight text-[#a83160] [text-wrap:balance] sm:text-6xl">
          WELLCOME ANISHA PAKHI 💗
        </h1>

        <p className="relative mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#6b394f] sm:text-[17px]">
          Every picture holds a memory, every little moment means the world. Welcome to our tiny corner of happiness.
        </p>

        <div className="relative mt-5 flex justify-center">
          <BubuDuduDuo size="md" />
        </div>
      </section>

      {/* Home Page Options: Add Photos, Add Music, Little Love Letter */}
      <section className="mt-10">
        <div className="mb-5">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            Our little corner
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
            Choose an Option ✨
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {HOME_OPTIONS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className="group flex cursor-pointer flex-col justify-between rounded-[26px] border border-[#f5d5e1] bg-white/92 p-6 text-left shadow-[0_10px_28px_rgba(184,72,117,0.07)] transition-all duration-200 hover:-translate-y-1.5 hover:border-[#df6798] hover:bg-gradient-to-b hover:from-white hover:to-[#fff5f9] hover:shadow-[0_20px_42px_rgba(184,72,117,0.16)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold tracking-wider text-[#b45b81] uppercase">
                      {card.eyebrow}
                    </span>
                    <span className="grid h-10 w-10 place-items-center rounded-2xl border border-[#f5d5e1] bg-[#fff4f8] text-[#c93b6b] transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6">
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-2xl font-semibold text-[#5e2942]">
                    {card.title}
                  </h3>

                  <p className="mt-2 text-sm leading-relaxed text-[#7f4e64]">
                    {card.description}
                  </p>
                </div>

                <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#b8295c]">
                  <span>Open page</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
