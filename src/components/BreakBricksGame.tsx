import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Infinity as InfinityIcon,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
  row: number;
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

const LOGICAL_W = 640;
const LOGICAL_H = 440;
const BASE_PADDLE_W = 108;
const MIN_PADDLE_W = 68;
const PADDLE_H = 14;
const PADDLE_Y = LOGICAL_H - 34;
const BALL_R = 8;
const BEST_SCORE_KEY = 'sweetheartBreakBricksBest';

const ROW_COLORS = [
  '#c93b6b',
  '#df6798',
  '#f08da8',
  '#f4b19c',
  '#f9d5e2',
  '#e05387',
  '#f2a2bf',
];

function getPaddleWidth(level: number): number {
  return Math.max(MIN_PADDLE_W, BASE_PADDLE_W - (level - 1) * 4);
}

function buildBricks(level: number): Brick[] {
  const cols = level >= 5 ? 9 : 8;
  const rows = Math.min(7, 4 + Math.floor((level - 1) / 2));
  const padX = 24;
  const gap = 7;
  const totalW = LOGICAL_W - padX * 2 - gap * (cols - 1);
  const brickW = totalW / cols;
  const brickH = rows >= 6 ? 19 : 22;
  const startY = 46;

  const list: Brick[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Varied procedural gaps on higher levels while keeping density high
      if (level >= 3 && level % 2 === 1 && r === rows - 1 && (c === 0 || c === cols - 1)) {
        continue;
      }
      if (level >= 4 && level % 3 === 0 && r === 2 && (c === 3 || c === 4)) {
        continue;
      }

      let hp = 1;
      if (level >= 2 && r === 0) hp = 2;
      if (level >= 3 && r === 1 && (c + level) % 2 === 0) hp = 2;
      if (level >= 4 && r === 0 && (c + r) % 2 === 0) hp = 3;
      if (level >= 6 && r <= 2) hp = Math.max(hp, 2);
      if (level >= 8 && r === 0) hp = 3;
      if (level >= 10 && r <= 1) hp = 3;

      list.push({
        x: padX + c * (brickW + gap),
        y: startY + r * (brickH + gap),
        w: brickW,
        h: brickH,
        hp,
        maxHp: hp,
        color: ROW_COLORS[r % ROW_COLORS.length],
        row: r,
      });
    }
  }
  return list;
}

export function BreakBricksGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_SCORE_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [levelBanner, setLevelBanner] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);

  const stateRef = useRef<GameState>('TITLE_MENU');
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const levelRef = useRef(1);
  const mutedRef = useRef(false);
  const paddleWRef = useRef(BASE_PADDLE_W);
  const bannerTimerRef = useRef<number | null>(null);

  const paddleXRef = useRef((LOGICAL_W - BASE_PADDLE_W) / 2);
  const ballRef = useRef({
    x: LOGICAL_W / 2,
    y: PADDLE_Y - BALL_R - 2,
    vx: 3.6,
    vy: -4.2,
  });
  const trailRef = useRef<Array<{x: number; y: number}>>([]);
  const bricksRef = useRef<Brick[]>(buildBricks(1));
  const particlesRef = useRef<Particle[]>([]);
  const keysRef = useRef<{left: boolean; right: boolean}>({
    left: false,
    right: false,
  });
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        if (stateRef.current === 'PLAYING') {
          stateRef.current = 'PAUSED';
          setGameState('PAUSED');
        }
        if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
          void audioCtxRef.current.suspend();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onVisibility);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const showLevelUpBanner = useCallback((lvl: number) => {
    setLevelBanner(lvl);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setLevelBanner(null);
    }, 1400);
  }, []);

  const playTone = useCallback((freq: number, dur = 0.08, type: OscillatorType = 'sine') => {
    if (mutedRef.current) return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as {webkitAudioContext: typeof AudioContext})
            .webkitAudioContext;
        if (!AudioCtor) return;
        audioCtxRef.current = new AudioCtor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Audio playback optional
    }
  }, []);

  const updateBestScore = useCallback((nextScore: number) => {
    setBestScore((prev) => {
      if (nextScore > prev) {
        try {
          localStorage.setItem(BEST_SCORE_KEY, String(nextScore));
        } catch {
          // Ignore storage error
        }
        return nextScore;
      }
      return prev;
    });
  }, []);

  const resetBallOnPaddle = useCallback((lvl: number) => {
    const pw = getPaddleWidth(lvl);
    paddleWRef.current = pw;
    // Speed scales up steadily every level up to a crisp playable ceiling
    const speedBoost = Math.min(2.15, 1 + (lvl - 1) * 0.13);
    const dir = Math.random() > 0.5 ? 1 : -1;
    paddleXRef.current = (LOGICAL_W - pw) / 2;
    ballRef.current = {
      x: LOGICAL_W / 2,
      y: PADDLE_Y - BALL_R - 2,
      vx: 3.4 * speedBoost * dir,
      vy: -4.2 * speedBoost,
    };
    trailRef.current = [];
  }, []);

  const startNewGame = useCallback(() => {
    scoreRef.current = 0;
    livesRef.current = 3;
    levelRef.current = 1;
    bricksRef.current = buildBricks(1);
    particlesRef.current = [];
    resetBallOnPaddle(1);
    setScore(0);
    setLives(3);
    setLevel(1);
    showLevelUpBanner(1);
    stateRef.current = 'PLAYING';
    setGameState('PLAYING');
    playTone(523.25, 0.12, 'triangle');
  }, [playTone, resetBallOnPaddle, showLevelUpBanner]);

  const togglePause = useCallback(() => {
    if (stateRef.current === 'PLAYING') {
      stateRef.current = 'PAUSED';
      setGameState('PAUSED');
    } else if (stateRef.current === 'PAUSED') {
      stateRef.current = 'PLAYING';
      setGameState('PLAYING');
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = true;
      } else if (e.key === ' ' || e.key === 'Escape') {
        if (stateRef.current === 'PLAYING' || stateRef.current === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [togglePause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    let rafId = 0;

    const spawnParticles = (x: number, y: number, color: string) => {
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
        const speed = 1.5 + Math.random() * 2.6;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          color,
          size: 3 + Math.random() * 3,
        });
      }
    };

    const drawRoundedRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
    ) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    };

    const stepAndDraw = () => {
      ctx.save();
      ctx.scale(dpr, dpr);

      const pw = paddleWRef.current;

      if (stateRef.current === 'PLAYING') {
        const keySpeed = 7.8 + Math.min(3, (levelRef.current - 1) * 0.35);
        if (keysRef.current.left) {
          paddleXRef.current = Math.max(10, paddleXRef.current - keySpeed);
        }
        if (keysRef.current.right) {
          paddleXRef.current = Math.min(
            LOGICAL_W - pw - 10,
            paddleXRef.current + keySpeed,
          );
        }

        const ball = ballRef.current;
        trailRef.current.push({x: ball.x, y: ball.y});
        if (trailRef.current.length > 8) trailRef.current.shift();

        // Sub-step movement when fast at high levels so ball never tunnels bricks
        const steps = Math.hypot(ball.vx, ball.vy) > 7 ? 2 : 1;
        for (let s = 0; s < steps; s++) {
          ball.x += ball.vx / steps;
          ball.y += ball.vy / steps;

          if (ball.x - BALL_R <= 0) {
            ball.x = BALL_R;
            ball.vx = Math.abs(ball.vx);
            playTone(340, 0.05);
          } else if (ball.x + BALL_R >= LOGICAL_W) {
            ball.x = LOGICAL_W - BALL_R;
            ball.vx = -Math.abs(ball.vx);
            playTone(340, 0.05);
          }

          if (ball.y - BALL_R <= 0) {
            ball.y = BALL_R;
            ball.vy = Math.abs(ball.vy);
            playTone(340, 0.05);
          }

          const px = paddleXRef.current;
          if (
            ball.vy > 0 &&
            ball.y + BALL_R >= PADDLE_Y &&
            ball.y - BALL_R <= PADDLE_Y + PADDLE_H &&
            ball.x >= px - BALL_R &&
            ball.x <= px + pw + BALL_R
          ) {
            const hitOffset = (ball.x - (px + pw / 2)) / (pw / 2);
            const clamped = Math.max(-0.92, Math.min(0.92, hitOffset));
            const speed = Math.min(11.2, Math.hypot(ball.vx, ball.vy) * 1.008);
            ball.vx = speed * clamped;
            ball.vy = -Math.sqrt(Math.max(9, speed * speed - ball.vx * ball.vx));
            ball.y = PADDLE_Y - BALL_R - 1;
            playTone(440, 0.07, 'triangle');
          }

          const bricks = bricksRef.current;
          for (let i = bricks.length - 1; i >= 0; i--) {
            const b = bricks[i];
            const closestX = Math.max(b.x, Math.min(ball.x, b.x + b.w));
            const closestY = Math.max(b.y, Math.min(ball.y, b.y + b.h));
            const dx = ball.x - closestX;
            const dy = ball.y - closestY;

            if (dx * dx + dy * dy <= BALL_R * BALL_R) {
              const overlapLeft = ball.x + BALL_R - b.x;
              const overlapRight = b.x + b.w - (ball.x - BALL_R);
              const overlapTop = ball.y + BALL_R - b.y;
              const overlapBottom = b.y + b.h - (ball.y - BALL_R);
              const minOverlapX = Math.min(overlapLeft, overlapRight);
              const minOverlapY = Math.min(overlapTop, overlapBottom);

              if (minOverlapX < minOverlapY) {
                ball.vx = -ball.vx;
              } else {
                ball.vy = -ball.vy;
              }

              b.hp -= 1;
              const earned = (b.hp <= 0 ? 15 + (6 - b.row) * 4 : 6) * levelRef.current;
              scoreRef.current += earned;
              setScore(scoreRef.current);
              updateBestScore(scoreRef.current);

              spawnParticles(b.x + b.w / 2, b.y + b.h / 2, b.color);
              playTone(520 + (6 - b.row) * 60, 0.08, 'sine');

              if (b.hp <= 0) {
                bricks.splice(i, 1);
              }
              break;
            }
          }
        }

        // Infinite level progression with increasing difficulty!
        if (bricksRef.current.length === 0) {
          levelRef.current += 1;
          const nextLvl = levelRef.current;
          setLevel(nextLvl);
          bricksRef.current = buildBricks(nextLvl);
          resetBallOnPaddle(nextLvl);
          showLevelUpBanner(nextLvl);
          playTone(659.25, 0.16, 'triangle');
        }

        if (ball.y - BALL_R > LOGICAL_H) {
          livesRef.current -= 1;
          setLives(livesRef.current);
          playTone(210, 0.18, 'sawtooth');
          if (livesRef.current <= 0) {
            stateRef.current = 'GAME_OVER';
            setGameState('GAME_OVER');
          } else {
            resetBallOnPaddle(levelRef.current);
          }
        }
      }

      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.035;
        if (p.life <= 0) particlesRef.current.splice(i, 1);
      }

      // Draw Arena Background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      bgGrad.addColorStop(0, '#2a111f');
      bgGrad.addColorStop(1, '#1d0b15');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      const glow = ctx.createRadialGradient(
        LOGICAL_W / 2,
        LOGICAL_H * 0.25,
        20,
        LOGICAL_W / 2,
        LOGICAL_H * 0.35,
        280,
      );
      glow.addColorStop(0, 'rgba(223, 103, 152, 0.16)');
      glow.addColorStop(1, 'rgba(223, 103, 152, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Draw Bricks
      for (const b of bricksRef.current) {
        drawRoundedRect(b.x, b.y, b.w, b.h, 6);
        ctx.fillStyle = b.color;
        ctx.fill();

        drawRoundedRect(b.x + 2, b.y + 2, b.w - 4, b.h * 0.38, 4);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fill();

        if (b.hp >= 2) {
          drawRoundedRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, 6);
          ctx.strokeStyle = b.hp === 3 ? '#ffd166' : '#ffe9f2';
          ctx.lineWidth = b.hp === 3 ? 2.4 : 1.8;
          ctx.stroke();
        }
      }

      for (const p of particlesRef.current) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      trailRef.current.forEach((pt, idx) => {
        const alpha = ((idx + 1) / trailRef.current.length) * 0.28;
        ctx.fillStyle = `rgba(255, 212, 229, ${alpha})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, BALL_R * (0.5 + idx * 0.05), 0, Math.PI * 2);
        ctx.fill();
      });

      const ball = ballRef.current;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = '#fff9fb';
      ctx.shadowColor = '#f48cb3';
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;

      const px = paddleXRef.current;
      drawRoundedRect(px, PADDLE_Y, pw, PADDLE_H, 999);
      const padGrad = ctx.createLinearGradient(px, PADDLE_Y, px + pw, PADDLE_Y);
      padGrad.addColorStop(0, '#f9c5d8');
      padGrad.addColorStop(0.5, '#ffffff');
      padGrad.addColorStop(1, '#f9c5d8');
      ctx.fillStyle = padGrad;
      ctx.shadowColor = 'rgba(223, 103, 152, 0.5)';
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.restore();
      rafId = requestAnimationFrame(stepAndDraw);
    };

    rafId = requestAnimationFrame(stepAndDraw);
    return () => cancelAnimationFrame(rafId);
  }, [playTone, resetBallOnPaddle, showLevelUpBanner, updateBestScore]);

  const movePaddleToClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = LOGICAL_W / rect.width;
    const pw = paddleWRef.current;
    const targetX = (clientX - rect.left) * ratio - pw / 2;
    paddleXRef.current = Math.max(10, Math.min(LOGICAL_W - pw - 10, targetX));
  };

  return (
    <section id="breakBricksSection" className="mt-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            Endless Arcade Mode
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold italic text-[#6a2c48] sm:text-4xl">
            Break Bricks
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 py-2 text-xs font-semibold text-[#7d3655] transition-all hover:border-[#df6798] hover:text-[#b8295c]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span>{muted ? 'Muted' : 'Sound'}</span>
          </button>

          {gameState === 'PLAYING' || gameState === 'PAUSED' ? (
            <>
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 py-2 text-xs font-semibold text-[#7d3655] transition-all hover:border-[#df6798] hover:text-[#b8295c]"
              >
                {gameState === 'PAUSED' ? (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={startNewGame}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 py-2 text-xs font-semibold text-[#7d3655] transition-all hover:border-[#df6798] hover:text-[#b8295c]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div className="rounded-[28px] border border-[#f5d5e1] bg-white/95 p-4 shadow-[0_14px_40px_rgba(184,72,117,0.09)] sm:p-6">
        {/* Game HUD Strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f6dce6] bg-[#fff7fa] px-4 py-3 text-sm">
          <div className="flex items-center gap-5">
            <div>
              <span className="text-xs text-[#9c657d]">Score</span>
              <p className="font-bold text-[#6a2c48] tabular-nums">{score}</p>
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-xs text-[#9c657d]">
                <Trophy className="h-3 w-3 text-[#c93b6b]" />
                Best
              </span>
              <p className="font-bold text-[#6a2c48] tabular-nums">{bestScore}</p>
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-xs text-[#9c657d]">
                Level · <InfinityIcon className="h-3 w-3 text-[#c93b6b]" />
              </span>
              <p className="font-bold text-[#6a2c48] tabular-nums">{level}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5" aria-label={`Lives: ${lives}`}>
            <span className="mr-1 text-xs text-[#9c657d]">Lives</span>
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`text-base transition-opacity ${
                  idx < lives ? 'opacity-100' : 'opacity-25'
                }`}
              >
                💗
              </span>
            ))}
          </div>
        </div>

        {/* Game Canvas Container */}
        <div className="relative mx-auto aspect-[16/11] w-full max-w-[680px] overflow-hidden rounded-[22px] border border-[#f3c6d7] shadow-inner">
          <canvas
            ref={canvasRef}
            onPointerMove={(e) => {
              if (stateRef.current === 'PLAYING') {
                movePaddleToClientX(e.clientX);
              }
            }}
            onTouchMove={(e) => {
              if (stateRef.current === 'PLAYING' && e.touches[0]) {
                movePaddleToClientX(e.touches[0].clientX);
              }
            }}
            className="block h-full w-full touch-none cursor-ew-resize"
          />

          {/* Level Up Floating Badge */}
          {levelBanner !== null && gameState === 'PLAYING' ? (
            <div className="animate-pop-in pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-full border border-white/25 bg-[#7d3152]/90 px-4 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-sm">
              Level {levelBanner} {levelBanner > 1 ? '· Faster & Harder!' : ''}
            </div>
          ) : null}

          {/* Title Menu Overlay */}
          {gameState === 'TITLE_MENU' ? (
            <div className="animate-pop-in absolute inset-0 flex flex-col items-center justify-center bg-[#240f1b]/80 px-6 text-center backdrop-blur-sm">
              <p className="text-[11px] font-semibold tracking-[0.22em] text-[#f5b3cb] uppercase">
                Infinite Levels · Scaling Difficulty
              </p>
              <h3 className="mt-2 font-display text-4xl font-bold italic text-white sm:text-5xl">
                Break Bricks
              </h3>
              <p className="mt-2 max-w-sm text-sm text-[#f7d8e4]">
                Move your mouse, drag on screen, or use the arrow keys. Every level gets faster with tougher bricks and a narrower paddle!
              </p>
              <button
                type="button"
                onClick={startNewGame}
                className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-7 py-3 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(201,59,107,0.4)] transition-transform hover:-translate-y-0.5"
              >
                <Play className="h-4 w-4" />
                <span>Start Game</span>
              </button>
            </div>
          ) : null}

          {/* Pause Overlay */}
          {gameState === 'PAUSED' ? (
            <div className="animate-pop-in absolute inset-0 flex flex-col items-center justify-center bg-[#240f1b]/75 px-6 text-center backdrop-blur-sm">
              <h3 className="font-display text-3xl font-bold italic text-white">
                Game Paused
              </h3>
              <div className="mt-5 flex gap-3">
                <button
                  type="button"
                  onClick={togglePause}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 py-2.5 text-sm font-semibold text-white shadow-lg"
                >
                  <Play className="h-4 w-4" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Restart</span>
                </button>
              </div>
            </div>
          ) : null}

          {/* Game Over Overlay */}
          {gameState === 'GAME_OVER' ? (
            <div className="animate-pop-in absolute inset-0 flex flex-col items-center justify-center bg-[#240f1b]/85 px-6 text-center backdrop-blur-sm">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#f5b3cb] uppercase">
                Reached Level {level}
              </p>
              <h3 className="mt-2 font-display text-3xl font-bold italic text-white sm:text-4xl">
                Game Over 💗
              </h3>
              <p className="mt-2 text-base font-semibold text-[#ffdce9] tabular-nums">
                Score: {score} · Best: {bestScore}
              </p>
              <button
                type="button"
                onClick={startNewGame}
                className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-7 py-3 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(201,59,107,0.4)] transition-transform hover:-translate-y-0.5"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Touch Arrow Buttons for Mobile Convenience */}
        <div className="mt-4 flex items-center justify-center gap-4 md:hidden">
          <button
            type="button"
            onPointerDown={() => {
              keysRef.current.left = true;
            }}
            onPointerUp={() => {
              keysRef.current.left = false;
            }}
            onPointerLeave={() => {
              keysRef.current.left = false;
            }}
            onPointerCancel={() => {
              keysRef.current.left = false;
            }}
            aria-label="Move paddle left"
            className="grid h-12 w-24 touch-none cursor-pointer place-items-center rounded-2xl border border-[#f2c8d8] bg-[#fff4f8] text-[#7d3655] active:bg-[#ffe2ed]"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            type="button"
            onPointerDown={() => {
              keysRef.current.right = true;
            }}
            onPointerUp={() => {
              keysRef.current.right = false;
            }}
            onPointerLeave={() => {
              keysRef.current.right = false;
            }}
            onPointerCancel={() => {
              keysRef.current.right = false;
            }}
            aria-label="Move paddle right"
            className="grid h-12 w-24 touch-none cursor-pointer place-items-center rounded-2xl border border-[#f2c8d8] bg-[#fff4f8] text-[#7d3655] active:bg-[#ffe2ed]"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
      </div>
    </section>
  );
}
