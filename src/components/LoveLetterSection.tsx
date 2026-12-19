import {useEffect, useState} from 'react';
import {Heart, Lock, Pencil, Plus, Trash2, X} from 'lucide-react';
import {APP_STATE_SYNCED_EVENT, pushSharedStatePatch} from '../utils/appSync';
import {HoverText} from './HoverText';

const LEGACY_STORAGE_KEY = 'sweetheartLetter';
const LETTERS_STORAGE_KEY = 'sweetheartLetters_v1';

const DEFAULT_LETTER_BODY = `My Sweetheart,

You make ordinary days feel special. Thank you for every smile, every little memory, and every moment we share. No matter how simple the day is, it becomes beautiful with you in it.

This little gift is just a reminder that you are loved, appreciated, and truly special. Here's to making many more lovely memories together. 💗`;

export interface LoveLetterItem {
  id: string;
  title: string;
  body: string;
  signature: string;
}

function loadSavedLetters(): LoveLetterItem[] {
  try {
    const raw = localStorage.getItem(LETTERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LoveLetterItem>[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item, idx) => ({
          id: item.id?.trim() || `letter-${idx + 1}`,
          title: item.title?.trim() || `Love Letter #${idx + 1}`,
          body: item.body?.trim() || DEFAULT_LETTER_BODY,
          signature: item.signature?.trim() || 'With lots of love, always ♡',
        }));
      }
    }
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy && legacy.trim()) {
      return [
        {
          id: 'letter-1',
          title: 'A Little Love Letter',
          body: legacy.trim(),
          signature: 'With lots of love, always ♡',
        },
      ];
    }
  } catch {
    // Ignore storage read errors
  }
  return [
    {
      id: 'letter-1',
      title: 'A Little Love Letter',
      body: DEFAULT_LETTER_BODY,
      signature: 'With lots of love, always ♡',
    },
  ];
}

function persistLetters(letters: LoveLetterItem[]): void {
  try {
    localStorage.setItem(LETTERS_STORAGE_KEY, JSON.stringify(letters));
    if (letters[0]?.body) {
      localStorage.setItem(LEGACY_STORAGE_KEY, letters[0].body);
    }
  } catch {
    // Ignore storage write errors
  }
}

interface LoveLetterSectionProps {
  isAdmin: boolean;
  onOpenAdmin: () => void;
  onToast: (message: string) => void;
}

export function LoveLetterSection({
  isAdmin,
  onOpenAdmin,
  onToast,
}: LoveLetterSectionProps) {
  const [letters, setLetters] = useState<LoveLetterItem[]>(() =>
    loadSavedLetters(),
  );

  // Single-letter edit modal state
  const [editingLetter, setEditingLetter] = useState<LoveLetterItem | null>(
    null,
  );
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editSignature, setEditSignature] = useState('');

  // Batch multi-letter add modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newLettersDraft, setNewLettersDraft] = useState<
    Array<{title: string; body: string; signature: string}>
  >([]);

  useEffect(() => {
    setLetters(loadSavedLetters());
    const onRemoteState = () => {
      setLetters(loadSavedLetters());
    };
    window.addEventListener(APP_STATE_SYNCED_EVENT, onRemoteState);
    return () => {
      window.removeEventListener(APP_STATE_SYNCED_EVENT, onRemoteState);
    };
  }, []);

  const openSingleEditor = (item: LoveLetterItem) => {
    setEditingLetter(item);
    setEditTitle(item.title);
    setEditBody(item.body);
    setEditSignature(item.signature);
  };

  const handleSaveEdit = async () => {
    if (!editingLetter) return;
    const next = letters.map((item) =>
      item.id === editingLetter.id
        ? {
            ...item,
            title: editTitle.trim() || item.title,
            body: editBody.trim() || 'A little note, written with love. 💗',
            signature:
              editSignature.trim() || 'With lots of love, always ♡',
          }
        : item,
    );
    setLetters(next);
    persistLetters(next);
    setEditingLetter(null);
    const sync = await pushSharedStatePatch({loveLetters: next});
    onToast(sync.synced ? 'Letter updated on all devices 💌' : 'Letter updated 💌');
  };

  const handleDeleteLetter = async (id: string) => {
    if (letters.length <= 1) {
      onToast('Keep at least one love letter 💌');
      return;
    }
    const next = letters.filter((item) => item.id !== id);
    setLetters(next);
    persistLetters(next);
    const sync = await pushSharedStatePatch({loveLetters: next});
    onToast(sync.synced ? 'Letter removed on all devices 💌' : 'Letter removed 💌');
  };

  const openBatchAddModal = () => {
    setNewLettersDraft([
      {
        title: `Love Letter #${letters.length + 1}`,
        body: '',
        signature: 'With lots of love, always ♡',
      },
    ]);
    setAddModalOpen(true);
  };

  const addAnotherDraftCard = () => {
    setNewLettersDraft((prev) => [
      ...prev,
      {
        title: `Love Letter #${letters.length + prev.length + 1}`,
        body: '',
        signature: 'With lots of love, always ♡',
      },
    ]);
  };

  const handleSaveBatchLetters = async () => {
    const valid = newLettersDraft
      .filter((d) => d.body.trim().length > 0)
      .map((d, idx) => ({
        id: `letter-${Date.now()}-${idx}`,
        title: d.title.trim() || `Love Letter #${letters.length + idx + 1}`,
        body: d.body.trim(),
        signature: d.signature.trim() || 'With lots of love, always ♡',
      }));

    if (valid.length === 0) {
      onToast('Please write at least one letter message before saving 💌');
      return;
    }

    const next = [...letters, ...valid];
    setLetters(next);
    persistLetters(next);
    setAddModalOpen(false);
    const sync = await pushSharedStatePatch({loveLetters: next});
    onToast(
      valid.length === 1
        ? sync.synced
          ? 'New love letter synced to all devices 💌'
          : 'New love letter added 💌'
        : sync.synced
          ? `${valid.length} love letters synced to all devices 💌`
          : `${valid.length} love letters added together 💌`,
    );
  };

  return (
    <section id="letterSection" className="mt-4 sm:mt-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            <HoverText text="Notes from the heart" />
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
            <HoverText
              text={
                letters.length > 1
                  ? `Our Love Letters (${letters.length}) 💌`
                  : 'A Little Love Letter 💌'
              }
              variant="display"
            />
          </h2>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={openBatchAddModal}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shadow-[0_6px_18px_rgba(201,59,107,0.25)] transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
          >
            <Plus className="h-4 w-4" />
            <HoverText text="Add Letters" variant="onAccent" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Admin login to edit</span>
          </button>
        )}
      </div>

      {/* Stationery Letters Stack */}
      <div className="space-y-6">
        {letters.map((item, idx) => (
          <article
            key={item.id}
            className="letter-paper group relative overflow-hidden rounded-[28px] border border-[#f5d2df] px-6 py-8 shadow-[0_14px_40px_rgba(184,72,117,0.09)] sm:px-10 sm:py-10"
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#f7d0df] via-[#df6798] to-[#f2c4a8] opacity-75 transition-opacity duration-300 group-hover:opacity-100"
              aria-hidden="true"
            />

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#b45b81] uppercase tabular-nums">
                  Letter {idx + 1} of {letters.length}
                </p>
                <h3 className="mt-0.5 font-display text-2xl font-bold italic text-[#8a2451]">
                  {item.title}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {isAdmin ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openSingleEditor(item)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    {letters.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteLetter(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#9c657d] hover:bg-[#fff0f6] hover:text-[#b8295c]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </>
                ) : null}

                {/* Wax Seal Ornament */}
                <div
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#efb7cc] bg-gradient-to-br from-[#e75c8b] to-[#b8295c] text-white shadow-[0_6px_18px_rgba(184,41,92,0.28)] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-12"
                  aria-hidden="true"
                >
                  <Heart className="h-4.5 w-4.5 fill-white/90" />
                </div>
              </div>
            </div>

            <div className="font-display text-xl leading-[1.85] font-medium text-[#532339] sm:text-[22px]">
              <HoverText text={item.body} variant="soft" preserveNewlines />
            </div>

            <div className="mt-7 border-t border-[#f4d6e2] pt-5 text-right font-display text-2xl font-semibold italic text-[#b8295c]">
              <HoverText text={item.signature} variant="display" />
            </div>
          </article>
        ))}
      </div>

      {/* Edit Single Letter Modal */}
      {editingLetter ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit love letter"
          onClick={() => setEditingLetter(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-xl rounded-[28px] border border-[#f5d5e1] bg-[#fffdfd] p-6 shadow-[0_24px_70px_rgba(84,40,61,0.35)] sm:p-7"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="font-display text-2xl font-semibold text-[#6a2c48] sm:text-3xl">
                Edit Love Letter 💌
              </h3>
              <button
                type="button"
                onClick={() => setEditingLetter(null)}
                aria-label="Close editor"
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#8f5770] transition-colors hover:bg-[#fff0f6] hover:text-[#b8295c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                maxLength={80}
                placeholder="Letter title..."
                className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm font-semibold text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
              />
              <textarea
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                maxLength={3000}
                placeholder="Write something sweet..."
                className="min-h-[210px] w-full resize-y rounded-2xl border border-[#f0c5d6] bg-[#fff8fb] p-4 text-base leading-relaxed text-[#4a2535] outline-none transition-colors focus:border-[#c93b6b] focus:bg-white"
              />
              <input
                type="text"
                value={editSignature}
                onChange={(e) => setEditSignature(e.target.value)}
                maxLength={80}
                placeholder="Closing signature (e.g. With lots of love, always ♡)"
                className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm italic text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
              />
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs text-[#9c6b80] tabular-nums">
                {editBody.length} / 3000
              </span>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingLetter(null)}
                  className="cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 py-2 text-sm font-medium text-[#7c485f] transition-colors hover:bg-[#fff2f7]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.28)] transition-all hover:-translate-y-0.5"
                >
                  Save letter 💗
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Add Multiple Love Letters Modal */}
      {addModalOpen ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Add multiple love letters"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-[#f5d5e1] bg-[#fffdfd] p-6 shadow-[0_24px_70px_rgba(84,40,61,0.35)] sm:p-7"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#6a2c48] sm:text-3xl">
                  Add Love Letters 💌
                </h3>
                <p className="mt-0.5 text-xs text-[#8f5770]">
                  Add one or multiple romantic letters together at once.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close modal"
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#8f5770] hover:bg-[#fff0f6] hover:text-[#b8295c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {newLettersDraft.map((draftItem, idx) => (
                <div
                  key={idx}
                  className="space-y-2.5 rounded-2xl border border-[#f2c8d8] bg-[#fff8fb] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#b8295c] tabular-nums">
                      New Letter {idx + 1}
                    </span>
                    {newLettersDraft.length > 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setNewLettersDraft((prev) =>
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

                  <input
                    type="text"
                    value={draftItem.title}
                    onChange={(e) =>
                      setNewLettersDraft((prev) =>
                        prev.map((item, i) =>
                          i === idx ? {...item, title: e.target.value} : item,
                        ),
                      )
                    }
                    placeholder="Letter heading..."
                    className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-sm font-semibold text-[#4a2535] outline-none focus:border-[#c93b6b]"
                  />

                  <textarea
                    rows={4}
                    value={draftItem.body}
                    onChange={(e) =>
                      setNewLettersDraft((prev) =>
                        prev.map((item, i) =>
                          i === idx ? {...item, body: e.target.value} : item,
                        ),
                      )
                    }
                    placeholder="Write your heartfelt love letter..."
                    className="w-full resize-y rounded-xl border border-[#f0c5d6] bg-white p-3 text-sm leading-relaxed text-[#4a2535] outline-none focus:border-[#c93b6b]"
                  />

                  <input
                    type="text"
                    value={draftItem.signature}
                    onChange={(e) =>
                      setNewLettersDraft((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {...item, signature: e.target.value}
                            : item,
                        ),
                      )
                    }
                    placeholder="Signature..."
                    className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs italic text-[#4a2535] outline-none focus:border-[#c93b6b]"
                  />
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={addAnotherDraftCard}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-4 text-xs font-semibold text-[#b8295c] hover:border-[#df6798]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Another Letter</span>
              </button>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="h-10 cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 text-sm font-medium text-[#7c485f] hover:bg-[#fff2f7]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveBatchLetters}
                  className="h-10 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.28)]"
                >
                  Save All ({newLettersDraft.length}) 💌
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
