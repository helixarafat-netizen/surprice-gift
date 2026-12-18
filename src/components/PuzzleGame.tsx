import {useCallback, useEffect, useRef, useState} from 'react';
import {Eye, Hash, RotateCcw, Trophy} from 'lucide-react';
import {BubuDuduDuo} from './BubuDudu';

type GridSize = 3 | 4;

const BEST_MOVES_KEY_PREFIX = 'sweetheartPuzzleBest_';

function formatTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function createSolvedBoard(size: GridSize): number[] {
  return Array.from({length: size * size}, (_, i) => i);
}

function isBoardSolved(board: number[]): boolean {
  return board.every((val, idx) => val === idx);
}

function getAdjacentIndices(emptyIdx: number, size: GridSize): number[] {
  const row = Math.floor(emptyIdx / size);
  const col = emptyIdx % size;
  const neighbors: number[] = [];
  if (row > 0) neighbors.push(emptyIdx - size);
  if (row < size - 1) neighbors.push(emptyIdx + size);
  if (col > 0) neighbors.push(emptyIdx - 1);
  if (col < size - 1) neighbors.push(emptyIdx + 1);
  return neighbors;
}

function createShuffledBoard(size: GridSize): number[] {
  const board = createSolvedBoard(size);
  const blankVal = size * size - 1;
  let blankIdx = blankVal;
  let prevIdx = -1;
  const steps = size === 3 ? 90 : 160;

  for (let i = 0; i < steps; i++) {
    const candidates = getAdjacentIndices(blankIdx, size).filter(
      (idx) => idx !== prevIdx,
    );
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    [board[blankIdx], board[pick]] = [board[pick], board[blankIdx]];
    prevIdx = blankIdx;
    blankIdx = pick;
  }

  if (isBoardSolved(board)) {
    const neighbors = getAdjacentIndices(blankIdx, size);
    const pick = neighbors[0];
    [board[blankIdx], board[pick]] = [board[pick], board[blankIdx]];
  }

  return board;
}

function PuzzleArtworkDefs() {
  return (
    <defs>
      <linearGradient id="pzBg" x1="0" y1="0" x2="300" y2="300" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffdbe8" />
        <stop offset="50%" stopColor="#fff3f8" />
        <stop offset="100%" stopColor="#fde1d9" />
      </linearGradient>
      <radialGradient id="pzGlow" cx="150" cy="145" r="130" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#ffd4e4" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

function PuzzleArtworkContents() {
  return (
    <>
      <rect x="0" y="0" width="300" height="300" fill="url(#pzBg)" />
      <circle cx="150" cy="145" r="130" fill="url(#pzGlow)" />

      {/* Big soft decorative heart backdrop */}
      <path
        d="M150 245 C150 245 48 182 48 112 C48 75 77 48 110 48 C129 48 143 58 150 72 C157 58 171 48 190 48 C223 48 252 75 252 112 C252 182 150 245 150 245 Z"
        fill="#ffc7dc"
        opacity="0.55"
      />

      {/* Stars & hearts */}
      <circle cx="44" cy="48" r="5" fill="#f79ec0" />
      <circle cx="256" cy="54" r="6" fill="#f4b19c" />
      <circle cx="52" cy="248" r="6" fill="#f4b19c" />
      <circle cx="246" cy="245" r="5" fill="#f79ec0" />
      <path
        d="M150 64 C150 64 134 52 134 42 C134 36 139 32 144 32 C147 32 149 34 150 37 C151 34 153 32 156 32 C161 32 166 36 166 42 C166 52 150 64 150 64 Z"
        fill="#e85185"
      />

      {/* Bubu (Left Bear) */}
      <g transform="translate(36, 98)">
        <circle cx="28" cy="24" r="13" fill="#FFFDFD" stroke="#5E3A47" strokeWidth="3" />
        <circle cx="28" cy="24" r="7" fill="#F9B4CB" />
        <circle cx="78" cy="24" r="13" fill="#FFFDFD" stroke="#5E3A47" strokeWidth="3" />
        <circle cx="78" cy="24" r="7" fill="#F9B4CB" />
        {/* Pink bow */}
        <path d="M72 13 C67 8, 64 14, 70 17 C65 20, 69 25, 74 19" fill="#EF6C9B" stroke="#5E3A47" strokeWidth="2" />
        <ellipse cx="53" cy="84" rx="28" ry="23" fill="#FFFDFD" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="38" cy="105" rx="10" ry="7" fill="#FFFDFD" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="68" cy="105" rx="10" ry="7" fill="#FFFDFD" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="22" cy="77" rx="10" ry="7" transform="rotate(-25 22 77)" fill="#FFFDFD" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="83" cy="77" rx="10" ry="7" transform="rotate(25 83 77)" fill="#FFFDFD" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="53" cy="48" rx="34" ry="27" fill="#FFFDFD" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="32" cy="53" rx="6.5" ry="4" fill="#FFA4C2" />
        <ellipse cx="74" cy="53" rx="6.5" ry="4" fill="#FFA4C2" />
        <path d="M35 46 Q41 39 47 46" stroke="#3B232D" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M59 46 Q65 39 71 46" stroke="#3B232D" strokeWidth="3" strokeLinecap="round" fill="none" />
        <ellipse cx="53" cy="51" rx="3" ry="2" fill="#5E3A47" />
        <path d="M47 56 Q53 63 59 56" stroke="#5E3A47" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      </g>

      {/* Dudu (Right Bear) */}
      <g transform="translate(158, 98)">
        <circle cx="28" cy="24" r="13" fill="#B98463" stroke="#5E3A47" strokeWidth="3" />
        <circle cx="28" cy="24" r="7" fill="#E6BE9E" />
        <circle cx="78" cy="24" r="13" fill="#B98463" stroke="#5E3A47" strokeWidth="3" />
        <circle cx="78" cy="24" r="7" fill="#E6BE9E" />
        <ellipse cx="53" cy="84" rx="28" ry="23" fill="#B98463" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="53" cy="87" rx="16" ry="13" fill="#ECD4BE" />
        <ellipse cx="38" cy="105" rx="10" ry="7" fill="#B98463" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="68" cy="105" rx="10" ry="7" fill="#B98463" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="22" cy="77" rx="10" ry="7" transform="rotate(-25 22 77)" fill="#B98463" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="83" cy="77" rx="10" ry="7" transform="rotate(25 83 77)" fill="#B98463" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="53" cy="48" rx="34" ry="27" fill="#B98463" stroke="#5E3A47" strokeWidth="3" />
        <ellipse cx="53" cy="54" rx="13" ry="9" fill="#ECD4BE" />
        <ellipse cx="31" cy="53" rx="6.5" ry="4" fill="#FF9BBA" />
        <ellipse cx="75" cy="53" rx="6.5" ry="4" fill="#FF9BBA" />
        <path d="M35 46 Q41 39 47 46" stroke="#3B232D" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M59 46 Q65 39 71 46" stroke="#3B232D" strokeWidth="3" strokeLinecap="round" fill="none" />
        <ellipse cx="53" cy="51" rx="3" ry="2" fill="#4A2E38" />
        <path d="M47 56 Q53 63 59 56" stroke="#4A2E38" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      </g>

      {/* Center shared heart */}
      <path
        d="M150 206 C150 206 130 192 130 180 C130 173 135.5 168 141.5 168 C145.5 168 148.5 170.5 150 174 C151.5 170.5 154.5 168 158.5 168 C164.5 168 170 173 170 180 C170 192 150 206 150 206 Z"
        fill="#E85185"
        stroke="#5E3A47"
        strokeWidth="2.5"
      />

      {/* Bottom caption ribbon */}
      <text
        x="150"
        y="272"
        textAnchor="middle"
        fill="#8E355B"
        fontSize="17"
        fontWeight="700"
        fontFamily="Georgia, serif"
      >
        Bubu &amp; Dudu ♡
      </text>
    </>
  );
}

export function PuzzleGame() {
  const [gridSize, setGridSize] = useState<GridSize>(3);
  const [board, setBoard] = useState<number[]>(() => createShuffledBoard(3));
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [solved, setSolved] = useState(false);
  const [showNumbers, setShowNumbers] = useState(true);
  const [peeking, setPeeking] = useState(false);
  const [bestMoves, setBestMoves] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(`${BEST_MOVES_KEY_PREFIX}3`);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  });

  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
          void audioCtxRef.current.suspend();
        }
      }
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const playPop = useCallback((freq = 480) => {
    try {
      if (!audioCtxRef.current) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as {webkitAudioContext: typeof AudioContext})
            .webkitAudioContext;
        if (!Ctor) return;
        audioCtxRef.current = new Ctor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch {
      // Optional audio
    }
  }, []);

  useEffect(() => {
    if (solved || moves === 0) return;
    const timer = window.setInterval(() => {
      setElapsed((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [solved, moves]);

  const startPuzzle = useCallback((nextSize: GridSize) => {
    setGridSize(nextSize);
    setBoard(createShuffledBoard(nextSize));
    setMoves(0);
    setElapsed(0);
    setSolved(false);
    setPeeking(false);
    try {
      const raw = localStorage.getItem(`${BEST_MOVES_KEY_PREFIX}${nextSize}`);
      const parsed = raw ? Number(raw) : NaN;
      setBestMoves(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
    } catch {
      setBestMoves(null);
    }
  }, []);

  const handleTileSlide = useCallback(
    (tileIndex: number) => {
      if (solved || peeking) return;
      const blankVal = gridSize * gridSize - 1;
      const blankIdx = board.indexOf(blankVal);
      const adjacent = getAdjacentIndices(blankIdx, gridSize);
      if (!adjacent.includes(tileIndex)) return;

      const next = [...board];
      [next[blankIdx], next[tileIndex]] = [next[tileIndex], next[blankIdx]];
      const nextMoves = moves + 1;
      setBoard(next);
      setMoves(nextMoves);

      if (isBoardSolved(next)) {
        setSolved(true);
        playPop(660);
        setBestMoves((prev) => {
          if (prev === null || nextMoves < prev) {
            try {
              localStorage.setItem(
                `${BEST_MOVES_KEY_PREFIX}${gridSize}`,
                String(nextMoves),
              );
            } catch {
              // Ignore storage error
            }
            return nextMoves;
          }
          return prev;
        });
      } else {
        playPop(440);
      }
    },
    [board, gridSize, moves, peeking, playPop, solved],
  );

  // Keyboard arrow key support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (solved || peeking) return;
      const blankVal = gridSize * gridSize - 1;
      const blankIdx = board.indexOf(blankVal);
      const row = Math.floor(blankIdx / gridSize);
      const col = blankIdx % gridSize;
      let targetIdx = -1;

      if (e.key === 'ArrowUp' && row < gridSize - 1) targetIdx = blankIdx + gridSize;
      else if (e.key === 'ArrowDown' && row > 0) targetIdx = blankIdx - gridSize;
      else if (e.key === 'ArrowLeft' && col < gridSize - 1) targetIdx = blankIdx + 1;
      else if (e.key === 'ArrowRight' && col > 0) targetIdx = blankIdx - 1;

      if (targetIdx >= 0) {
        e.preventDefault();
        handleTileSlide(targetIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [board, gridSize, handleTileSlide, peeking, solved]);

  const blankVal = gridSize * gridSize - 1;
  const cellSpan = 300 / gridSize;

  return (
    <section id="puzzleGameSection" className="mt-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            Sliding Picture Puzzle
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold italic text-[#6a2c48] sm:text-4xl">
            Bubu &amp; Dudu Puzzle 🧩
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-[#f2c8d8] bg-white p-1">
            <button
              type="button"
              onClick={() => startPuzzle(3)}
              className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                gridSize === 3
                  ? 'bg-[#c93b6b] text-white'
                  : 'text-[#7d3655] hover:text-[#b8295c]'
              }`}
            >
              3×3 Easy
            </button>
            <button
              type="button"
              onClick={() => startPuzzle(4)}
              className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                gridSize === 4
                  ? 'bg-[#c93b6b] text-white'
                  : 'text-[#7d3655] hover:text-[#b8295c]'
              }`}
            >
              4×4 Hard
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowNumbers((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
              showNumbers
                ? 'border-[#df6798] bg-[#fff2f7] text-[#b8295c]'
                : 'border-[#f2c8d8] bg-white text-[#7d3655]'
            }`}
          >
            <Hash className="h-3.5 w-3.5" />
            <span>Numbers</span>
          </button>

          <button
            type="button"
            onClick={() => setPeeking((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
              peeking
                ? 'border-[#df6798] bg-[#fff2f7] text-[#b8295c]'
                : 'border-[#f2c8d8] bg-white text-[#7d3655]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{peeking ? 'Hide Hint' : 'Peek'}</span>
          </button>

          <button
            type="button"
            onClick={() => startPuzzle(gridSize)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 py-2 text-xs font-semibold text-[#7d3655] transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Shuffle</span>
          </button>
        </div>
      </div>

      <div className="rounded-[28px] border border-[#f5d5e1] bg-white/95 p-4 shadow-[0_14px_40px_rgba(184,72,117,0.09)] sm:p-6">
        {/* Puzzle HUD */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f6dce6] bg-[#fff7fa] px-4 py-3 text-sm">
          <div className="flex items-center gap-6">
            <div>
              <span className="text-xs text-[#9c657d]">Moves</span>
              <p className="font-bold text-[#6a2c48] tabular-nums">{moves}</p>
            </div>
            <div>
              <span className="text-xs text-[#9c657d]">Time</span>
              <p className="font-bold text-[#6a2c48] tabular-nums">
                {formatTime(elapsed)}
              </p>
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-xs text-[#9c657d]">
                <Trophy className="h-3 w-3 text-[#c93b6b]" />
                Best Moves
              </span>
              <p className="font-bold text-[#6a2c48] tabular-nums">
                {bestMoves ?? '—'}
              </p>
            </div>
          </div>

          <span className="text-xs font-medium text-[#8e536d]">
            Tap a tile next to the gap to slide ✨
          </span>
        </div>

        {/* Puzzle Board */}
        <div className="relative mx-auto aspect-square w-full max-w-[420px] overflow-hidden rounded-[22px] border-2 border-[#f3c6d7] bg-[#fff5f9] p-2 shadow-inner">
          {peeking ? (
            <div className="animate-pop-in h-full w-full overflow-hidden rounded-2xl">
              <svg viewBox="0 0 300 300" className="h-full w-full">
                <PuzzleArtworkDefs />
                <PuzzleArtworkContents />
              </svg>
            </div>
          ) : (
            <div
              className="grid h-full w-full gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`,
              }}
            >
              {board.map((tileVal, idx) => {
                if (tileVal === blankVal) {
                  return (
                    <div
                      key={`blank-${idx}`}
                      aria-hidden="true"
                      className="rounded-xl border border-dashed border-[#eab4c9] bg-[#fff0f6]/60"
                    />
                  );
                }

                const origRow = Math.floor(tileVal / gridSize);
                const origCol = tileVal % gridSize;
                const blankIdx = board.indexOf(blankVal);
                const isMovable = getAdjacentIndices(blankIdx, gridSize).includes(idx);

                return (
                  <button
                    key={tileVal}
                    type="button"
                    onClick={() => handleTileSlide(idx)}
                    aria-label={`Slide tile ${tileVal + 1}`}
                    className={`relative overflow-hidden rounded-xl border bg-white transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] ${
                      isMovable
                        ? 'cursor-pointer border-[#e593b3] shadow-[0_4px_12px_rgba(184,72,117,0.14)] hover:scale-[1.03]'
                        : 'cursor-default border-[#f3d4e0]'
                    }`}
                  >
                    <svg
                      viewBox={`${origCol * cellSpan} ${origRow * cellSpan} ${cellSpan} ${cellSpan}`}
                      className="block h-full w-full"
                    >
                      <PuzzleArtworkDefs />
                      <PuzzleArtworkContents />
                    </svg>

                    {showNumbers ? (
                      <span className="absolute top-1.5 left-1.5 rounded-md bg-white/88 px-1.5 py-0.5 text-[11px] font-bold text-[#6a2c48] shadow-sm tabular-nums">
                        {tileVal + 1}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}

          {/* Victory Overlay */}
          {solved ? (
            <div className="animate-pop-in absolute inset-0 flex flex-col items-center justify-center bg-[#240f1b]/82 px-6 text-center backdrop-blur-sm">
              <BubuDuduDuo size="sm" mood="happy" />
              <h3 className="mt-3 font-display text-3xl font-bold italic text-white sm:text-4xl">
                Puzzle Solved! 🎉💗
              </h3>
              <p className="mt-2 text-sm font-medium text-[#ffdce9] tabular-nums">
                Completed in {moves} moves · {formatTime(elapsed)}
              </p>
              <button
                type="button"
                onClick={() => startPuzzle(gridSize)}
                className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(201,59,107,0.4)] transition-transform hover:-translate-y-0.5"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
