import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Lightbulb,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {BubuDuduDuo} from './BubuDudu';

type SagaPhase = 'TITLE' | 'PLAYING' | 'LEVEL_CLEAR' | 'GAME_OVER';
type TileSpecial = 'none' | 'row' | 'col' | 'wrapped' | 'bomb';

interface CandyTile {
  id: number;
  kind: number; // 0..5
  special: TileSpecial;
  x: number; // visual pixel x (center)
  y: number; // visual pixel y (center)
  scale: number;
}

interface Coord {
  r: number;
  c: number;
}

interface SugarParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
}

interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  width: number;
}

interface FloatScore {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const GRID_SIZE = 8;
const NUM_KINDS = 6;
const LOGICAL_SIZE = 464;
const PAD = 16;
const CELL = (LOGICAL_SIZE - PAD * 2) / GRID_SIZE; // 54
const BEST_CCS_SCORE_KEY = 'candyCrushSagaBestScore';
const BEST_CCS_LEVEL_KEY = 'candyCrushSagaBestLevel';

const SWEET_WORDS = ['Sweet!', 'Tasty!', 'Delicious!', 'Divine!', 'SUGAR CRUSH!'];

const CANDY_PALETTE = [
  {main: '#ef4444', light: '#fecaca', dark: '#991b1b', name: 'Red Heart'},
  {main: '#f97316', light: '#ffedd5', dark: '#9a3412', name: 'Orange Drop'},
  {main: '#eab308', light: '#fef9c3', dark: '#a16207', name: 'Lemon Star'},
  {main: '#22c55e', light: '#dcfce7', dark: '#166534', name: 'Apple Gum'},
  {main: '#38bdf8', light: '#e0f2fe', dark: '#0369a1', name: 'Berry Orb'},
  {main: '#a855f7', light: '#f3e8ff', dark: '#6b21a8', name: 'Grape Gem'},
];

function cellCenterPx(r: number, c: number) {
  return {
    x: PAD + c * CELL + CELL / 2,
    y: PAD + r * CELL + CELL / 2,
  };
}

function getLevelConfig(level: number) {
  const isJellyLevel = level % 2 === 0;
  const target =
    550 + (level - 1) * 300 + Math.floor((level - 1) * (level - 1) * 22);
  const moves = Math.max(14, 20 - Math.floor((level - 1) / 5));
  return {target, moves, isJellyLevel};
}

function keyOf(r: number, c: number) {
  return `${r},${c}`;
}

function parseKey(k: string): Coord {
  const [r, c] = k.split(',').map(Number);
  return {r, c};
}

function createInitialBoard(nextIdRef: {current: number}): (CandyTile | null)[][] {
  const board: (CandyTile | null)[][] = Array.from({length: GRID_SIZE}, () =>
    Array.from({length: GRID_SIZE}, () => null),
  );

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const forbidden = new Set<number>();
      if (
        c >= 2 &&
        board[r][c - 1]?.kind === board[r][c - 2]?.kind &&
        board[r][c - 1]
      ) {
        forbidden.add(board[r][c - 1]!.kind);
      }
      if (
        r >= 2 &&
        board[r - 1][c]?.kind === board[r - 2][c]?.kind &&
        board[r - 1][c]
      ) {
        forbidden.add(board[r - 1][c]!.kind);
      }
      const choices: number[] = [];
      for (let k = 0; k < NUM_KINDS; k++) {
        if (!forbidden.has(k)) choices.push(k);
      }
      const kind = choices[Math.floor(Math.random() * choices.length)];
      const pos = cellCenterPx(r, c);
      board[r][c] = {
        id: nextIdRef.current++,
        kind,
        special: 'none',
        x: pos.x,
        y: pos.y,
        scale: 1,
      };
    }
  }
  return board;
}

function createJellyGrid(level: number): boolean[][] {
  const jelly: boolean[][] = Array.from({length: GRID_SIZE}, () =>
    Array.from({length: GRID_SIZE}, () => false),
  );
  if (level % 2 !== 0) return jelly;

  const padCount = Math.min(24, 10 + level * 2);
  const candidates: Coord[] = [];
  for (let r = 1; r <= 6; r++) {
    for (let c = 1; c <= 6; c++) {
      candidates.push({r, c});
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (let i = 0; i < Math.min(padCount, candidates.length); i++) {
    jelly[candidates[i].r][candidates[i].c] = true;
  }
  return jelly;
}

interface MatchGroup {
  cells: Coord[];
  isHorizontal: boolean;
  kind: number;
}

function findMatchGroups(board: (CandyTile | null)[][]): MatchGroup[] {
  const groups: MatchGroup[] = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    let c = 0;
    while (c < GRID_SIZE) {
      const tile = board[r][c];
      if (!tile || tile.special === 'bomb') {
        c++;
        continue;
      }
      let end = c + 1;
      while (
        end < GRID_SIZE &&
        board[r][end] &&
        board[r][end]!.special !== 'bomb' &&
        board[r][end]!.kind === tile.kind
      ) {
        end++;
      }
      if (end - c >= 3) {
        const cells: Coord[] = [];
        for (let i = c; i < end; i++) cells.push({r, c: i});
        groups.push({cells, isHorizontal: true, kind: tile.kind});
      }
      c = end;
    }
  }

  for (let c = 0; c < GRID_SIZE; c++) {
    let r = 0;
    while (r < GRID_SIZE) {
      const tile = board[r][c];
      if (!tile || tile.special === 'bomb') {
        r++;
        continue;
      }
      let end = r + 1;
      while (
        end < GRID_SIZE &&
        board[end][c] &&
        board[end][c]!.special !== 'bomb' &&
        board[end][c]!.kind === tile.kind
      ) {
        end++;
      }
      if (end - r >= 3) {
        const cells: Coord[] = [];
        for (let i = r; i < end; i++) cells.push({r: i, c});
        groups.push({cells, isHorizontal: false, kind: tile.kind});
      }
      r = end;
    }
  }

  return groups;
}

function findPossibleMove(board: (CandyTile | null)[][]): [Coord, Coord] | null {
  const swapTest = (r1: number, c1: number, r2: number, c2: number) => {
    const a = board[r1][c1];
    const b = board[r2][c2];
    if (!a || !b) return false;
    if (a.special === 'bomb' || b.special === 'bomb') return true;
    if (a.kind === b.kind) return false;

    const copy = board.map((row) => [...row]);
    copy[r1][c1] = b;
    copy[r2][c2] = a;
    return findMatchGroups(copy).length > 0;
  };

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (c + 1 < GRID_SIZE && swapTest(r, c, r, c + 1)) {
        return [
          {r, c},
          {r, c: c + 1},
        ];
      }
      if (r + 1 < GRID_SIZE && swapTest(r, c, r + 1, c)) {
        return [
          {r, c},
          {r: r + 1, c},
        ];
      }
    }
  }
  return null;
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

export function SagaGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nextIdRef = useRef(1);

  const [phase, setPhase] = useState<SagaPhase>('TITLE');
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [levelStartScore, setLevelStartScore] = useState(0);
  const [movesLeft, setMovesLeft] = useState(() => getLevelConfig(1).moves);
  const [jellyRemaining, setJellyRemaining] = useState(0);
  const [bannerText, setBannerText] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_CCS_SCORE_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [bestLevel, setBestLevel] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_CCS_LEVEL_KEY));
      return Number.isFinite(saved) && saved > 1 ? saved : 1;
    } catch {
      return 1;
    }
  });

  // Live animation refs for 60fps canvas rendering
  const phaseRef = useRef<SagaPhase>('TITLE');
  const levelRef = useRef(1);
  const scoreRef = useRef(0);
  const levelStartScoreRef = useRef(0);
  const movesRef = useRef(getLevelConfig(1).moves);
  const boardRef = useRef<(CandyTile | null)[][]>(createInitialBoard(nextIdRef));
  const jellyRef = useRef<boolean[][]>(createJellyGrid(1));
  const selectedRef = useRef<Coord | null>(null);
  const hintPairRef = useRef<[Coord, Coord] | null>(null);
  const isBusyRef = useRef(false);
  const mutedRef = useRef(false);
  const runTokenRef = useRef(0);

  const particlesRef = useRef<SugarParticle[]>([]);
  const beamsRef = useRef<LaserBeam[]>([]);
  const floatsRef = useRef<FloatScore[]>([]);
  const pointerDownRef = useRef<{coord: Coord; x: number; y: number} | null>(
    null,
  );
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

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

  const levelCfg = useMemo(() => getLevelConfig(level), [level]);
  const levelScore = Math.max(0, score - levelStartScore);
  const progressPct = Math.min(
    100,
    Math.round((levelScore / levelCfg.target) * 100),
  );
  const starsEarned =
    levelScore >= levelCfg.target * 1.65
      ? 3
      : levelScore >= levelCfg.target * 1.25
        ? 2
        : levelScore >= levelCfg.target
          ? 1
          : 0;

  const playSound = useCallback(
    (freq: number, duration = 0.14, type: OscillatorType = 'triangle') => {
      if (mutedRef.current) return;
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

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(60, freq * 1.25),
          now + duration * 0.85,
        );
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration);
      } catch {
        // Optional sound
      }
    },
    [],
  );

  const updateBestRecords = useCallback(
    (nextTotalScore: number, reachedLevel: number) => {
      if (nextTotalScore > bestScore) {
        setBestScore(nextTotalScore);
        try {
          localStorage.setItem(BEST_CCS_SCORE_KEY, String(nextTotalScore));
        } catch {
          // Ignore storage error
        }
      }
      if (reachedLevel > bestLevel) {
        setBestLevel(reachedLevel);
        try {
          localStorage.setItem(BEST_CCS_LEVEL_KEY, String(reachedLevel));
        } catch {
          // Ignore storage error
        }
      }
    },
    [bestLevel, bestScore],
  );

  const ensureValidBoard = useCallback((b: (CandyTile | null)[][]) => {
    if (findPossibleMove(b)) return b;
    let fresh = createInitialBoard(nextIdRef);
    let tries = 0;
    while (!findPossibleMove(fresh) && tries < 8) {
      fresh = createInitialBoard(nextIdRef);
      tries++;
    }
    return fresh;
  }, []);

  const setupLevel = useCallback(
    (lvl: number, carryTotalScore: number) => {
      runTokenRef.current++;
      const cfg = getLevelConfig(lvl);
      const fresh = ensureValidBoard(createInitialBoard(nextIdRef));
      const freshJelly = createJellyGrid(lvl);

      // Drop-in intro effect from slightly above
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const tile = fresh[r][c];
          if (tile) tile.y -= 90 + (GRID_SIZE - r) * 16;
        }
      }

      boardRef.current = fresh;
      jellyRef.current = freshJelly;
      levelRef.current = lvl;
      scoreRef.current = carryTotalScore;
      levelStartScoreRef.current = carryTotalScore;
      movesRef.current = cfg.moves;
      selectedRef.current = null;
      hintPairRef.current = null;
      isBusyRef.current = false;
      phaseRef.current = 'PLAYING';
      particlesRef.current = [];
      beamsRef.current = [];
      floatsRef.current = [];

      const jCount = freshJelly.reduce(
        (acc, row) => acc + row.filter(Boolean).length,
        0,
      );
      setLevel(lvl);
      setScore(carryTotalScore);
      setLevelStartScore(carryTotalScore);
      setMovesLeft(cfg.moves);
      setJellyRemaining(jCount);
      setBannerText(null);
      setPhase('PLAYING');
      updateBestRecords(carryTotalScore, lvl);
      playSound(523.25, 0.2, 'triangle');
    },
    [ensureValidBoard, playSound, updateBestRecords],
  );

  const spawnBurst = (r: number, c: number, kind: number, isJelly = false) => {
    const pos = cellCenterPx(r, c);
    const col = CANDY_PALETTE[kind]?.main ?? '#ff8fb8';
    for (let i = 0; i < (isJelly ? 14 : 9); i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 170;
      particlesRef.current.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        size: 2.5 + Math.random() * 3.5,
        color: isJelly && i % 2 === 0 ? '#ffc2d7' : col,
        life: 1,
      });
    }
  };

  const expandSpecialClears = (
    b: (CandyTile | null)[][],
    initialKeys: Set<string>,
  ) => {
    const allCleared = new Set<string>(initialKeys);
    const queue = Array.from(initialKeys);

    while (queue.length > 0) {
      const k = queue.shift()!;
      const {r, c} = parseKey(k);
      const tile = b[r]?.[c];
      if (!tile) continue;

      const pos = cellCenterPx(r, c);

      if (tile.special === 'row') {
        beamsRef.current.push({
          x1: PAD,
          y1: pos.y,
          x2: LOGICAL_SIZE - PAD,
          y2: pos.y,
          color: CANDY_PALETTE[tile.kind]?.main ?? '#ffffff',
          life: 1,
          width: 14,
        });
        for (let cc = 0; cc < GRID_SIZE; cc++) {
          const nk = keyOf(r, cc);
          if (!allCleared.has(nk) && b[r][cc]) {
            allCleared.add(nk);
            queue.push(nk);
          }
        }
      } else if (tile.special === 'col') {
        beamsRef.current.push({
          x1: pos.x,
          y1: PAD,
          x2: pos.x,
          y2: LOGICAL_SIZE - PAD,
          color: CANDY_PALETTE[tile.kind]?.main ?? '#ffffff',
          life: 1,
          width: 14,
        });
        for (let rr = 0; rr < GRID_SIZE; rr++) {
          const nk = keyOf(rr, c);
          if (!allCleared.has(nk) && b[rr][c]) {
            allCleared.add(nk);
            queue.push(nk);
          }
        }
      } else if (tile.special === 'wrapped') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr >= 0 && rr < GRID_SIZE && cc >= 0 && cc < GRID_SIZE) {
              const nk = keyOf(rr, cc);
              if (!allCleared.has(nk) && b[rr][cc]) {
                allCleared.add(nk);
                queue.push(nk);
              }
            }
          }
        }
      } else if (tile.special === 'bomb') {
        const targetKind = Math.floor(Math.random() * NUM_KINDS);
        for (let rr = 0; rr < GRID_SIZE; rr++) {
          for (let cc = 0; cc < GRID_SIZE; cc++) {
            if (b[rr][cc]?.kind === targetKind) {
              const tp = cellCenterPx(rr, cc);
              beamsRef.current.push({
                x1: pos.x,
                y1: pos.y,
                x2: tp.x,
                y2: tp.y,
                color: '#fde047',
                life: 1,
                width: 4,
              });
              const nk = keyOf(rr, cc);
              if (!allCleared.has(nk)) {
                allCleared.add(nk);
                queue.push(nk);
              }
            }
          }
        }
      }
    }

    return allCleared;
  };

  const applyGravityAndRefill = (b: (CandyTile | null)[][]) => {
    const next: (CandyTile | null)[][] = Array.from({length: GRID_SIZE}, () =>
      Array.from({length: GRID_SIZE}, () => null),
    );

    for (let c = 0; c < GRID_SIZE; c++) {
      let writeR = GRID_SIZE - 1;
      for (let r = GRID_SIZE - 1; r >= 0; r--) {
        if (b[r][c]) {
          next[writeR][c] = b[r][c];
          writeR--;
        }
      }
      let spawnIndex = 1;
      while (writeR >= 0) {
        const targetPos = cellCenterPx(writeR, c);
        next[writeR][c] = {
          id: nextIdRef.current++,
          kind: Math.floor(Math.random() * NUM_KINDS),
          special: 'none',
          x: targetPos.x,
          y: PAD - spawnIndex * CELL * 1.05,
          scale: 1,
        };
        spawnIndex++;
        writeR--;
      }
    }

    return next;
  };

  const attemptSwap = useCallback(
    async (a: Coord, b: Coord) => {
      if (isBusyRef.current || phaseRef.current !== 'PLAYING') return;
      const dist = Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
      if (dist !== 1) return;

      const token = runTokenRef.current;
      selectedRef.current = null;
      hintPairRef.current = null;

      const working = boardRef.current;
      const tileA = working[a.r][a.c];
      const tileB = working[b.r][b.c];
      if (!tileA || !tileB) return;

      isBusyRef.current = true;

      // Physically animate swap first (smooth lerp in RAF!)
      working[a.r][a.c] = tileB;
      working[b.r][b.c] = tileA;
      playSound(420, 0.08, 'sine');
      await sleep(170);
      if (runTokenRef.current !== token) return;

      const bombTrigger =
        tileA.special === 'bomb' || tileB.special === 'bomb';
      const doubleSpecialTrigger =
        tileA.special !== 'none' &&
        tileB.special !== 'none' &&
        !bombTrigger;
      const initialGroups =
        bombTrigger || doubleSpecialTrigger ? [] : findMatchGroups(working);

      if (!bombTrigger && !doubleSpecialTrigger && initialGroups.length === 0) {
        // Invalid swap — smoothly slide back without losing a move!
        playSound(195, 0.14, 'sawtooth');
        working[a.r][a.c] = tileA;
        working[b.r][b.c] = tileB;
        await sleep(180);
        if (runTokenRef.current !== token) return;
        isBusyRef.current = false;
        return;
      }

      const remainingMoves = Math.max(0, movesRef.current - 1);
      movesRef.current = remainingMoves;
      setMovesLeft(remainingMoves);

      let combo = 0;

      const clearJelliesAndBurst = (keys: Set<string>, mult: number) => {
        let jCleared = 0;
        let centerX = 0;
        let centerY = 0;
        let count = 0;

        for (const k of keys) {
          const {r, c} = parseKey(k);
          const tile = working[r][c];
          const hadJelly = jellyRef.current[r]?.[c] ?? false;
          if (hadJelly) {
            jellyRef.current[r][c] = false;
            jCleared++;
          }
          if (tile) {
            spawnBurst(r, c, tile.kind, hadJelly);
            const p = cellCenterPx(r, c);
            centerX += p.x;
            centerY += p.y;
            count++;
          }
        }

        const gained = keys.size * 20 * mult + jCleared * 60;
        if (count > 0) {
          floatsRef.current.push({
            x: centerX / count,
            y: centerY / count - 8,
            text: `+${gained}`,
            color: '#9d174d',
            life: 1,
          });
        }

        const jLeft = jellyRef.current.reduce(
          (acc, row) => acc + row.filter(Boolean).length,
          0,
        );
        setJellyRemaining(jLeft);

        scoreRef.current += gained;
        setScore(scoreRef.current);
        updateBestRecords(scoreRef.current, levelRef.current);
      };

      if (bombTrigger || doubleSpecialTrigger) {
        combo = 1;
        const clearSet = new Set<string>([keyOf(a.r, a.c), keyOf(b.r, b.c)]);

        if (tileA.special === 'bomb' && tileB.special === 'bomb') {
          for (let rr = 0; rr < GRID_SIZE; rr++) {
            for (let cc = 0; cc < GRID_SIZE; cc++) {
              clearSet.add(keyOf(rr, cc));
            }
          }
          setBannerText('SUGAR CRUSH!! 🍫✨');
        } else if (bombTrigger) {
          const bombTile = tileA.special === 'bomb' ? tileA : tileB;
          const other = tileA.special === 'bomb' ? tileB : tileA;
          const bp = cellCenterPx(
            tileA.special === 'bomb' ? b.r : a.r,
            tileA.special === 'bomb' ? b.c : a.c,
          );
          for (let rr = 0; rr < GRID_SIZE; rr++) {
            for (let cc = 0; cc < GRID_SIZE; cc++) {
              if (working[rr][cc]?.kind === other.kind) {
                const tp = cellCenterPx(rr, cc);
                beamsRef.current.push({
                  x1: bp.x,
                  y1: bp.y,
                  x2: tp.x,
                  y2: tp.y,
                  color: CANDY_PALETTE[other.kind]?.main ?? '#fde047',
                  life: 1,
                  width: 4.5,
                });
                clearSet.add(keyOf(rr, cc));
              }
            }
          }
          void bombTile;
          setBannerText('Color Bomb! 🍫');
        } else {
          const bp = cellCenterPx(b.r, b.c);
          beamsRef.current.push(
            {
              x1: PAD,
              y1: bp.y,
              x2: LOGICAL_SIZE - PAD,
              y2: bp.y,
              color: '#f43f5e',
              life: 1,
              width: 16,
            },
            {
              x1: bp.x,
              y1: PAD,
              x2: bp.x,
              y2: LOGICAL_SIZE - PAD,
              color: '#f59e0b',
              life: 1,
              width: 16,
            },
          );
          for (let cc = 0; cc < GRID_SIZE; cc++) clearSet.add(keyOf(b.r, cc));
          for (let rr = 0; rr < GRID_SIZE; rr++) clearSet.add(keyOf(rr, b.c));
          setBannerText('Mega Candy Combo! ✨');
        }

        const expanded = expandSpecialClears(working, clearSet);
        playSound(700, 0.22, 'triangle');
        clearJelliesAndBurst(expanded, 1);

        for (const k of expanded) {
          const {r, c} = parseKey(k);
          working[r][c] = null;
        }
        boardRef.current = applyGravityAndRefill(working);
        await sleep(260);
        if (runTokenRef.current !== token) return;
      }

      // Cascade loop with real gravity delay
      while (true) {
        if (runTokenRef.current !== token) return;
        const curBoard = boardRef.current;
        const groups = findMatchGroups(curBoard);
        if (groups.length === 0) break;

        combo++;
        const rawClear = new Set<string>();
        const spawns: Array<{coord: Coord; kind: number; special: TileSpecial}> =
          [];

        const cellHitCount = new Map<string, number>();
        for (const g of groups) {
          for (const cell of g.cells) {
            const k = keyOf(cell.r, cell.c);
            cellHitCount.set(k, (cellHitCount.get(k) ?? 0) + 1);
            rawClear.add(k);
          }
        }

        for (const g of groups) {
          if (g.cells.length >= 5) {
            const anchor =
              g.cells.find(
                (cell) =>
                  (cell.r === a.r && cell.c === a.c) ||
                  (cell.r === b.r && cell.c === b.c),
              ) ?? g.cells[Math.floor(g.cells.length / 2)];
            spawns.push({coord: anchor, kind: g.kind, special: 'bomb'});
          } else if (g.cells.length === 4) {
            const anchor =
              g.cells.find(
                (cell) =>
                  (cell.r === a.r && cell.c === a.c) ||
                  (cell.r === b.r && cell.c === b.c),
              ) ?? g.cells[1];
            spawns.push({
              coord: anchor,
              kind: g.kind,
              special: g.isHorizontal ? 'col' : 'row',
            });
          } else {
            const intersect = g.cells.find(
              (cell) => (cellHitCount.get(keyOf(cell.r, cell.c)) ?? 0) >= 2,
            );
            if (
              intersect &&
              !spawns.some(
                (s) => s.coord.r === intersect.r && s.coord.c === intersect.c,
              )
            ) {
              spawns.push({
                coord: intersect,
                kind: g.kind,
                special: 'wrapped',
              });
            }
          }
        }

        const expanded = expandSpecialClears(curBoard, rawClear);

        if (combo >= 2 || spawns.length > 0) {
          const word =
            SWEET_WORDS[Math.min(SWEET_WORDS.length - 1, combo - 1)];
          setBannerText(combo > 1 ? `${word} x${combo}` : 'Sweet Candy!');
        } else {
          setBannerText(null);
        }

        playSound(400 + Math.min(combo, 7) * 70, 0.16, 'triangle');
        clearJelliesAndBurst(expanded, combo);

        for (const k of expanded) {
          const {r, c} = parseKey(k);
          curBoard[r][c] = null;
        }
        for (const sp of spawns) {
          const p = cellCenterPx(sp.coord.r, sp.coord.c);
          curBoard[sp.coord.r][sp.coord.c] = {
            id: nextIdRef.current++,
            kind: sp.kind,
            special: sp.special,
            x: p.x,
            y: p.y,
            scale: 1.35, // pop-in bounce!
          };
        }

        boardRef.current = applyGravityAndRefill(curBoard);
        await sleep(270);
      }

      if (runTokenRef.current !== token) return;

      const playable = ensureValidBoard(boardRef.current);
      if (playable !== boardRef.current) {
        boardRef.current = playable;
        setBannerText('Candies Shuffled! 🔄');
      } else {
        window.setTimeout(() => {
          if (runTokenRef.current === token) setBannerText(null);
        }, 900);
      }

      const gainedThisLevel = scoreRef.current - levelStartScoreRef.current;
      const cfg = getLevelConfig(levelRef.current);
      const jLeft = jellyRef.current.reduce(
        (acc, row) => acc + row.filter(Boolean).length,
        0,
      );

      const won = cfg.isJellyLevel
        ? jLeft === 0
        : gainedThisLevel >= cfg.target;

      if (won) {
        const bonus = remainingMoves * 45;
        scoreRef.current += bonus;
        setScore(scoreRef.current);
        updateBestRecords(scoreRef.current, levelRef.current + 1);
        setBannerText('SUGAR CRUSH! 🎉');
        phaseRef.current = 'LEVEL_CLEAR';
        setPhase('LEVEL_CLEAR');
        playSound(784, 0.28, 'triangle');
      } else if (remainingMoves <= 0) {
        phaseRef.current = 'GAME_OVER';
        setPhase('GAME_OVER');
        playSound(240, 0.3, 'sine');
      }

      isBusyRef.current = false;
    },
    [ensureValidBoard, playSound, updateBestRecords],
  );

  const clientToCell = (clientX: number, clientY: number): Coord | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * LOGICAL_SIZE;
    const y = ((clientY - rect.top) / rect.height) * LOGICAL_SIZE;
    const c = Math.floor((x - PAD) / CELL);
    const r = Math.floor((y - PAD) / CELL);
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return null;
    return {r, c};
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isBusyRef.current || phaseRef.current !== 'PLAYING') return;
    const coord = clientToCell(e.clientX, e.clientY);
    if (!coord) return;
    pointerDownRef.current = {coord, x: e.clientX, y: e.clientY};
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!start || isBusyRef.current || phaseRef.current !== 'PLAYING') return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const threshold = 18;

    if (Math.abs(dx) >= threshold || Math.abs(dy) >= threshold) {
      let target: Coord;
      if (Math.abs(dx) > Math.abs(dy)) {
        target = {r: start.coord.r, c: start.coord.c + (dx > 0 ? 1 : -1)};
      } else {
        target = {r: start.coord.r + (dy > 0 ? 1 : -1), c: start.coord.c};
      }
      if (
        target.r >= 0 &&
        target.r < GRID_SIZE &&
        target.c >= 0 &&
        target.c < GRID_SIZE
      ) {
        void attemptSwap(start.coord, target);
      }
      return;
    }

    // Tap selection
    hintPairRef.current = null;
    const prevSel = selectedRef.current;
    if (!prevSel) {
      selectedRef.current = start.coord;
      playSound(490, 0.06, 'sine');
    } else if (prevSel.r === start.coord.r && prevSel.c === start.coord.c) {
      selectedRef.current = null;
    } else if (
      Math.abs(prevSel.r - start.coord.r) +
        Math.abs(prevSel.c - start.coord.c) ===
      1
    ) {
      void attemptSwap(prevSel, start.coord);
    } else {
      selectedRef.current = start.coord;
      playSound(490, 0.06, 'sine');
    }
  };

  const handleShowHint = () => {
    if (isBusyRef.current || phaseRef.current !== 'PLAYING') return;
    const move = findPossibleMove(boardRef.current);
    if (move) {
      hintPairRef.current = move;
      playSound(587, 0.1, 'sine');
    }
  };

  // 60fps Candy Crush Rendering & Smooth Physics Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const drawCandy = (
      ctx: CanvasRenderingContext2D,
      tile: CandyTile,
      nowSec: number,
    ) => {
      ctx.save();
      ctx.translate(tile.x, tile.y);
      ctx.scale(tile.scale, tile.scale);

      const r = CELL * 0.37;

      if (tile.special === 'bomb') {
        // Chocolate Color Bomb with glowing rainbow sprinkles
        const pulse = 1 + Math.sin(nowSec * 6) * 0.05;
        ctx.scale(pulse, pulse);
        const grad = ctx.createRadialGradient(-4, -5, 2, 0, 0, r);
        grad.addColorStop(0, '#8d553e');
        grad.addColorStop(0.55, '#4f2719');
        grad.addColorStop(1, '#260f08');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        const sprinkles = [
          [-6, -4, '#f43f5e'],
          [5, -7, '#facc15'],
          [7, 4, '#38bdf8'],
          [-2, 7, '#4ade80'],
          [-7, 4, '#c084fc'],
          [1, 0, '#fb923c'],
        ] as const;
        for (const [sx, sy, col] of sprinkles) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        return;
      }

      const pal = CANDY_PALETTE[tile.kind] ?? CANDY_PALETTE[0];
      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.35, 2, 0, 0, r * 1.1);
      grad.addColorStop(0, pal.light);
      grad.addColorStop(0.38, pal.main);
      grad.addColorStop(1, pal.dark);

      ctx.shadowColor = 'rgba(70, 20, 40, 0.24)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = grad;
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 1.2;

      // Distinct Candy Crush silhouettes!
      ctx.beginPath();
      switch (tile.kind) {
        case 0: // Red Heart Bean
          ctx.moveTo(0, r * 0.85);
          ctx.bezierCurveTo(-r * 1.15, r * 0.15, -r * 1.1, -r * 0.9, -r * 0.45, -r * 0.9);
          ctx.bezierCurveTo(-r * 0.15, -r * 0.9, 0, -r * 0.55, 0, -r * 0.45);
          ctx.bezierCurveTo(0, -r * 0.55, r * 0.15, -r * 0.9, r * 0.45, -r * 0.9);
          ctx.bezierCurveTo(r * 1.1, -r * 0.9, r * 1.15, r * 0.15, 0, r * 0.85);
          break;
        case 1: // Orange Oval Lozenge
          ctx.ellipse(0, 0, r * 0.82, r * 0.98, 0, 0, Math.PI * 2);
          break;
        case 2: // Yellow Lemon Drop
          ctx.moveTo(0, -r);
          ctx.quadraticCurveTo(r * 1.05, -r * 0.35, r * 0.9, 0);
          ctx.quadraticCurveTo(r * 1.05, r * 0.35, 0, r);
          ctx.quadraticCurveTo(-r * 1.05, r * 0.35, -r * 0.9, 0);
          ctx.quadraticCurveTo(-r * 1.05, -r * 0.35, 0, -r);
          break;
        case 3: // Green Apple Square Gum
          ctx.roundRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7, 7);
          break;
        case 4: // Blue Sphere
          ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
          break;
        default: // Purple Diamond Cluster
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.95, -r * 0.15);
          ctx.lineTo(r * 0.55, r * 0.9);
          ctx.lineTo(-r * 0.55, r * 0.9);
          ctx.lineTo(-r * 0.95, -r * 0.15);
          ctx.closePath();
          break;
      }
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();

      // Glossy sugar specular shine
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, -r * 0.36, r * 0.3, r * 0.15, -0.45, 0, Math.PI * 2);
      ctx.fill();

      // Striped or Wrapped overlay
      if (tile.special === 'row') {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(-r * 0.85, -4, r * 1.7, 2.6);
        ctx.fillRect(-r * 0.85, 2, r * 1.7, 2.6);
      } else if (tile.special === 'col') {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(-4, -r * 0.85, 2.6, r * 1.7);
        ctx.fillRect(2, -r * 0.85, 2.6, r * 1.7);
      } else if (tile.special === 'wrapped') {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(-r * 0.95, -r * 0.95, r * 1.9, r * 1.9);
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - lastTs) / 1000);
      lastTs = now;
      const nowSec = now / 1000;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      // Smoothly animate every candy toward its target grid coordinates
      const b = boardRef.current;
      const lerpFactor = Math.min(1, dt * 16);
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const t = b[r][c];
          if (!t) continue;
          const target = cellCenterPx(r, c);
          t.x += (target.x - t.x) * lerpFactor;
          t.y += (target.y - t.y) * lerpFactor;
          t.scale += (1 - t.scale) * Math.min(1, dt * 12);
        }
      }

      // Update particles, laser beams & floats
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        p.life -= dt * 2.2;
        return p.life > 0;
      });
      beamsRef.current = beamsRef.current.filter((bm) => {
        bm.life -= dt * 3.4;
        return bm.life > 0;
      });
      floatsRef.current = floatsRef.current.filter((f) => {
        f.y -= 34 * dt;
        f.life -= dt * 1.3;
        return f.life > 0;
      });

      // Draw frosted Candy Kingdom board background
      const bg = ctx.createLinearGradient(0, 0, 0, LOGICAL_SIZE);
      bg.addColorStop(0, '#fae6f0');
      bg.addColorStop(1, '#f3cfe0');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

      // Draw grid slots + Jelly pads
      const sel = selectedRef.current;
      const hint = hintPairRef.current;

      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const sx = PAD + c * CELL + 2;
          const sy = PAD + r * CELL + 2;
          const sw = CELL - 4;
          const hasJelly = jellyRef.current[r]?.[c] ?? false;
          const isSel = sel?.r === r && sel?.c === c;
          const isHint =
            hint !== null &&
            ((hint[0].r === r && hint[0].c === c) ||
              (hint[1].r === r && hint[1].c === c));

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(sx, sy, sw, sw, 11);
          if (hasJelly) {
            const jGrad = ctx.createLinearGradient(sx, sy, sx, sy + sw);
            jGrad.addColorStop(0, '#ffd4e6');
            jGrad.addColorStop(1, '#ff9ec4');
            ctx.fillStyle = jGrad;
            ctx.fill();
            ctx.strokeStyle = '#fb71a4';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          } else {
            ctx.fillStyle =
              (r + c) % 2 === 0
                ? 'rgba(255,255,255,0.68)'
                : 'rgba(255,244,249,0.52)';
            ctx.fill();
          }

          if (isSel) {
            ctx.strokeStyle = '#b8295c';
            ctx.lineWidth = 3;
            ctx.stroke();
          } else if (isHint) {
            ctx.strokeStyle = `rgba(245, 158, 11, ${0.5 + 0.5 * Math.sin(nowSec * 8)})`;
            ctx.lineWidth = 3;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Draw candies
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const tile = b[r][c];
          if (tile) drawCandy(ctx, tile, nowSec);
        }
      }

      // Draw striped / color bomb laser beams
      for (const bm of beamsRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, bm.life);
        ctx.strokeStyle = bm.color;
        ctx.lineWidth = bm.width * bm.life;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bm.x1, bm.y1);
        ctx.lineTo(bm.x2, bm.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = bm.width * 0.45 * bm.life;
        ctx.stroke();
        ctx.restore();
      }

      // Draw bursting sugar particles
      for (const p of particlesRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw floating points
      for (const f of floatsRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, f.life);
        ctx.fillStyle = f.color;
        ctx.font = '800 15px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      runTokenRef.current++;
    };
  }, []);

  return (
    <section
      aria-label="Candy Crush Saga Game"
      className="mx-auto max-w-[780px] rounded-[28px] border border-[#f5d5e2] bg-gradient-to-br from-[#fffafc] to-[#fff1f6] p-5 shadow-[0_14px_34px_rgba(184,72,117,0.12)] sm:p-7"
    >
      {/* Header + Stats */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold tracking-[0.2em] text-[#b45b81] uppercase">
            {levelCfg.isJellyLevel
              ? 'Jelly Mode · Break All Pink Pads'
              : 'Score Mode · Infinite Saga'}
          </span>
          <h2 className="font-display text-2xl font-bold text-[#6a2c48] sm:text-3xl">
            Candy Crush Saga 🍬
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f3ccdb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#7d3655] tabular-nums shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-[#c93b6b]" />
            <span>Lvl {level}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f3ccdb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#7d3655] tabular-nums shadow-sm">
            <span>Moves: {movesLeft}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f3ccdb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#b8295c] tabular-nums shadow-sm">
            <Trophy className="h-3.5 w-3.5 text-[#e6922e]" />
            <span>Best: {bestScore}</span>
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="inline-flex cursor-pointer items-center justify-center rounded-full border border-[#f3ccdb] bg-white p-2 text-[#7d3655] transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Progress & 3-Star Meter */}
      <div className="mb-4 rounded-2xl border border-[#f4d4e1] bg-white/85 px-4 py-3 shadow-sm">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#7d3655]">
          {levelCfg.isJellyLevel ? (
            <span>
              Jelly Left:{' '}
              <strong className="text-[#b8295c]">{jellyRemaining}</strong>{' '}
              pads
            </span>
          ) : (
            <span>
              Goal: {levelScore} / {levelCfg.target}
            </span>
          )}

          <div className="flex items-center gap-1">
            {[1, 2, 3].map((st) => (
              <Star
                key={st}
                className={`h-3.5 w-3.5 ${
                  starsEarned >= st
                    ? 'fill-[#f59e0b] text-[#f59e0b]'
                    : 'text-[#e5cbd6]'
                }`}
              />
            ))}
            <span className="ml-2 text-[#b8295c] tabular-nums">
              Score: {score}
            </span>
          </div>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#fce7f0]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#ff7eb3] via-[#f59e0b] to-[#c93b6b] transition-all duration-300"
            style={{width: `${progressPct}%`}}
          />
        </div>
      </div>

      {/* Animated Canvas Candy Board */}
      <div className="relative mx-auto max-w-[464px] overflow-hidden rounded-3xl border-[3px] border-[#f2c8d8] bg-[#f7d8e8] shadow-inner">
        {bannerText ? (
          <div className="pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#df5382] to-[#f59e0b] px-4 py-1 text-xs font-extrabold tracking-wide text-white shadow-md whitespace-nowrap">
            {bannerText}
          </div>
        ) : null}

        <canvas
          ref={canvasRef}
          width={LOGICAL_SIZE}
          height={LOGICAL_SIZE}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          className="block aspect-square w-full cursor-pointer touch-none select-none"
        />

        {/* Title / Level Clear / Game Over Overlays */}
        {phase !== 'PLAYING' ? (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#fff5f9]/92 px-6 text-center backdrop-blur-[3px]">
            {phase === 'TITLE' ? (
              <>
                <div className="mb-2 scale-90">
                  <BubuDuduDuo mood="happy" />
                </div>
                <h3 className="font-display text-2xl font-bold text-[#6a2c48]">
                  Candy Crush Saga
                </h3>
                <p className="mt-2 max-w-[305px] text-sm text-[#7e4a61]">
                  Swipe or tap candies to match 3! Match 4 for Striped Beams,
                  L/T for Wrapped 3×3 Bombs, and 5 for Chocolate Color Bombs!
                </p>
                {bestLevel > 1 ? (
                  <p className="mt-2 text-xs font-semibold text-[#b8295c]">
                    Best Reached: Level {bestLevel} · {bestScore} pts
                  </p>
                ) : null}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setupLevel(1, 0)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_8px_20px_rgba(201,59,107,0.3)] transition-transform hover:-translate-y-0.5"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play Level 1</span>
                  </button>
                  {bestLevel > 1 ? (
                    <button
                      type="button"
                      onClick={() => setupLevel(bestLevel, 0)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-5 py-2.5 text-sm font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      <span>Resume Lvl {bestLevel}</span>
                    </button>
                  ) : null}
                </div>
              </>
            ) : phase === 'LEVEL_CLEAR' ? (
              <>
                <div className="mb-2 scale-90">
                  <BubuDuduDuo mood="happy" />
                </div>
                <p className="text-xs font-semibold tracking-[0.2em] text-[#b8295c] uppercase">
                  Sugar Crush!
                </p>
                <h3 className="font-display mt-1 text-3xl font-bold text-[#6a2c48]">
                  Level {level} Complete! 🎉
                </h3>
                <div className="mt-2 flex items-center gap-1.5">
                  {[1, 2, 3].map((st) => (
                    <Star
                      key={st}
                      className={`h-6 w-6 ${
                        Math.max(1, starsEarned) >= st
                          ? 'fill-[#f59e0b] text-[#f59e0b]'
                          : 'text-[#e5cbd6]'
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-2 text-sm text-[#7e4a61]">
                  Total Score:{' '}
                  <span className="font-bold text-[#b8295c]">{score}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setupLevel(level + 1, score)}
                  className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_8px_20px_rgba(201,59,107,0.3)] transition-transform hover:-translate-y-0.5"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Next: Level {level + 1}</span>
                </button>
              </>
            ) : (
              <>
                <div className="mb-2 scale-90">
                  <BubuDuduDuo mood="angry" />
                </div>
                <p className="text-xs font-semibold tracking-[0.2em] text-[#b8295c] uppercase">
                  Out of Moves
                </p>
                <h3 className="font-display mt-1 text-3xl font-bold text-[#6a2c48]">
                  Try Again, Pakhi! 💗
                </h3>
                <p className="mt-2 text-sm text-[#7e4a61]">
                  {levelCfg.isJellyLevel
                    ? `${jellyRemaining} Jelly pads left on Level ${level}`
                    : `Reached ${levelScore} / ${levelCfg.target} on Level ${level}`}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setupLevel(level, levelStartScore)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_8px_20px_rgba(201,59,107,0.3)] transition-transform hover:-translate-y-0.5"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Retry Level {level}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setupLevel(1, 0)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-5 py-2.5 text-sm font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-transform hover:-translate-y-0.5"
                  >
                    <span>Restart Lvl 1</span>
                  </button>
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>

      {/* Bottom Helper Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#9c657d]">
          Swipe candies to swap! Match 4 = Striped · L/T = Wrapped · 5 = Color
          Bomb
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShowHint}
            disabled={phase !== 'PLAYING'}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#7d3655] whitespace-nowrap transition-colors hover:border-[#df6798] hover:text-[#b8295c] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Lightbulb className="h-3.5 w-3.5 text-[#f59e0b]" />
            <span>Hint</span>
          </button>
          <button
            type="button"
            onClick={() => setupLevel(level, levelStartScore)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#7d3655] whitespace-nowrap transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Level</span>
          </button>
        </div>
      </div>
    </section>
  );
}
