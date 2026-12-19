import {useState} from 'react';
import {Gift, Lock, Plus, Sparkles, Trash2, X} from 'lucide-react';
import {
  getSecretGiftConfig,
  saveSecretGiftConfig,
  SecretGiftConfig,
  SecretGiftItem,
} from '../utils/adminAuth';
import {pushSharedStatePatch} from '../utils/appSync';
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
    <section id="reasonsSection" className="mt-4 sm:mt-6">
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
            className="glass-touch-card group flex cursor-pointer items-center justify-center rounded-[22px] border border-[#f5d5e1] bg-white/85 px-5 py-6 text-center shadow-[0_8px_24px_rgba(184,72,117,0.06)] transition-all duration-200 hover:-translate-y-1 hover:border-[#e69eb9] hover:bg-gradient-to-b hover:from-white/95 hover:to-[#fff5f9]/90 hover:shadow-[0_16px_34px_rgba(184,72,117,0.14)]"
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

interface SecretGiftSectionProps {
  giftConfig?: SecretGiftConfig;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  onGiftConfigUpdated?: (nextConfig: SecretGiftConfig) => void;
  onToast?: (message: string) => void;
}

export function SecretGiftSection({
  giftConfig,
  isAdmin = false,
  onOpenAdmin,
  onGiftConfigUpdated,
  onToast,
}: SecretGiftSectionProps) {
  const config = giftConfig ?? getSecretGiftConfig();
  const gifts = config.gifts;

  const [openedIds, setOpenedIds] = useState<Record<string, boolean>>({});
  const [burstKeys, setBurstKeys] = useState<Record<string, number>>({});

  // Multi-gift manager modal (Admin only)
  const [manageOpen, setManageOpen] = useState(false);
  const [giftsDraft, setGiftsDraft] = useState<SecretGiftItem[]>([]);

  const toggleGift = (id: string) => {
    setOpenedIds((prev) => {
      const nextOpen = !prev[id];
      if (nextOpen) {
        setBurstKeys((b) => ({...b, [id]: (b[id] ?? 0) + 1}));
      }
      return {...prev, [id]: nextOpen};
    });
  };

  const allOpened = gifts.length > 0 && gifts.every((g) => Boolean(openedIds[g.id]));

  const toggleAllGifts = () => {
    if (allOpened) {
      setOpenedIds({});
      return;
    }
    const nextOpen: Record<string, boolean> = {};
    const nextBursts: Record<string, number> = {...burstKeys};
    gifts.forEach((g) => {
      nextOpen[g.id] = true;
      nextBursts[g.id] = (nextBursts[g.id] ?? 0) + 1;
    });
    setOpenedIds(nextOpen);
    setBurstKeys(nextBursts);
  };

  const openManageModal = () => {
    setGiftsDraft(gifts.map((g) => ({...g})));
    setManageOpen(true);
  };

  const handleAddGiftRow = () => {
    setGiftsDraft((prev) => [
      ...prev,
      {
        id: `gift-${Date.now()}-${prev.length + 1}`,
        title: `Surprise Gift #${prev.length + 1} 🎁`,
        teaser: 'Another sweet surprise waiting inside for you...',
        message: 'You make every moment brighter just by being you. I love you always! 💗✨',
      },
    ]);
  };

  const handleSaveGifts = async () => {
    const cleaned = giftsDraft.filter(
      (g) => g.title.trim() || g.message.trim(),
    );
    if (cleaned.length === 0) {
      onToast?.('Keep at least one surprise gift 🎁');
      return;
    }
    const saved = saveSecretGiftConfig({
      title: cleaned[0].title,
      teaser: cleaned[0].teaser,
      message: cleaned[0].message,
      gifts: cleaned,
    });
    onGiftConfigUpdated?.(saved);
    setManageOpen(false);
    const sync = await pushSharedStatePatch({secretGiftConfig: saved});
    onToast?.(
      sync.synced
        ? `Saved ${saved.gifts.length} gift(s) on all devices 🎁`
        : `Saved ${saved.gifts.length} surprise gift(s) 🎁`,
    );
  };

  return (
    <section id="giftSection" className="mt-4 sm:mt-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            <HoverText
              text={
                gifts.length > 1
                  ? `${gifts.length} little surprises waiting`
                  : 'One last little surprise'
              }
            />
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
            <HoverText
              text={
                gifts.length > 1
                  ? `Your Surprise Gifts (${gifts.length}) 🎁`
                  : config.title
              }
              variant="display"
            />
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {gifts.length > 1 ? (
            <button
              type="button"
              onClick={toggleAllGifts}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#b8295c] whitespace-nowrap shadow-sm hover:border-[#df6798]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{allOpened ? 'Close All' : 'Open All Surprises 🎁'}</span>
            </button>
          ) : null}

          {isAdmin ? (
            <button
              type="button"
              onClick={openManageModal}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add / Manage Gifts</span>
            </button>
          ) : onOpenAdmin ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Admin login to edit</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Multiple Surprise Gifts Grid */}
      <div
        className={`grid gap-5 ${
          gifts.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {gifts.map((gift, idx) => {
          const isOpen = Boolean(openedIds[gift.id]);
          const burstKey = burstKeys[gift.id] ?? 0;

          return (
            <div
              key={gift.id}
              className="relative overflow-hidden rounded-[28px] border border-[#f5d5e1] bg-white/90 px-6 py-8 text-center shadow-[0_14px_40px_rgba(184,72,117,0.09)] transition-all duration-300 hover:border-[#ebafc6] sm:px-8"
            >
              {isOpen ? (
                <div
                  key={burstKey}
                  className="pointer-events-none absolute inset-x-0 top-1/2 flex justify-around"
                  aria-hidden="true"
                >
                  {PETALS.map((petal, pIdx) => (
                    <span
                      key={pIdx}
                      className="animate-petal text-xl"
                      style={{animationDelay: `${pIdx * 70}ms`}}
                    >
                      {petal}
                    </span>
                  ))}
                </div>
              ) : null}

              {gifts.length > 1 ? (
                <p className="text-[11px] font-bold tracking-[0.2em] text-[#b45b81] uppercase tabular-nums">
                  Surprise {idx + 1}
                </p>
              ) : null}

              <h3 className="mt-1 font-display text-2xl font-semibold text-[#6a2c48]">
                <HoverText text={gift.title} variant="display" />
              </h3>

              <p className="mt-2 text-sm text-[#7c485f] sm:text-base">
                <HoverText text={gift.teaser} />
              </p>

              <button
                type="button"
                onClick={() => toggleGift(gift.id)}
                className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_10px_26px_rgba(201,59,107,0.3)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(201,59,107,0.38)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
              >
                {isOpen ? (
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

              {isOpen ? (
                <div className="animate-pop-in mt-6 rounded-[22px] border border-[#f4c7d8] bg-gradient-to-br from-[#fff3f8] via-[#ffe6ef] to-[#fff6fa] p-5 shadow-inner sm:p-7">
                  <p className="font-display text-xl leading-relaxed font-semibold whitespace-pre-line text-[#7d2448] sm:text-2xl">
                    <HoverText
                      text={gift.message}
                      variant="display"
                      preserveNewlines
                    />
                  </p>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Multi-Gift Manager Modal (Admin only) */}
      {manageOpen ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Add and manage surprise gifts"
          onClick={() => setManageOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-[#f5d5e1] bg-[#fffdfd] p-6 shadow-[0_24px_70px_rgba(84,40,61,0.35)] sm:p-7"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#6a2c48] sm:text-3xl">
                  Manage Surprise Gifts 🎁
                </h3>
                <p className="mt-0.5 text-xs text-[#8f5770]">
                  Add as many surprise gifts as you like and save them together.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                aria-label="Close modal"
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#8f5770] hover:bg-[#fff0f6] hover:text-[#b8295c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {giftsDraft.map((item, idx) => (
                <div
                  key={item.id}
                  className="space-y-2.5 rounded-2xl border border-[#f2c8d8] bg-[#fff8fb] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#b8295c] tabular-nums">
                      Surprise Gift {idx + 1}
                    </span>
                    {giftsDraft.length > 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setGiftsDraft((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#9c657d] hover:text-[#b8295c]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={item.title}
                      maxLength={80}
                      onChange={(e) =>
                        setGiftsDraft((prev) =>
                          prev.map((g, i) =>
                            i === idx ? {...g, title: e.target.value} : g,
                          ),
                        )
                      }
                      placeholder="Gift heading..."
                      className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs font-semibold text-[#4a2535] outline-none focus:border-[#c93b6b]"
                    />
                    <input
                      type="text"
                      value={item.teaser}
                      maxLength={120}
                      onChange={(e) =>
                        setGiftsDraft((prev) =>
                          prev.map((g, i) =>
                            i === idx ? {...g, teaser: e.target.value} : g,
                          ),
                        )
                      }
                      placeholder="Teaser line..."
                      className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                    />
                  </div>

                  <textarea
                    rows={3}
                    value={item.message}
                    maxLength={600}
                    onChange={(e) =>
                      setGiftsDraft((prev) =>
                        prev.map((g, i) =>
                          i === idx ? {...g, message: e.target.value} : g,
                        ),
                      )
                    }
                    placeholder="Write the revealed surprise gift message..."
                    className="w-full resize-y rounded-xl border border-[#f0c5d6] bg-white p-3 text-xs leading-relaxed text-[#4a2535] outline-none focus:border-[#c93b6b]"
                  />
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleAddGiftRow}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-4 text-xs font-semibold text-[#b8295c] hover:border-[#df6798]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Another Gift</span>
              </button>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setManageOpen(false)}
                  className="h-10 cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 text-sm font-medium text-[#7c485f] hover:bg-[#fff2f7]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveGifts}
                  className="h-10 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.28)]"
                >
                  Save All ({giftsDraft.length}) 🎁
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
