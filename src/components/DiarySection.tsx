import {FormEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  Lock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {APP_STATE_SYNCED_EVENT, pushSharedStatePatch} from '../utils/appSync';
import {
  buildNewDiaryPage,
  DiaryPage,
  loadDiaryPages,
  saveAllDiaryPages,
  saveDiaryPage,
} from '../utils/diaryDb';
import {HoverText} from './HoverText';

interface DiarySectionProps {
  isAdmin: boolean;
  onOpenAdmin: () => void;
  onToast: (message: string) => void;
}

export function DiarySection({
  isAdmin,
  onOpenAdmin,
  onToast,
}: DiarySectionProps) {
  const [pages, setPages] = useState<DiaryPage[]>([]);
  const [currentPageNum, setCurrentPageNum] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [showIndex, setShowIndex] = useState(false);
  const [indexQuery, setIndexQuery] = useState('');
  const [jumpInput, setJumpInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saveTimerRef = useRef<number | null>(null);
  const pendingSavePageRef = useRef<DiaryPage | null>(null);
  const pagesRef = useRef<DiaryPage[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSavePageRef.current;
    if (pending) {
      pendingSavePageRef.current = null;
      const latestPages = pagesRef.current.some((p) => p.id === pending.id)
        ? pagesRef.current.map((p) => (p.id === pending.id ? pending : p))
        : [...pagesRef.current, pending];
      void saveDiaryPage(pending);
      void pushSharedStatePatch({diaryPages: latestPages});
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadDiaryPages().then((loaded) => {
      if (!active) return;
      setPages(loaded);
      setCurrentPageNum(1);
      setLoading(false);
    });
    const onHide = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };
    const onRemoteState = (event: Event) => {
      const detail = (event as CustomEvent<{diaryChanged?: boolean}>).detail;
      if (!detail?.diaryChanged || pendingSavePageRef.current) return;
      void loadDiaryPages().then((loaded) => {
        if (!active || pendingSavePageRef.current) return;
        setPages(loaded);
        setCurrentPageNum((prev) =>
          Math.max(1, Math.min(loaded.length, prev)),
        );
      });
    };
    window.addEventListener(APP_STATE_SYNCED_EVENT, onRemoteState);
    window.addEventListener('pagehide', flushPendingSave);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      active = false;
      window.removeEventListener(APP_STATE_SYNCED_EVENT, onRemoteState);
      window.removeEventListener('pagehide', flushPendingSave);
      document.removeEventListener('visibilitychange', onHide);
      flushPendingSave();
    };
  }, [flushPendingSave]);

  const totalPages = pages.length;
  const activePage = useMemo(() => {
    if (!pages.length) return null;
    return (
      pages.find((p) => p.pageNumber === currentPageNum) ?? pages[0]
    );
  }, [pages, currentPageNum]);

  const wordCount = useMemo(() => {
    if (!activePage?.content.trim()) return 0;
    return activePage.content.trim().split(/\s+/).length;
  }, [activePage?.content]);

  const persistPageSoon = useCallback((updatedPage: DiaryPage, nextPages: DiaryPage[]) => {
    setSaveState('saving');
    pendingSavePageRef.current = updatedPage;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      const pending = pendingSavePageRef.current;
      pendingSavePageRef.current = null;
      void Promise.all([
        saveDiaryPage(pending ?? updatedPage),
        pushSharedStatePatch({diaryPages: nextPages}),
      ]).then(() => {
        setSaveState('saved');
      });
    }, 320);
  }, []);

  const updateActivePageField = useCallback(
    (field: 'title' | 'date' | 'content', value: string) => {
      if (!isAdmin || !activePage) return;
      const updated: DiaryPage = {
        ...activePage,
        [field]: value,
        updatedAt: Date.now(),
      };
      const nextPages = pagesRef.current.map((p) =>
        p.id === updated.id ? updated : p,
      );
      setPages(nextPages);
      persistPageSoon(updated, nextPages);
    },
    [isAdmin, activePage, persistPageSoon],
  );

  const handleAddPage = useCallback(async () => {
    if (!isAdmin) return;
    const nextNumber = pages.length + 1;
    const newPage = buildNewDiaryPage(nextNumber);
    const nextPages = [...pages, newPage];
    setPages(nextPages);
    setCurrentPageNum(nextNumber);
    setConfirmDelete(false);
    setShowIndex(false);
    setSaveState('saving');
    await saveDiaryPage(newPage);
    await pushSharedStatePatch({diaryPages: nextPages});
    setSaveState('saved');
    onToast(`Opened Page ${nextNumber} 📖`);
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
  }, [isAdmin, pages, onToast]);

  const handleGoToPage = useCallback(
    (pageNumber: number) => {
      if (!pages.length) return;
      const clamped = Math.max(1, Math.min(pages.length, pageNumber));
      setCurrentPageNum(clamped);
      setConfirmDelete(false);
    },
    [pages.length],
  );

  const handleJumpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpInput.trim(), 10);
    if (Number.isNaN(parsed)) return;
    if (parsed < 1 || parsed > totalPages) {
      onToast(`Enter a page number between 1 and ${totalPages}`);
      return;
    }
    handleGoToPage(parsed);
    setJumpInput('');
  };

  const handleDeleteCurrentPage = useCallback(async () => {
    if (!isAdmin || !activePage) return;
    if (pages.length === 1) {
      const cleared: DiaryPage = {
        ...activePage,
        title: '',
        content: '',
        updatedAt: Date.now(),
      };
      setPages([cleared]);
      setConfirmDelete(false);
      await saveAllDiaryPages([cleared]);
      await pushSharedStatePatch({diaryPages: [cleared]});
      onToast('Page 1 cleared 🎀');
      return;
    }

    const filtered = pages
      .filter((p) => p.id !== activePage.id)
      .map((p, idx) => ({...p, pageNumber: idx + 1}));

    const nextNum = Math.min(currentPageNum, filtered.length);
    setPages(filtered);
    setCurrentPageNum(nextNum);
    setConfirmDelete(false);
    await saveAllDiaryPages(filtered);
    await pushSharedStatePatch({diaryPages: filtered});
    onToast(`Removed page · Now on Page ${nextNum}`);
  }, [isAdmin, activePage, pages, currentPageNum, onToast]);

  const filteredIndexPages = useMemo(() => {
    const q = indexQuery.trim().toLowerCase();
    if (!q) return pages;
    return pages.filter(
      (p) =>
        `page ${p.pageNumber}`.includes(q) ||
        String(p.pageNumber) === q ||
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.date.toLowerCase().includes(q),
    );
  }, [pages, indexQuery]);

  return (
    <section id="diarySection" className="mt-4">
      {/* Header Row */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            <HoverText text="Unlimited numbered pages" />
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
            <HoverText text="Our Keepsake Diary 📖" variant="display" />
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowIndex((prev) => !prev)}
            className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] ${
              showIndex
                ? 'border-[#c93b6b] bg-[#fff0f6] text-[#b8295c]'
                : 'border-[#f2c8d8] bg-white text-[#8d3a5c] shadow-[0_6px_16px_rgba(184,72,117,0.08)] hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#fff5f9]'
            }`}
          >
            <List className="h-4 w-4 shrink-0" />
            <span className="tabular-nums">All Pages ({totalPages})</span>
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => void handleAddPage()}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-sm font-semibold text-white whitespace-nowrap shrink-0 shadow-[0_6px_18px_rgba(201,59,107,0.28)] transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>New Page</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] whitespace-nowrap shrink-0 shadow-sm transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>Admin login to write</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible All-Pages Directory */}
      {showIndex ? (
        <div className="animate-pop-in mb-6 rounded-[26px] border border-[#f2c8d8] bg-white/95 p-5 shadow-[0_14px_34px_rgba(184,72,117,0.09)] sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#5e2942]">
                Diary Page Index
              </h3>
              <p className="text-xs text-[#8d5a70] tabular-nums">
                {totalPages} {totalPages === 1 ? 'page' : 'pages'} written so far · Unlimited capacity
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#a86d85]" />
              <input
                type="text"
                value={indexQuery}
                onChange={(e) => setIndexQuery(e.target.value)}
                placeholder="Search page # or words..."
                aria-label="Search diary pages"
                className="h-10 w-full rounded-full border border-[#f0c5d6] bg-[#fff8fb] pr-4 pl-9 text-sm text-[#4a2535] outline-none transition-colors focus:border-[#c93b6b] focus:bg-white"
              />
            </div>
          </div>

          {filteredIndexPages.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#9c657d]">
              No pages match &ldquo;{indexQuery}&rdquo;.
            </p>
          ) : (
            <div className="grid max-h-72 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {filteredIndexPages.map((page) => {
                const isSelected = page.pageNumber === activePage?.pageNumber;
                const snippet =
                  page.content.trim().slice(0, 64) || 'Blank page — tap to write...';
                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => {
                      handleGoToPage(page.pageNumber);
                      setShowIndex(false);
                    }}
                    className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-150 ${
                      isSelected
                        ? 'border-[#c93b6b] bg-[#fff3f8]'
                        : 'border-[#f4d6e2] bg-[#fffdfd] hover:border-[#df6798] hover:bg-[#fff7fa]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-base font-bold text-[#b8295c] tabular-nums">
                        Page {page.pageNumber}
                      </span>
                      <span className="text-[11px] text-[#9c657d]">
                        {page.date}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-[#5e2942]">
                      {page.title.trim() || `Untitled entry`}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[#8d5a70]">
                      {snippet}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Main Lined Diary Sheet */}
      {loading || !activePage ? (
        <div className="rounded-[28px] border border-[#f5d2df] bg-white/90 px-6 py-16 text-center text-sm text-[#8d5a70]">
          Opening your diary...
        </div>
      ) : (
        <div className="relative">
          {/* Subtle stacked-pages shadow effect underneath */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 -bottom-2 h-6 rounded-b-[26px] border border-[#f3d4e0] bg-[#fff6f9]"
          />

          <article className="letter-paper relative overflow-hidden rounded-[28px] border border-[#f5d2df] px-5 pt-6 pb-7 shadow-[0_16px_44px_rgba(184,72,117,0.11)] sm:px-10 sm:pt-8 sm:pb-8">
            {/* Top Ribbon Accent */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#f7d0df] via-[#df6798] to-[#f2c4a8]"
              aria-hidden="true"
            />

            {/* Page Header: Date, Page Number Stamp & Metadata */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#f4d6e2] pb-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#9c657d]">
                  <label className="inline-flex items-center gap-1.5">
                    <span className="sr-only">Entry date</span>
                    <input
                      type="text"
                      readOnly={!isAdmin}
                      value={activePage.date}
                      onChange={(e) =>
                        updateActivePageField('date', e.target.value)
                      }
                      aria-label="Diary entry date"
                      className="w-32 bg-transparent font-medium text-[#7e4a61] outline-none transition-colors focus:text-[#b8295c]"
                    />
                  </label>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {wordCount} {wordCount === 1 ? 'word' : 'words'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isAdmin
                      ? saveState === 'saving'
                        ? 'Saving...'
                        : 'Saved'
                      : 'Read-only'}
                  </span>
                </div>

                <input
                  type="text"
                  readOnly={!isAdmin}
                  value={activePage.title}
                  onChange={(e) =>
                    updateActivePageField('title', e.target.value)
                  }
                  placeholder={
                    isAdmin
                      ? `Title for Page ${activePage.pageNumber}...`
                      : `Page ${activePage.pageNumber}`
                  }
                  aria-label="Diary page title"
                  className="mt-1.5 w-full bg-transparent font-display text-2xl font-bold text-[#5e2942] placeholder:text-[#c799ac] outline-none sm:text-3xl"
                />
              </div>

              {/* Clear Printed Page Number on the Sheet */}
              <div className="shrink-0 text-right">
                <div className="inline-flex items-center gap-1.5 font-display text-xl font-bold text-[#b8295c] tabular-nums sm:text-2xl">
                  <BookOpen className="h-4.5 w-4.5 text-[#c93b6b]" />
                  <span>Page {activePage.pageNumber}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#9c657d] tabular-nums">
                  Page {activePage.pageNumber} of {totalPages}
                </p>
              </div>
            </div>

            {/* Lined Writing Area */}
            <div className="mt-4">
              <textarea
                ref={textareaRef}
                readOnly={!isAdmin}
                value={activePage.content}
                onChange={(e) =>
                  updateActivePageField('content', e.target.value)
                }
                placeholder={
                  isAdmin
                    ? `Write whatever is in your heart on Page ${activePage.pageNumber}...`
                    : `No entry written on Page ${activePage.pageNumber} yet.`
                }
                aria-label={`Diary writing area for page ${activePage.pageNumber}`}
                className="min-h-[340px] w-full resize-y bg-transparent font-display text-[19px] leading-[34px] text-[#4a2535] placeholder:text-[#c799ac] outline-none sm:min-h-[374px] sm:text-[20px]"
              />
            </div>

            {/* Printed Page Folio Footer + Page Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#f4d6e2] pt-4">
              <div className="flex items-center gap-2">
                {isAdmin ? (
                  !confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 text-xs font-semibold text-[#8d5a70] whitespace-nowrap shrink-0 transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {pages.length === 1 ? 'Clear page' : 'Delete page'}
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDeleteCurrentPage()}
                        className="h-10 cursor-pointer rounded-full bg-[#b8295c] px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#9b204b]"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="h-10 cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-3.5 text-xs font-semibold text-[#7d3655] whitespace-nowrap shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9c657d]">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Protected</span>
                  </span>
                )}
              </div>

              {/* Centered Bottom Page Number Folio */}
              <p className="font-display text-base font-semibold italic text-[#b8295c] tabular-nums">
                — Page {activePage.pageNumber} —
              </p>

              {/* Turn Page Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activePage.pageNumber <= 1}
                  onClick={() => handleGoToPage(activePage.pageNumber - 1)}
                  className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] whitespace-nowrap shrink-0 transition-all hover:border-[#df6798] hover:text-[#b8295c] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Prev</span>
                </button>

                {activePage.pageNumber < totalPages ? (
                  <button
                    type="button"
                    onClick={() => handleGoToPage(activePage.pageNumber + 1)}
                    className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] whitespace-nowrap shrink-0 transition-all hover:border-[#df6798] hover:text-[#b8295c]"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : isAdmin ? (
                  <button
                    type="button"
                    onClick={() => void handleAddPage()}
                    className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 shadow-[0_6px_16px_rgba(201,59,107,0.24)] transition-all hover:-translate-y-0.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Page {totalPages + 1}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex h-10 cursor-not-allowed items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] whitespace-nowrap shrink-0 opacity-45"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </article>
        </div>
      )}

      {/* Quick Jump Bar below Diary Sheet */}
      {totalPages > 1 ? (
        <form
          onSubmit={handleJumpSubmit}
          className="mt-6 flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-[#7e4a61]"
        >
          <span className="tabular-nums">
            Viewing Page {currentPageNum} of {totalPages}
          </span>

          <div className="flex items-center gap-2">
            <label htmlFor="diary-jump-input" className="font-medium">
              Go to page #
            </label>
            <input
              id="diary-jump-input"
              type="number"
              min={1}
              max={totalPages}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder={`1–${totalPages}`}
              className="h-10 w-20 rounded-full border border-[#f2c8d8] bg-white px-3 text-center text-xs font-semibold text-[#5e2942] tabular-nums outline-none focus:border-[#c93b6b]"
            />
            <button
              type="submit"
              className="h-10 cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] whitespace-nowrap shrink-0 transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
            >
              Open
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
