import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, Fingerprint, Sparkles} from 'lucide-react';
import {DEFAULT_QUESTIONS, QuestionItem} from '../utils/adminAuth';
import {BearMood, BubuDuduDuo} from './BubuDudu';
import {HoverText} from './HoverText';
import {QrRevealLayer} from './QrRevealLayer';

export type {QuestionItem};

interface QuestionSectionProps {
  questions?: QuestionItem[];
  answers: Record<number, 'Yes' | 'No'>;
  onAnswer: (questionId: number, choice: 'Yes' | 'No') => void;
  onFinishQuestions: () => void;
}

export function QuestionSection({
  questions = DEFAULT_QUESTIONS,
  answers,
  onAnswer,
  onFinishQuestions,
}: QuestionSectionProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const safeIdx = Math.min(currentIdx, Math.max(0, questions.length - 1));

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

  const currentQuestion = questions[safeIdx];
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
  const pct = ((safeIdx + (chosen ? 1 : 0)) / questions.length) * 100;

  const advanceStep = () => {
    clearAutoTimer();
    if (safeIdx < questions.length - 1) {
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
        if (safeIdx < questions.length - 1) {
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
    <section
      id="questionSection"
      className="animate-page-enter flex w-full flex-1 flex-col pt-1 pb-2"
    >
      <div className="mb-3 flex shrink-0 flex-wrap items-end justify-between gap-2 sm:mb-4">
        <div>
          <p className="text-[clamp(10px,1.5dvh,12px)] font-semibold tracking-[0.2em] text-[#b45b81] uppercase">
            <HoverText text="A tiny heart-to-heart" />
          </p>
          <h2 className="font-display text-[clamp(22px,4dvh,38px)] leading-tight font-bold italic text-[#6a2c48]">
            <HoverText text="Some Little Questions? 💞" variant="display" />
          </h2>
        </div>

        <span className="text-[clamp(11px,1.8dvh,14px)] font-semibold text-[#b8295c] tabular-nums">
          <HoverText
            text={`Question ${safeIdx + 1} of ${questions.length} · ${answeredCount} answered 💗`}
          />
        </span>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-between gap-4 rounded-[24px] border border-[#f5d5e1] bg-white/92 p-4 shadow-[0_18px_48px_rgba(184,72,117,0.1)] sm:gap-5 sm:rounded-[30px] sm:p-7">
        {/* Progress bar & step dots */}
        <div className="shrink-0">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-[clamp(11px,1.7dvh,13px)] font-medium text-[#8e536d]">
              <HoverText text="Pick the sweet answer to keep Bubu & Dudu happy! 💗" />
            </p>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[#fce7ef]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#f08bb0] to-[#c93b6b] transition-all duration-500 ease-out"
              style={{width: `${Math.max(8, pct)}%`}}
            />
          </div>

          <div className="mt-2 flex items-center justify-center gap-2">
            {questions.map((q, idx) => {
              const isDone = Boolean(answers[q.id]);
              const isCurrent = idx === safeIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    if (isDone || idx <= safeIdx) {
                      clearAutoTimer();
                      setCurrentIdx(idx);
                    }
                  }}
                  aria-label={`Go to question ${idx + 1}`}
                  className={`h-2 rounded-full transition-all duration-300 sm:h-2.5 ${
                    isCurrent
                      ? 'w-7 bg-[#c93b6b]'
                      : isDone
                        ? 'w-2 cursor-pointer bg-[#eb92b3] hover:bg-[#c93b6b] sm:w-2.5'
                        : 'w-2 bg-[#f4d7e2] sm:w-2.5'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Single Active Question Card filling full middle space */}
        <div
          key={currentQuestion.id}
          className={`animate-page-enter flex flex-1 flex-col items-center justify-center gap-4 rounded-[22px] border px-4 py-6 text-center shadow-[0_8px_24px_rgba(184,72,117,0.06)] transition-colors duration-300 sm:gap-5 sm:rounded-[26px] sm:px-8 sm:py-8 ${
            bearMood === 'angry'
              ? 'border-[#f09db2] bg-gradient-to-b from-[#fff5f7] to-[#ffe6ec]'
              : bearMood === 'happy'
                ? 'border-[#eb9fc0] bg-gradient-to-b from-[#fffdfd] to-[#ffeef5]'
                : 'border-[#f5d3e1] bg-gradient-to-b from-[#fffdfd] to-[#fff6fa]'
          }`}
        >
          <div className="fit-bears-scale flex justify-center">
            <BubuDuduDuo size="md" mood={bearMood} />
          </div>

          <p className="max-w-xl font-display text-[clamp(20px,3.8dvh,34px)] leading-snug font-bold text-[#5e2942] [text-wrap:balance]">
            <HoverText text={currentQuestion.prompt} variant="display" />
          </p>

          <div className="grid w-full max-w-lg grid-cols-2 items-stretch gap-2.5 sm:gap-4">
            <button
              type="button"
              onClick={() => handleChoose('No')}
              className={`flex min-w-0 cursor-pointer items-center justify-center rounded-full border px-3 py-2.5 text-center text-[clamp(12px,3.3vw,16px)] leading-tight font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:px-6 sm:py-3.5 ${
                chosen === 'No'
                  ? 'scale-[1.03] border-[#b93855] bg-[#d14766] text-white shadow-[0_8px_22px_rgba(185,56,85,0.28)]'
                  : 'border-[#f3ccdb] bg-[#fff2f7] text-[#8d3a5c] hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#ffe5ef]'
              }`}
            >
              <HoverText
                text={currentQuestion.noLabel}
                variant={chosen === 'No' ? 'onAccent' : 'default'}
              />
            </button>

            <button
              type="button"
              onClick={() => handleChoose('Yes')}
              className={`flex min-w-0 cursor-pointer items-center justify-center rounded-full border px-3 py-2.5 text-center text-[clamp(12px,3.3vw,16px)] leading-tight font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] sm:px-6 sm:py-3.5 ${
                chosen === 'Yes'
                  ? 'scale-[1.03] border-[#c93b6b] bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-[0_8px_22px_rgba(201,59,107,0.3)]'
                  : 'border-[#f3ccdb] bg-[#fff2f7] text-[#8d3a5c] hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#ffe5ef]'
              }`}
            >
              <HoverText
                text={currentQuestion.yesLabel}
                variant={chosen === 'Yes' ? 'onAccent' : 'default'}
              />
            </button>
          </div>

          {reply ? (
            <div
              className={`animate-pop-in w-full max-w-lg rounded-2xl border px-4 py-2.5 ${
                chosen === 'No'
                  ? 'border-[#f0a5b8] bg-[#fff0f4]'
                  : 'border-[#f5d5e1] bg-white/90'
              }`}
            >
              <p
                className={`text-[clamp(13px,2.1dvh,16px)] leading-snug font-medium ${
                  chosen === 'No' ? 'text-[#b52748]' : 'text-[#b8295c]'
                }`}
              >
                <HoverText text={reply} />
              </p>
            </div>
          ) : null}
        </div>

        {/* Navigation Controls */}
        <div className="flex shrink-0 items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handlePrevious}
            disabled={safeIdx === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-[clamp(11px,1.8dvh,13px)] font-semibold text-[#8d3a5c] transition-all hover:bg-[#fff5f9] disabled:cursor-not-allowed disabled:opacity-40 sm:px-5 sm:py-2.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <HoverText text="Previous" />
          </button>

          {chosen ? (
            <button
              type="button"
              onClick={advanceStep}
              className="animate-pop-in inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2 text-[clamp(11px,1.8dvh,13px)] font-semibold text-white shadow-[0_6px_16px_rgba(201,59,107,0.25)] transition-transform hover:-translate-y-0.5 sm:px-6 sm:py-2.5"
            >
              <HoverText
                text={
                  chosen === 'No'
                    ? safeIdx < questions.length - 1
                      ? 'Skip anyway'
                      : 'Continue anyway'
                    : safeIdx < questions.length - 1
                      ? 'Next question'
                      : 'Continue to surprise'
                }
                variant="onAccent"
              />
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="text-[clamp(11px,1.8dvh,13px)] text-[#ad778e]">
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
  const [hint, setHint] = useState(
    unlocked ? 'Secret unlocked! ✨' : 'Keep holding for 2 seconds ✨',
  );
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const ringRef = useRef<SVGCircleElement | null>(null);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    if (ringRef.current) {
      ringRef.current.style.strokeDashoffset = unlocked
        ? '0'
        : String(circumference);
    }
    if (unlocked) {
      setHint('Secret unlocked! ✨');
    } else {
      setHint('Keep holding for 2 seconds ✨');
    }
  }, [unlocked, circumference]);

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
      if (ringRef.current) {
        ringRef.current.style.strokeDashoffset = String(
          circumference - (pct / 100) * circumference,
        );
      }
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
      if (ringRef.current) {
        ringRef.current.style.strokeDashoffset = String(circumference);
      }
      if (allQuestionsAnswered) {
        setHint('Try again — hold for 2 seconds ✨');
      }
    }
  };

  return (
    <section
      id="fingerprintSection"
      className="animate-page-enter flex w-full flex-1 flex-col pt-1 pb-2"
    >
      <div className="mb-3 shrink-0 sm:mb-4">
        <p className="text-[clamp(10px,1.5dvh,12px)] font-semibold tracking-[0.2em] text-[#b45b81] uppercase">
          <HoverText text="A secret from my heart" />
        </p>
        <h2 className="mt-0.5 font-display text-[clamp(22px,4dvh,38px)] leading-tight font-bold italic text-[#6a2c48]">
          <HoverText text="Touch the Magic Fingerprint 🫶" variant="display" />
        </h2>
      </div>

      <div className="mx-auto my-auto flex w-full max-w-md flex-col items-center gap-3.5 sm:max-w-lg sm:gap-4">
        <div className="flex w-full flex-col items-center justify-center gap-4 rounded-[24px] border border-[#f5d5e1] bg-white/95 px-5 py-6 text-center shadow-[0_14px_38px_rgba(184,72,117,0.1)] sm:gap-5 sm:rounded-[28px] sm:px-8 sm:py-7">
        <p className="max-w-sm text-[clamp(13px,2dvh,16px)] leading-relaxed font-medium text-[#7c485f]">
          <HoverText text="Press and hold the fingerprint for a little secret..." />
        </p>

        <div className="relative z-40 mx-auto inline-grid place-items-center">
          <svg
            className="pointer-events-none h-[clamp(112px,18dvh,148px)] w-[clamp(112px,18dvh,148px)] -rotate-90"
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
              ref={ringRef}
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke="#c93b6b"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={unlocked ? 0 : circumference}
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
            className={`absolute grid h-[clamp(80px,13dvh,104px)] w-[clamp(80px,13dvh,104px)] touch-none cursor-pointer place-items-center rounded-full border-2 border-[#f1b4cc] bg-gradient-to-b from-white via-[#ffeaf2] to-[#f8c4d8] text-[#b8295c] shadow-[0_10px_26px_rgba(201,59,107,0.24)] select-none transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c93b6b] ${
              holding
                ? 'scale-95 ring-6 ring-[#fbd9e6] shadow-[0_0_32px_rgba(201,59,107,0.45)]'
                : 'hover:scale-105 hover:shadow-[0_12px_30px_rgba(201,59,107,0.32)]'
            } ${!allQuestionsAnswered && !unlocked ? 'cursor-not-allowed opacity-60' : ''}`}
          >
            <Fingerprint className="h-[clamp(36px,5.6dvh,46px)] w-[clamp(36px,5.6dvh,46px)] stroke-[1.7]" />
          </button>
        </div>

        <div className="space-y-1">
          <p className="text-[clamp(13px,2dvh,16px)] font-semibold text-[#9f657e]">
            <HoverText text={hint} />
          </p>

          <p className="mx-auto max-w-sm text-[clamp(11px,1.7dvh,13px)] leading-snug text-[#ad778e]">
            <HoverText
              text={
                allQuestionsAnswered
                  ? 'All questions answered! Press and hold to reveal your surprise. 💞'
                  : 'Answer all the little questions to unlock this surprise. 🌸'
              }
            />
          </p>
        </div>

        {unlocked ? (
          <div className="animate-pop-in mx-auto inline-flex items-center gap-2 rounded-2xl border border-[#f4c6d7] bg-gradient-to-r from-[#fff0f6] via-[#ffe6ef] to-[#fff0f6] px-5 py-3 shadow-[0_8px_24px_rgba(201,59,107,0.12)]">
            <Sparkles className="h-4 w-4 text-[#c93b6b]" />
            <span className="font-display text-2xl font-bold tracking-wide text-[#b8295c] sm:text-3xl">
              <HoverText text="I LOVE YOU LOKKI 💗" variant="display" />
            </span>
          </div>
        ) : null}
        </div>

        <QrRevealLayer />
      </div>
    </section>
  );
}
