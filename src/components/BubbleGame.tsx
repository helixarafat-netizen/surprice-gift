import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {BubuDuduDuo} from './BubuDudu';

type GameState = 'TITLE' | 'PLAYING' | 'LEVEL_CLEAR' | 'GAME_OVER';

interface GridBubble {
  colorIdx: number; // 0..4 normal, -1 rainbow wild
}

interface FlyingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  colorIdx: number;
}

interface FallingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  colorIdx: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

const LOGICAL_W = 480;
const LOGICAL_H = 560;
const COLS = 11;
const MAX_ROWS = 13;
const BUBBLE_R = 20;
const GRID_LEFT = 20;
const GRID_TOP = 26;
const ROW_H = BUBBLE_R * Math.sqrt(3); // ~34.64
const LAUNCHER_X = LOGICAL_W / 2;
const LAUNCHER_Y = LOGICAL_H - 42;
const DANGER_Y = LAUNCHER_Y - 52;
const SHOT_SPEED = 740;
const BEST_SHOOTER_KEY = 'sweetheartBubbleShooterBest';
const BEST_SHOOTER_LVL_KEY = 'sweetheartBubbleShooterLevel';

const COLORS = [
  {
    main: '#df5382',
    light: '#ffc2d7',
    dark: '#a92252',
    name: 'Rose',
  },
  {
    main: '#38bdf8',
    light: '#bae6fd',
    dark: '#0284c7',
    name: 'Sky',
  },
  {
    main: '#f59e0b',
    light: '#fde68a',
    dark: '#b45309',
    name: 'Gold',
  },
  {
    main: '#a855f7',
    light: '#e9d5ff',
    dark: '#7e22ce',
    name: 'Lavender',
  },
  {
    main: '#10b981',
    light: '#a7f3d0',
    dark: '#047857',
    name: 'Mint',
  },
];

function rowMaxCols(r: number, shifted: boolean): number {
  const isOdd = shifted ? r % 2 === 0 : r % 2 === 1;
  return isOdd ? COLS - 1 : COLS;
}

function cellCenter(r: number, c: number, shifted: boolean) {
  const isOdd = shifted ? r % 2 === 0 : r % 2 === 1;
  const x = GRID_LEFT + BUBBLE_R + c * BUBBLE_R * 2 + (isOdd ? BUBBLE_R : 0);
  const y = GRID_TOP + r * ROW_H;
  return {x, y};
}

function getNeighbors(
  r: number,
  c: number,
  shifted: boolean,
): Array<[number, number]> {
  const isOdd = shifted ? r % 2 === 0 : r % 2 === 1;
  const offsets = isOdd
    ? [
        [0, -1],
        [0, 1],
        [-1, 0],
        [-1, 1],
        [1, 0],
        [1, 1],
      ]
    : [
        [0, -1],
        [0, 1],
        [-1, -1],
        [-1, 0],
        [1, -1],
        [1, 0],
      ];

  const out: Array<[number, number]> = [];
  for (const [dr, dc] of offsets) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < MAX_ROWS && nc >= 0 && nc < rowMaxCols(nr, shifted)) {
      out.push([nr, nc]);
    }
  }
  return out;
}

function createLevelGrid(level: number): (GridBubble | null)[][] {
  const grid: (GridBubble | null)[][] = Array.from({length: MAX_ROWS}, () =>
    Array.from({length: COLS}, () => null),
  );
  const initialRows = Math.min(8, 4 + Math.floor((level - 1) / 2));
  const colorCount = Math.min(COLORS.length, 4 + (level >= 3 ? 1 : 0));

  for (let r = 0; r < initialRows; r++) {
    const maxC = rowMaxCols(r, false);
    for (let c = 0; c < maxC; c++) {
      // Cluster bias so levels feel fun & solvable
      const leftColor = c > 0 ? grid[r][c - 1]?.colorIdx : undefined;
      const topColor = r > 0 ? grid[r - 1][c]?.colorIdx : undefined;
      let colorIdx: number;
      if (leftColor !== undefined && Math.random() < 0.34) {
        colorIdx = leftColor;
      } else if (topColor !== undefined && Math.random() < 0.25) {
        colorIdx = topColor;
      } else {
        colorIdx = Math.floor(Math.random() * colorCount);
      }
      grid[r][c] = {colorIdx};
    }
  }

  return grid;
}

function getActiveColors(grid: (GridBubble | null)[][]): number[] {
  const set = new Set<number>();
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const b = grid[r][c];
      if (b && b.colorIdx >= 0) set.add(b.colorIdx);
    }
  }
  return set.size > 0 ? Array.from(set) : [0, 1, 2, 3];
}

function pickNextShotColor(grid: (GridBubble | null)[][]): number {
  if (Math.random() < 0.08) return -1; // Rainbow star bubble!
  const active = getActiveColors(grid);
  return active[Math.floor(Math.random() * active.length)];
}

export function BubbleGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<GameState>('TITLE');
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [missesLeft, setMissesLeft] = useState(5);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_SHOOTER_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [bestLevel, setBestLevel] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_SHOOTER_LVL_KEY));
      return Number.isFinite(saved) && saved > 1 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [muted, setMuted] = useState(false);

  const stateRef = useRef<GameState>('TITLE');
  const levelRef = useRef(1);
  const scoreRef = useRef(0);
  const mutedRef = useRef(false);
  const gridRef = useRef<(GridBubble | null)[][]>(createLevelGrid(1));
  const shiftedRef = useRef(false);
  const aimAngleRef = useRef(-Math.PI / 2);
  const currentColorRef = useRef(0);
  const nextColorRef = useRef(1);
  const flyingRef = useRef<FlyingBubble | null>(null);
  const fallingRef = useRef<FallingBubble[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatsRef = useRef<FloatText[]>([]);
  const missesUntilPushRef = useRef(5);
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

  const playSound = useCallback(
    (freq: number, endFreq: number, dur = 0.11, type: OscillatorType = 'sine') => {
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

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(40, endFreq),
          ctx.currentTime + dur,
        );
        gain.gain.setValueAtTime(0.07, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
      } catch {
        // Optional sound
      }
    },
    [],
  );

  const saveRecords = useCallback(
    (nextScore: number, nextLevel: number) => {
      if (nextScore > bestScore) {
        setBestScore(nextScore);
        try {
          localStorage.setItem(BEST_SHOOTER_KEY, String(nextScore));
        } catch {
          // Ignore storage error
        }
      }
      if (nextLevel > bestLevel) {
        setBestLevel(nextLevel);
        try {
          localStorage.setItem(BEST_SHOOTER_LVL_KEY, String(nextLevel));
        } catch {
          // Ignore storage error
        }
      }
    },
    [bestLevel, bestScore],
  );

  const pushCapForLevel = (lvl: number) => Math.max(3, 6 - Math.floor(lvl / 3));

  const startLevel = useCallback(
    (lvl: number, carryScore: number) => {
      const freshGrid = createLevelGrid(lvl);
      gridRef.current = freshGrid;
      shiftedRef.current = false;
      flyingRef.current = null;
      fallingRef.current = [];
      particlesRef.current = [];
      floatsRef.current = [];
      aimAngleRef.current = -Math.PI / 2;
      currentColorRef.current = pickNextShotColor(freshGrid);
      nextColorRef.current = pickNextShotColor(freshGrid);
      const cap = pushCapForLevel(lvl);
      missesUntilPushRef.current = cap;

      levelRef.current = lvl;
      scoreRef.current = carryScore;
      stateRef.current = 'PLAYING';

      setLevel(lvl);
      setScore(carryScore);
      setMissesLeft(cap);
      setGameState('PLAYING');
      saveRecords(carryScore, lvl);
    },
    [saveRecords],
  );

  const swapAmmo = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || flyingRef.current) return;
    const tmp = currentColorRef.current;
    currentColorRef.current = nextColorRef.current;
    nextColorRef.current = tmp;
    playSound(440, 620, 0.08, 'triangle');
  }, [playSound]);

  const fireShot = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || flyingRef.current) return;
    const angle = aimAngleRef.current;
    flyingRef.current = {
      x: LAUNCHER_X + Math.cos(angle) * 26,
      y: LAUNCHER_Y + Math.sin(angle) * 26,
      vx: Math.cos(angle) * SHOT_SPEED,
      vy: Math.sin(angle) * SHOT_SPEED,
      colorIdx: currentColorRef.current,
    };
    currentColorRef.current = nextColorRef.current;
    nextColorRef.current = pickNextShotColor(gridRef.current);
    playSound(320, 680, 0.1, 'sine');
  }, [playSound]);

  const updateAimFromClient = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * LOGICAL_W;
    const y = ((clientY - rect.top) / rect.height) * LOGICAL_H;

    // Clamp angle upward cleanly
    const dx = x - LAUNCHER_X;
    const dy = Math.min(-24, y - LAUNCHER_Y);
    let angle = Math.atan2(dy, dx);
    const minAngle = -Math.PI + 0.18;
    const maxAngle = -0.18;
    if (angle < minAngle) angle = minAngle;
    if (angle > maxAngle) angle = maxAngle;
    aimAngleRef.current = angle;
  };

  // Keyboard aim + fire + swap
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        aimAngleRef.current = Math.max(
          -Math.PI + 0.18,
          aimAngleRef.current - 0.06,
        );
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        aimAngleRef.current = Math.min(-0.18, aimAngleRef.current + 0.06);
      } else if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        fireShot();
      } else if (e.key === 's' || e.key === 'S' || e.key === 'Shift') {
        swapAmmo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fireShot, swapAmmo]);

  // Main physics + canvas render loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const spawnBurst = (x: number, y: number, colorIdx: number) => {
      const col =
        colorIdx >= 0 ? COLORS[colorIdx].main : '#ff7eb3';
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
        const sp = 70 + Math.random() * 140;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 1,
          color: col,
          size: 2.5 + Math.random() * 3,
        });
      }
    };

    const pushTopRow = () => {
      const grid = gridRef.current;
      // Check if bottom row has bubbles before pushing
      for (let c = 0; c < COLS; c++) {
        if (grid[MAX_ROWS - 1][c]) {
          stateRef.current = 'GAME_OVER';
          setGameState('GAME_OVER');
          playSound(240, 110, 0.3, 'sawtooth');
          return;
        }
      }

      for (let r = MAX_ROWS - 1; r >= 1; r--) {
        grid[r] = grid[r - 1];
      }

      shiftedRef.current = !shiftedRef.current;
      const newRow: (GridBubble | null)[] = Array.from({length: COLS}, () => null);
      const maxC = rowMaxCols(0, shiftedRef.current);
      const active = getActiveColors(grid);
      for (let c = 0; c < maxC; c++) {
        newRow[c] = {
          colorIdx: active[Math.floor(Math.random() * active.length)],
        };
      }
      grid[0] = newRow;
      floatsRef.current.push({
        x: LOGICAL_W / 2,
        y: 80,
        text: 'New Row!',
        life: 1,
        color: '#b8295c',
      });
    };

    const checkDangerLine = () => {
      const grid = gridRef.current;
      const shifted = shiftedRef.current;
      for (let r = 0; r < MAX_ROWS; r++) {
        const maxC = rowMaxCols(r, shifted);
        for (let c = 0; c < maxC; c++) {
          if (grid[r][c]) {
            const {y} = cellCenter(r, c, shifted);
            if (y + BUBBLE_R >= DANGER_Y) {
              return true;
            }
          }
        }
      }
      return false;
    };

    const isBoardCleared = () => {
      const grid = gridRef.current;
      for (let r = 0; r < MAX_ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (grid[r][c]) return false;
        }
      }
      return true;
    };

    const snapFlyingBubble = (fb: FlyingBubble, hitColorIdx: number | null) => {
      const grid = gridRef.current;
      const shifted = shiftedRef.current;

      // Find nearest empty hex slot
      let bestR = 0;
      let bestC = 0;
      let bestDist = Infinity;

      for (let r = 0; r < MAX_ROWS; r++) {
        const maxC = rowMaxCols(r, shifted);
        for (let c = 0; c < maxC; c++) {
          if (grid[r][c]) continue;
          const pos = cellCenter(r, c, shifted);
          const d = Math.hypot(pos.x - fb.x, pos.y - fb.y);
          if (d < bestDist) {
            bestDist = d;
            bestR = r;
            bestC = c;
          }
        }
      }

      // Resolve rainbow wild color to the touched bubble's color (or dominant neighbor)
      let placedColor = fb.colorIdx;
      if (placedColor === -1) {
        if (hitColorIdx !== null && hitColorIdx >= 0) {
          placedColor = hitColorIdx;
        } else {
          const nbs = getNeighbors(bestR, bestC, shifted);
          const found = nbs.find(([nr, nc]) => grid[nr][nc] !== null);
          placedColor = found ? grid[found[0]][found[1]]!.colorIdx : 0;
        }
      }

      grid[bestR][bestC] = {colorIdx: placedColor};

      // BFS for same-color cluster
      const visited = new Set<string>();
      const cluster: Array<[number, number]> = [];
      const queue: Array<[number, number]> = [[bestR, bestC]];
      visited.add(`${bestR},${bestC}`);

      while (queue.length > 0) {
        const [cr, cc] = queue.shift()!;
        cluster.push([cr, cc]);
        for (const [nr, nc] of getNeighbors(cr, cc, shifted)) {
          const k = `${nr},${nc}`;
          if (!visited.has(k) && grid[nr][nc]?.colorIdx === placedColor) {
            visited.add(k);
            queue.push([nr, nc]);
          }
        }
      }

      const snapPos = cellCenter(bestR, bestC, shifted);
      let didPop = false;

      if (cluster.length >= 3) {
        didPop = true;
        for (const [pr, pc] of cluster) {
          const p = cellCenter(pr, pc, shifted);
          spawnBurst(p.x, p.y, placedColor);
          grid[pr][pc] = null;
        }

        // BFS from top row (row 0) to detect floating disconnected bubbles
        const anchored = new Set<string>();
        const anchorQueue: Array<[number, number]> = [];
        const topCols = rowMaxCols(0, shifted);
        for (let c = 0; c < topCols; c++) {
          if (grid[0][c]) {
            anchored.add(`0,${c}`);
            anchorQueue.push([0, c]);
          }
        }
        while (anchorQueue.length > 0) {
          const [ar, ac] = anchorQueue.shift()!;
          for (const [nr, nc] of getNeighbors(ar, ac, shifted)) {
            const k = `${nr},${nc}`;
            if (!anchored.has(k) && grid[nr][nc]) {
              anchored.add(k);
              anchorQueue.push([nr, nc]);
            }
          }
        }

        let droppedCount = 0;
        for (let r = 0; r < MAX_ROWS; r++) {
          const maxC = rowMaxCols(r, shifted);
          for (let c = 0; c < maxC; c++) {
            const b = grid[r][c];
            if (b && !anchored.has(`${r},${c}`)) {
              const dp = cellCenter(r, c, shifted);
              fallingRef.current.push({
                x: dp.x,
                y: dp.y,
                vx: (Math.random() - 0.5) * 90,
                vy: -40 + Math.random() * 40,
                colorIdx: b.colorIdx,
              });
              grid[r][c] = null;
              droppedCount++;
            }
          }
        }

        const gained = cluster.length * 15 + droppedCount * 25;
        scoreRef.current += gained;
        setScore(scoreRef.current);
        saveRecords(scoreRef.current, levelRef.current);
        floatsRef.current.push({
          x: snapPos.x,
          y: snapPos.y - 10,
          text:
            droppedCount > 0
              ? `+${gained} Drop x${droppedCount}!`
              : `+${gained}`,
          life: 1,
          color: '#b8295c',
        });
        playSound(
          480 + Math.min(cluster.length, 6) * 55,
          760 + droppedCount * 40,
          0.16,
          'triangle',
        );

        // Ensure current/next ammo color stays valid if board isn't empty
        const remainingColors = getActiveColors(grid);
        if (
          currentColorRef.current >= 0 &&
          !remainingColors.includes(currentColorRef.current)
        ) {
          currentColorRef.current = remainingColors[0];
        }
        if (
          nextColorRef.current >= 0 &&
          !remainingColors.includes(nextColorRef.current)
        ) {
          nextColorRef.current = remainingColors[0];
        }
      } else {
        playSound(240, 190, 0.08, 'sine');
        missesUntilPushRef.current--;
        if (missesUntilPushRef.current <= 0) {
          pushTopRow();
          missesUntilPushRef.current = pushCapForLevel(levelRef.current);
        }
        setMissesLeft(missesUntilPushRef.current);
      }

      if (isBoardCleared()) {
        const levelBonus = 150 + levelRef.current * 50;
        scoreRef.current += levelBonus;
        setScore(scoreRef.current);
        saveRecords(scoreRef.current, levelRef.current + 1);
        stateRef.current = 'LEVEL_CLEAR';
        setGameState('LEVEL_CLEAR');
        playSound(523, 880, 0.28, 'triangle');
      } else if (!didPop && checkDangerLine()) {
        stateRef.current = 'GAME_OVER';
        setGameState('GAME_OVER');
        playSound(260, 110, 0.3, 'sawtooth');
      } else if (checkDangerLine()) {
        stateRef.current = 'GAME_OVER';
        setGameState('GAME_OVER');
        playSound(260, 110, 0.3, 'sawtooth');
      }
    };

    const drawBubble = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      r: number,
      colorIdx: number,
    ) => {
      ctx.save();
      if (colorIdx === -1) {
        // Rainbow star wild bubble
        const grad = ctx.createRadialGradient(
          x - r * 0.3,
          y - r * 0.3,
          2,
          x,
          y,
          r,
        );
        grad.addColorStop(0, '#fff9db');
        grad.addColorStop(0.35, '#ff8fb8');
        grad.addColorStop(0.7, '#fde047');
        grad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r - 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', x, y + 1);
      } else {
        const c = COLORS[colorIdx] ?? COLORS[0];
        const grad = ctx.createRadialGradient(
          x - r * 0.32,
          y - r * 0.32,
          r * 0.12,
          x,
          y,
          r,
        );
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.28, c.light);
        grad.addColorStop(0.75, c.main);
        grad.addColorStop(1, c.dark);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r - 0.8, 0, Math.PI * 2);
        ctx.fill();

        // Crisp specular highlight
        ctx.fillStyle = 'rgba(255,255,255,0.58)';
        ctx.beginPath();
        ctx.ellipse(
          x - r * 0.3,
          y - r * 0.34,
          r * 0.28,
          r * 0.16,
          -0.6,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.restore();
    };

    const step = (now: number) => {
      const dt = Math.min(0.032, (now - lastTs) / 1000);
      lastTs = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) {
        rafId = requestAnimationFrame(step);
        return;
      }

      // Physics update for flying shot (sub-stepped so no tunneling!)
      const fb = flyingRef.current;
      if (stateRef.current === 'PLAYING' && fb) {
        const subSteps = 3;
        const subDt = dt / subSteps;
        let collided = false;
        let hitColor: number | null = null;

        for (let s = 0; s < subSteps; s++) {
          fb.x += fb.vx * subDt;
          fb.y += fb.vy * subDt;

          if (fb.x - BUBBLE_R <= 0) {
            fb.x = BUBBLE_R;
            fb.vx = Math.abs(fb.vx);
            playSound(380, 420, 0.04, 'sine');
          } else if (fb.x + BUBBLE_R >= LOGICAL_W) {
            fb.x = LOGICAL_W - BUBBLE_R;
            fb.vx = -Math.abs(fb.vx);
            playSound(380, 420, 0.04, 'sine');
          }

          if (fb.y <= GRID_TOP) {
            fb.y = GRID_TOP;
            collided = true;
            break;
          }

          const grid = gridRef.current;
          const shifted = shiftedRef.current;
          for (let r = 0; r < MAX_ROWS && !collided; r++) {
            const maxC = rowMaxCols(r, shifted);
            for (let c = 0; c < maxC; c++) {
              const cell = grid[r][c];
              if (!cell) continue;
              const pos = cellCenter(r, c, shifted);
              if (Math.hypot(pos.x - fb.x, pos.y - fb.y) <= BUBBLE_R * 1.85) {
                collided = true;
                hitColor = cell.colorIdx;
                break;
              }
            }
          }
          if (collided) break;
        }

        if (collided) {
          flyingRef.current = null;
          snapFlyingBubble(fb, hitColor);
        }
      }

      // Falling dropped bubbles
      fallingRef.current = fallingRef.current.filter((b) => {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vy += 580 * dt;
        return b.y < LOGICAL_H + 30;
      });

      // Particles
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 220 * dt;
        p.life -= dt * 2.2;
        return p.life > 0;
      });

      // Float texts
      floatsRef.current = floatsRef.current.filter((f) => {
        f.y -= 36 * dt;
        f.life -= dt * 1.25;
        return f.life > 0;
      });

      // Render backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      bgGrad.addColorStop(0, '#fff9fb');
      bgGrad.addColorStop(1, '#fce7f0');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Danger dashed line
      ctx.save();
      ctx.strokeStyle = 'rgba(201, 59, 107, 0.3)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(14, DANGER_Y);
      ctx.lineTo(LOGICAL_W - 14, DANGER_Y);
      ctx.stroke();
      ctx.restore();

      // Aim dotted guide with 1 wall bounce preview
      if (stateRef.current === 'PLAYING' && !flyingRef.current) {
        ctx.save();
        ctx.fillStyle = 'rgba(184, 41, 92, 0.42)';
        let px = LAUNCHER_X;
        let py = LAUNCHER_Y;
        let vx = Math.cos(aimAngleRef.current);
        const vy = Math.sin(aimAngleRef.current);

        for (let stepIdx = 1; stepIdx <= 26; stepIdx++) {
          px += vx * 14;
          py += vy * 14;
          if (px <= BUBBLE_R) {
            px = BUBBLE_R + (BUBBLE_R - px);
            vx = Math.abs(vx);
          } else if (px >= LOGICAL_W - BUBBLE_R) {
            px = LOGICAL_W - BUBBLE_R - (px - (LOGICAL_W - BUBBLE_R));
            vx = -Math.abs(vx);
          }
          if (py < GRID_TOP) break;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.8, 3.8 - stepIdx * 0.08), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw grid bubbles
      const grid = gridRef.current;
      const shifted = shiftedRef.current;
      for (let r = 0; r < MAX_ROWS; r++) {
        const maxC = rowMaxCols(r, shifted);
        for (let c = 0; c < maxC; c++) {
          const cell = grid[r][c];
          if (!cell) continue;
          const pos = cellCenter(r, c, shifted);
          drawBubble(ctx, pos.x, pos.y, BUBBLE_R, cell.colorIdx);
        }
      }

      // Draw falling bubbles
      for (const b of fallingRef.current) {
        drawBubble(ctx, b.x, b.y, BUBBLE_R, b.colorIdx);
      }

      // Draw flying shot
      if (flyingRef.current) {
        drawBubble(
          ctx,
          flyingRef.current.x,
          flyingRef.current.y,
          BUBBLE_R,
          flyingRef.current.colorIdx,
        );
      }

      // Launcher barrel + base
      ctx.save();
      ctx.translate(LAUNCHER_X, LAUNCHER_Y);
      ctx.rotate(aimAngleRef.current + Math.PI / 2);
      ctx.fillStyle = '#9c3a62';
      ctx.beginPath();
      ctx.roundRect(-8, -32, 16, 26, 8);
      ctx.fill();
      ctx.restore();

      // Launcher pedestal
      ctx.fillStyle = 'rgba(223, 83, 130, 0.16)';
      ctx.beginPath();
      ctx.arc(LAUNCHER_X, LAUNCHER_Y, 28, 0, Math.PI * 2);
      ctx.fill();

      // Current loaded bubble
      if (stateRef.current === 'PLAYING' || stateRef.current === 'TITLE') {
        drawBubble(ctx, LAUNCHER_X, LAUNCHER_Y, BUBBLE_R, currentColorRef.current);

        // Next bubble preview badge on left
        ctx.fillStyle = 'rgba(125, 54, 85, 0.72)';
        ctx.font = '600 10px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('NEXT', 64, LAUNCHER_Y - 24);
        drawBubble(ctx, 64, LAUNCHER_Y + 2, 15, nextColorRef.current);
      }

      // Particles
      for (const p of particlesRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating score text
      for (const f of floatsRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, f.life);
        ctx.fillStyle = f.color;
        ctx.font = '700 14px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playSound, saveRecords]);

  return (
    <section
      aria-label="Sweetheart Bubble Shooter Game"
      className="mx-auto max-w-[780px] rounded-[28px] border border-[#f5d5e2] bg-gradient-to-br from-[#fffafc] to-[#fff1f6] p-5 shadow-[0_14px_34px_rgba(184,72,117,0.12)] sm:p-7"
    >
      {/* Header + Stats */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold tracking-[0.2em] text-[#b45b81] uppercase">
            Aim &amp; Match-3 · Infinite Levels
          </span>
          <h2 className="font-display text-2xl font-bold text-[#6a2c48] sm:text-3xl">
            Bubble Shooter 🫧
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f3ccdb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#7d3655] tabular-nums shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-[#c93b6b]" />
            <span>Lvl {level}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f3ccdb] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#7d3655] tabular-nums shadow-sm">
            <span>Score: {score}</span>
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

      {/* Controls / Push Indicator */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f4d4e1] bg-white/85 px-4 py-2.5 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#7d3655]">
          <span>Next Row Push:</span>
          <div className="flex items-center gap-1" aria-label={`${missesLeft} misses before new row`}>
            {Array.from({length: pushCapForLevel(level)}).map((_, idx) => (
              <span
                key={idx}
                className={`h-2.5 w-2.5 rounded-full transition-colors ${
                  idx < missesLeft ? 'bg-[#df5382]' : 'bg-[#f4d4e1]'
                }`}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={swapAmmo}
          disabled={gameState !== 'PLAYING'}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3 py-1 text-xs font-semibold text-[#7d3655] whitespace-nowrap transition-colors hover:border-[#df6798] hover:text-[#b8295c] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw className="h-3 w-3" />
          <span>Swap Bubble</span>
        </button>
      </div>

      {/* Canvas Arena */}
      <div className="relative mx-auto max-w-[460px] overflow-hidden rounded-3xl border-2 border-[#f2c8d8] bg-[#fff7fa] shadow-inner">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          onMouseMove={(e) => {
            if (stateRef.current === 'PLAYING') {
              updateAimFromClient(e.clientX, e.clientY);
            }
          }}
          onPointerDown={(e) => {
            if (stateRef.current !== 'PLAYING') return;
            updateAimFromClient(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (stateRef.current === 'PLAYING' && e.buttons > 0) {
              updateAimFromClient(e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => {
            if (stateRef.current !== 'PLAYING') return;
            updateAimFromClient(e.clientX, e.clientY);
            fireShot();
          }}
          className="block aspect-[480/560] w-full cursor-crosshair touch-none select-none"
        />

        {/* Overlay Menus */}
        {gameState !== 'PLAYING' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#fff5f9]/90 px-6 text-center backdrop-blur-[3px]">
            {gameState === 'TITLE' ? (
              <>
                <div className="mb-2 scale-90">
                  <BubuDuduDuo mood="happy" />
                </div>
                <h3 className="font-display text-2xl font-bold text-[#6a2c48]">
                  Sweetheart Bubble Shooter
                </h3>
                <p className="mt-2 max-w-[290px] text-sm text-[#7e4a61]">
                  Aim and bounce off walls to match 3+ bubbles! Drop hanging
                  clusters for bonus points, and use ★ Rainbow bubbles anywhere.
                </p>
                {bestLevel > 1 ? (
                  <p className="mt-2 text-xs font-semibold text-[#b8295c]">
                    Best Reached: Level {bestLevel} · {bestScore} pts
                  </p>
                ) : null}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => startLevel(1, 0)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_8px_20px_rgba(201,59,107,0.3)] transition-transform hover:-translate-y-0.5"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Start Level 1</span>
                  </button>
                  {bestLevel > 1 ? (
                    <button
                      type="button"
                      onClick={() => startLevel(bestLevel, 0)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-5 py-2.5 text-sm font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      <span>Resume Lvl {bestLevel}</span>
                    </button>
                  ) : null}
                </div>
              </>
            ) : gameState === 'LEVEL_CLEAR' ? (
              <>
                <div className="mb-2 scale-90">
                  <BubuDuduDuo mood="happy" />
                </div>
                <p className="text-xs font-semibold tracking-[0.2em] text-[#b8295c] uppercase">
                  Board Cleared!
                </p>
                <h3 className="font-display mt-1 text-3xl font-bold text-[#6a2c48]">
                  Level {level} Complete! 🎉
                </h3>
                <p className="mt-2 text-sm text-[#7e4a61]">
                  Total Score:{' '}
                  <span className="font-bold text-[#b8295c]">{score}</span>
                </p>
                <button
                  type="button"
                  onClick={() => startLevel(level + 1, score)}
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
                  Bubbles Reached the Line!
                </p>
                <h3 className="font-display mt-1 text-3xl font-bold text-[#6a2c48]">
                  Game Over 💗
                </h3>
                <p className="mt-2 text-sm text-[#7e4a61]">
                  Reached Level {level} · Final Score{' '}
                  <span className="font-bold text-[#b8295c]">{score}</span>
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => startLevel(level, 0)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_8px_20px_rgba(201,59,107,0.3)] transition-transform hover:-translate-y-0.5"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Retry Level {level}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startLevel(1, 0)}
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

      {/* Bottom Controls Hint */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#9c657d]">
          Move cursor or drag to aim, tap/click (or Space) to shoot! Press S or
          tap Swap to switch bubbles.
        </p>

        <button
          type="button"
          onClick={() => startLevel(level, 0)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#7d3655] whitespace-nowrap transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Restart Level</span>
        </button>
      </div>
    </section>
  );
}
