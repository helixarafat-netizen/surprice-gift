import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, Fingerprint, Sparkles} from 'lucide-react';
import {BearMood, BubuDuduDuo} from './BubuDudu';
import {HoverText} from './HoverText';

export interface QuestionItem {
  id: number;
  prompt: string;
  yesLabel: string;
  noLabel: string;
  yesReply: string;
  noReply: string;
}

export const QUESTIONS: QuestionItem[] = [
  {
    id: 0,
    prompt: '1. Do you love me? 🥺',
    yesLabel: 'Yes 💗',
    noLabel: 'No 🙈',
    yesReply: 'Yayy! Bubu & Dudu are dancing with joy! 💗✨',
    noReply: 'Hmph! Wrong answer — Bubu & Dudu are mad now! 💢 Click Yes to cheer them up!',
  },
  {
    id: 1,
    prompt: '2. Do I make you smile? 😊',
    yesLabel: 'Yes 🌸',
    noLabel: 'No 😅',
    yesReply: 'Hehe! Bubu & Dudu love seeing your cute smile! 😊💕',
    noReply: 'Grrr! Wrong answer — Bubu & Dudu are pouting! 💢 Try the happy button!',
  },
  {
    id: 2,
    prompt: '3. Will you make more memories with me? 📸',
    yesLabel: 'Of course! 💕',
    noLabel: 'Not sure 🙊',
    yesReply: 'Woohoo! Bubu & Dudu cannot wait for more memories! 📸💗',
    noReply: 'Hey! Bubu & Dudu crossed their arms angrily! 💢 Say Of course!',
  },
  {
    id: 3,
    prompt: '4. Can I be your favourite notification? 💌',
    yesLabel: 'Always! 🥰',
    noLabel: 'Maybe later 😄',
    yesReply: 'Aww! Bubu & Dudu are melting with happiness! 💌✨',
    noReply: 'Bubu & Dudu are grumpy now! 💢 Tap Always to make them smile!',
  },
  {
    id: 4,
    prompt: '5. One more hug in our next meet? 🧸',
    yesLabel: 'Yes please! 🤗',
    noLabel: "Let's see 🙈",
    yesReply: 'Sending a giant happy Bubu & Dudu hug! 🧸💞',
    noReply: 'No hug?! Bubu & Dudu are super mad! 💢 Click Yes please!',
  },
];

interface QuestionSectionProps {
  answers: Record<number, 'Yes' | 'No'>;
  onAnswer: (questionId: number, choice: 'Yes' | 'No') => void;
  onFinishQuestions: () => void;
}

export function QuestionSection({
  answers,
  onAnswer,
  onFinishQuestions,
}: QuestionSectionProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current) {
        window.clearTimeout(autoAdvanceTimerRef.current);
      }
    };
  }, []);

  const clearAutoTimer = () => {
    if (autoAdvanceTimerRef.current) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  };

  const currentQuestion = QUESTIONS[currentIdx];
  const chosen = answers[currentQuestion.id];
  const bearMood: BearMood =
    chosen === 'Yes' ? 'happy' : chosen === 'No' ? 'angry' : 'neutral';

  const reply =
    chosen === 'Yes'
      ? currentQuestion.yesReply
      : chosen === 'No'
        ? currentQuestion.noReply
        : '';

  const answeredCount = Object.keys(answers).length;
  const pct = ((currentIdx + (chosen ? 1 : 0)) / QUESTIONS.length) * 100;

  const advanceStep = () => {
    clearAutoTimer();
    if (currentIdx < QUESTIONS.length - 1) {
      setCurrentIdx((idx) => idx + 1);
    } else {
      onFinishQuestions();
    }
  };

  const handleChoose = (choice: 'Yes' | 'No') => {
    clearAutoTimer();
    onAnswer(currentQuestion.id, choice);
    // Right answer ('Yes') makes Bubu & Dudu happy and smoothly advances; wrong answer ('No') keeps them angry so she can cheer them up!
    if (choice === 'Yes') {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        if (currentIdx < QUESTIONS.length - 1) {
          setCurrentIdx((idx) => idx + 1);
        } else {
          onFinishQuestions();
        }
      }, 1300);
    }
  };

  const handlePrevious = () => {
    clearAutoTimer();
    setCurrentIdx((idx) => Math.max(0, idx - 1));
  };

  return (
    <section id="questionSection" className="animate-page-enter mt-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            <HoverText text="A tiny heart-to-heart" />
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold italic text-[#6a2c48] sm:text-4xl">
            <HoverText text="Some Little Questions? 💞" variant="display" />
          </h2>
        </div>

        <span className="text-sm font-semibold text-[#b8295c] tabular-nums">
          <HoverText
            text={`Question ${currentIdx + 1} of ${QUESTIONS.length} · ${answeredCount} answered 💗`}
          />
        </span>
      </div>

      <div className="mx-auto max-w-2xl rounded-[30px] border border-[#f5d5e1] bg-white/92 p-6 shadow-[0_18px_48px_rgba(184,72,117,0.1)] sm:p-9">
        {/* Progress bar & step dots */}
        <div className="mb-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#8e536d]">
              <HoverText text="Pick the sweet answer to keep Bubu & Dudu happy! 💗" />
            </p>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[#fce7ef]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#f08bb0] to-[#c93b6b] transition-all duration-500 ease-out"
              style={{width: `${Math.max(8, pct)}%`}}
            />
          </div>

          <div className="mt-3 flex items-center justify-center gap-2">
            {QUESTIONS.map((q, idx) => {
              const isDone = Boolean(answers[q.id]);
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    if (isDone || idx <= currentIdx) {
                      clearAutoTimer();
                      setCurrentIdx(idx);
                    }
                  }}
                  aria-label={`Go to question ${idx + 1}`}
                  className={`h-2.5 rounded-full transition-all duration-300 ${
                    isCurrent
                      ? 'w-7 bg-[#c93b6b]'
                      : isDone
                        ? 'w-2.5 cursor-pointer bg-[#eb92b3] hover:bg-[#c93b6b]'
                        : 'w-2.5 bg-[#f4d7e2]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Single Active Question Card with Mood-Reactive Bubu & Dudu */}
        <div
          key={currentQuestion.id}
          className={`animate-page-enter rounded-[24px] border p-6 text-center shadow-[0_8px_24px_rgba(184,72,117,0.06)] transition-colors duration-300 sm:p-8 ${
            bearMood === 'angry'
              ? 'border-[#f09db2] bg-gradient-to-b from-[#fff5f7] to-[#ffe6ec]'
              : bearMood === 'happy'
                ? 'border-[#eb9fc0] bg-gradient-to-b from-[#fffdfd] to-[#ffeef5]'
                : 'border-[#f5d3e1] bg-gradient-to-b from-[#fffdfd] to-[#fff6fa]'
          }`}
        >
          <div className="mb-4 flex justify-center">
            <BubuDuduDuo size="md" mood={bearMood} />
          </div>

          <p className="font-display text-2xl font-bold text-[#5e2942] sm:text-3xl">
            <HoverText text={currentQuestion.prompt} variant="display" />
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => handleChoose('Yes')}
              className={`cursor-pointer rounded-full border px-7 py-3 text-sm font-semibold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] ${
                chosen === 'Yes'
                  ? 'scale-105 border-[#c93b6b] bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-[0_8px_22px_rgba(201,59,107,0.3)]'
                  : 'border-[#f3ccdb] bg-[#fff2f7] text-[#8d3a5c] hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#ffe5ef]'
              }`}
            >
              <HoverText
                text={currentQuestion.yesLabel}
                variant={chosen === 'Yes' ? 'onAccent' : 'default'}
              />
            </button>

            <button
              type="button"
              onClick={() => handleChoose('No')}
              className={`cursor-pointer rounded-full border px-7 py-3 text-sm font-semibold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] ${
                chosen === 'No'
                  ? 'scale-105 border-[#b93855] bg-[#d14766] text-white shadow-[0_8px_22px_rgba(185,56,85,0.28)]'
                  : 'border-[#f3ccdb] bg-[#fff2f7] text-[#8d3a5c] hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#ffe5ef]'
              }`}
            >
              <HoverText
                text={currentQuestion.noLabel}
                variant={chosen === 'No' ? 'onAccent' : 'default'}
              />
            </button>
          </div>

          {reply ? (
            <div
              className={`animate-pop-in mt-6 rounded-2xl border px-4 py-3 ${
                chosen === 'No'
                  ? 'border-[#f0a5b8] bg-[#fff0f4]'
                  : 'border-[#f5d5e1] bg-white/90'
              }`}
            >
              <p
                className={`text-base font-medium ${
                  chosen === 'No' ? 'text-[#b52748]' : 'text-[#b8295c]'
                }`}
              >
                <HoverText text={reply} />
              </p>
            </div>
          ) : null}
        </div>

        {/* Navigation Controls */}
        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handlePrevious}
            disabled={currentIdx === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#8d3a5c] transition-all hover:bg-[#fff5f9] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <HoverText text="Previous" />
          </button>

          {chosen ? (
            <button
              type="button"
              onClick={advanceStep}
              className="animate-pop-in inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(201,59,107,0.25)] transition-transform hover:-translate-y-0.5"
            >
              <HoverText
                text={
                  chosen === 'No'
                    ? currentIdx < QUESTIONS.length - 1
                      ? 'Skip anyway'
                      : 'Continue anyway'
                    : currentIdx < QUESTIONS.length - 1
                      ? 'Next question'
                      : 'Continue to surprise'
                }
                variant="onAccent"
              />
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="text-xs text-[#ad778e]">
              <HoverText text="Pick an option to continue ✨" />
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

interface FingerprintSectionProps {
  allQuestionsAnswered: boolean;
  unlocked: boolean;
  onComplete: () => void;
}

export function FingerprintSection({
  allQuestionsAnswered,
  unlocked,
  onComplete,
}: FingerprintSectionProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(unlocked ? 100 : 0);
  const [hint, setHint] = useState(
    unlocked ? 'Secret unlocked! ✨' : 'Keep holding for 2 seconds ✨',
  );
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    if (unlocked) {
      setProgress(100);
      setHint('Secret unlocked! ✨');
    } else {
      setProgress(0);
      setHint('Keep holding for 2 seconds ✨');
    }
  }, [unlocked]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startHold = () => {
    if (unlocked || !allQuestionsAnswered) return;
    setHolding(true);
    setHint('Keep holding... 💗');
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(100, (elapsed / 2000) * 100);
      setProgress(pct);
      if (pct >= 100) {
        setHolding(false);
        setHint('Secret unlocked! ✨');
        onComplete();
      } else {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const stopHold = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!unlocked) {
      setHolding(false);
      setProgress(0);
      if (allQuestionsAnswered) {
        setHint('Try again — hold for 2 seconds ✨');
      }
    }
  };

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  return (
    <section id="fingerprintSection" className="animate-page-enter mt-6">
      <div className="mb-5">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
          <HoverText text="A secret from my heart" />
        </p>
        <h2 className="mt-1 font-display text-3xl font-bold italic text-[#6a2c48] sm:text-4xl">
          <HoverText text="Touch the Magic Fingerprint 🫶" variant="display" />
        </h2>
      </div>

      <div className="mx-auto max-w-2xl rounded-[30px] border border-[#f5d5e1] bg-white/92 px-6 py-10 text-center shadow-[0_18px_48px_rgba(184,72,117,0.1)] transition-all duration-300 hover:border-[#ebafc6] hover:shadow-[0_20px_50px_rgba(184,72,117,0.14)]">
        <p className="text-base text-[#7c485f]">
          <HoverText text="Press and hold the fingerprint for a little secret..." />
        </p>

        <div className="relative mx-auto mt-6 inline-grid place-items-center">
          <svg
            className="pointer-events-none h-36 w-36 -rotate-90"
            viewBox="0 0 136 136"
            aria-hidden="true"
          >
            <circle
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke="#fae1eb"
              strokeWidth="5"
            />
            <circle
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke="#c93b6b"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-75"
            />
          </svg>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              startHold();
            }}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            disabled={!allQuestionsAnswered && !unlocked}
            aria-label="Press and hold fingerprint"
            className={`absolute grid h-24 w-24 touch-none cursor-pointer place-items-center rounded-full border-2 border-[#f1b4cc] bg-gradient-to-b from-white via-[#ffeaf2] to-[#f8c4d8] text-[#b8295c] shadow-[0_10px_28px_rgba(201,59,107,0.25)] select-none transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c93b6b] ${
              holding
                ? 'scale-95 ring-8 ring-[#fbd9e6] shadow-[0_0_36px_rgba(201,59,107,0.45)]'
                : 'hover:scale-105 hover:shadow-[0_14px_34px_rgba(201,59,107,0.32)]'
            } ${!allQuestionsAnswered && !unlocked ? 'cursor-not-allowed opacity-60' : ''}`}
          >
            <Fingerprint className="h-11 w-11 stroke-[1.7]" />
          </button>
        </div>

        <p className="mt-4 text-sm font-medium text-[#9f657e]">
          <HoverText text={hint} />
        </p>

        <p className="mt-2 text-xs text-[#ad778e]">
          <HoverText
            text={
              allQuestionsAnswered
                ? 'All questions answered! Press and hold to reveal your surprise. 💞'
                : 'Answer all the little questions to unlock this surprise. 🌸'
            }
          />
        </p>

        {unlocked ? (
          <div className="animate-pop-in mx-auto mt-6 inline-flex items-center gap-2 rounded-2xl border border-[#f4c6d7] bg-gradient-to-r from-[#fff0f6] via-[#ffe6ef] to-[#fff0f6] px-6 py-4 shadow-[0_8px_24px_rgba(201,59,107,0.12)]">
            <Sparkles className="h-5 w-5 text-[#c93b6b]" />
            <span className="font-display text-3xl font-bold tracking-wide text-[#b8295c] sm:text-4xl">
              <HoverText text="I LOVE YOU LOKKI 💗" variant="display" />
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
