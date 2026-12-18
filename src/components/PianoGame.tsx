import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Music,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';

type PianoMode = 'tiles' | 'free';
type TilesState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

interface FallingTile {
  id: number;
  lane: number; // 0..3
  y: number; // percentage 0..100
  noteFreq: number;
  hit: boolean;
}

const BEST_PIANO_KEY = 'sweetheartPianoBest';

// Romantic melody note sequence (Canon-inspired sweet progression)
const MELODY_FREQS = [
  523.25, 493.88, 440.0, 392.0, 349.23, 329.63, 349.23, 392.0,
  523.25, 587.33, 659.25, 587.33, 523.25, 493.88, 440.0, 392.0,
];

const FREE_KEYS = [
  {note: 'C4', label: 'C', key: 'A', freq: 261.63, black: false},
  {note: 'C#4', label: 'C#', key: 'W', freq: 277.18, black: true},
  {note: 'D4', label: 'D', key: 'S', freq: 293.66, black: false},
  {note: 'D#4', label: 'D#', key: 'E', freq: 311.13, black: true},
  {note: 'E4', label: 'E', key: 'D', freq: 329.63, black: false},
  {note: 'F4', label: 'F', key: 'F', freq: 349.23, black: false},
  {note: 'F#4', label: 'F#', key: 'T', freq: 369.99, black: true},
  {note: 'G4', label: 'G', key: 'G', freq: 392.0, black: false},
  {note: 'G#4', label: 'G#', key: 'Y', freq: 415.3, black: true},
  {note: 'A4', label: 'A', key: 'H', freq: 440.0, black: false},
  {note: 'A#4', label: 'A#', key: 'U', freq: 466.16, black: true},
  {note: 'B4', label: 'B', key: 'J', freq: 493.88, black: false},
  {note: 'C5', label: 'C5', key: 'K', freq: 523.25, black: false},
];

const LANE_KEYS = ['D', 'F', 'J', 'K'];

export function PianoGame() {
  const [pianoMode, setPianoMode] = useState<PianoMode>('tiles');
  const [tilesState, setTilesState] = useState<TilesState>('TITLE_MENU');
  const [tiles, setTiles] = useState<FallingTile[]>([]);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_PIANO_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [muted, setMuted] = useState(false);
  const [activeFreeNote, setActiveFreeNote] = useState<string | null>(null);
  const [laneFlash, setLaneFlash] = useState<number | null>(null);

  const tilesStateRef = useRef<TilesState>('TITLE_MENU');
  const tilesRef = useRef<FallingTile[]>([]);
  const scoreRef = useRef(0);
  const noteIdxRef = useRef(0);
  const nextTileIdRef = useRef(1);
  const spawnTimerRef = useRef(0);
  const mutedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [speedMult, setSpeedMult] = useState(1.0);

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

  const playPianoNote = useCallback((freq: number, duration = 0.45) => {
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
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + duration);
      osc2.stop(now + duration);
    } catch {
      // Optional audio
    }
  }, []);

  const updateBest = useCallback((next: number) => {
    setBestScore((prev) => {
      if (next > prev) {
        try {
          localStorage.setItem(BEST_PIANO_KEY, String(next));
        } catch {
          // Ignore storage error
        }
        return next;
      }
      return prev;
    });
  }, []);

  const startTilesGame = useCallback(() => {
    scoreRef.current = 0;
    noteIdxRef.current = 0;
    spawnTimerRef.current = 0;
    const initialTile: FallingTile = {
      id: nextTileIdRef.current++,
      lane: Math.floor(Math.random() * 4),
      y: -18,
      noteFreq: MELODY_FREQS[0],
      hit: false,
    };
    tilesRef.current = [initialTile];
    setScore(0);
    setStreak(0);
    setSpeedMult(1.0);
    setTiles([initialTile]);
    tilesStateRef.current = 'PLAYING';
    setTilesState('PLAYING');
    playPianoNote(523.25, 0.35);
  }, [playPianoNote]);

  // Falling tiles game loop — gets faster with every hit!
  useEffect(() => {
    if (pianoMode !== 'tiles' || tilesState !== 'PLAYING') return;
    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.045, (now - last) / 1000);
      last = now;

      if (tilesStateRef.current !== 'PLAYING') return;

      // Noticeable acceleration on every hit (up to 4.5x base tempo!)
      const baseSpeed = 30;
      const speedPctPerSec = Math.min(135, baseSpeed + scoreRef.current * 1.6);
      const spawnInterval = 22.5 / speedPctPerSec;
      spawnTimerRef.current += dt;

      let missed = false;
      const updated = tilesRef.current
        .map((t) => ({...t, y: t.y + speedPctPerSec * dt}))
        .filter((t) => {
          if (!t.hit && t.y > 100) {
            missed = true;
            return false;
          }
          return t.y <= 112;
        });

      if (spawnTimerRef.current >= spawnInterval) {
        spawnTimerRef.current = 0;
        noteIdxRef.current = (noteIdxRef.current + 1) % MELODY_FREQS.length;
        const prevLane =
          updated.length > 0 ? updated[updated.length - 1].lane : -1;
        let lane = Math.floor(Math.random() * 4);
        if (lane === prevLane) {
          lane = (lane + 1 + Math.floor(Math.random() * 2)) % 4;
        }
        updated.push({
          id: nextTileIdRef.current++,
          lane,
          y: -22,
          noteFreq: MELODY_FREQS[noteIdxRef.current],
          hit: false,
        });
      }

      tilesRef.current = updated;
      setTiles(updated);

      if (missed) {
        tilesStateRef.current = 'GAME_OVER';
        setTilesState('GAME_OVER');
        playPianoNote(196, 0.35);
        return;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [pianoMode, playPianoNote, tilesState]);

  const hitLane = useCallback(
    (laneIndex: number) => {
      if (pianoMode !== 'tiles' || tilesStateRef.current !== 'PLAYING') return;
      setLaneFlash(laneIndex);
      window.setTimeout(
        () => setLaneFlash((curr) => (curr === laneIndex ? null : curr)),
        120,
      );

      const curr = tilesRef.current;
      let targetIdx = -1;
      let maxY = -999;
      curr.forEach((t, idx) => {
        if (!t.hit && t.lane === laneIndex && t.y > -16 && t.y > maxY) {
          maxY = t.y;
          targetIdx = idx;
        }
      });

      if (targetIdx === -1) {
        tilesStateRef.current = 'GAME_OVER';
        setTilesState('GAME_OVER');
        playPianoNote(196, 0.35);
        return;
      }

      const hitTile = curr[targetIdx];
      playPianoNote(hitTile.noteFreq, 0.45);
      scoreRef.current += 1;
      const nextSpeed = Math.min(135, 30 + scoreRef.current * 1.6);
      setScore(scoreRef.current);
      setStreak((s) => s + 1);
      setSpeedMult(Number((nextSpeed / 30).toFixed(1)));
      updateBest(scoreRef.current);

      const nextTiles = curr.map((t, idx) =>
        idx === targetIdx ? {...t, hit: true} : t,
      );
      tilesRef.current = nextTiles;
      setTiles(nextTiles);
    },
    [pianoMode, playPianoNote, updateBest],
  );

  // Keyboard bindings for both Piano Tiles (D F J K) and Free Piano
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const upper = e.key.toUpperCase();

      if (pianoMode === 'tiles' && tilesStateRef.current === 'PLAYING') {
        const laneIdx = LANE_KEYS.indexOf(upper);
        if (laneIdx !== -1) {
          e.preventDefault();
          hitLane(laneIdx);
        }
      } else if (pianoMode === 'free') {
        const keyObj = FREE_KEYS.find((k) => k.key === upper);
        if (keyObj) {
          e.preventDefault();
          setActiveFreeNote(keyObj.note);
          playPianoNote(keyObj.freq, 0.55);
          window.setTimeout(() => {
            setActiveFreeNote((curr) => (curr === keyObj.note ? null : curr));
          }, 180);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hitLane, pianoMode, playPianoNote]);

  const whiteKeys = FREE_KEYS.filter((k) => !k.black);
  const blackKeys = FREE_KEYS.filter((k) => k.black);

  // Map black key left positions relative to the 8 white keys
  const blackOffsets: Record<string, string> = {
    'C#4': '10.2%',
    'D#4': '22.8%',
    'F#4': '47.8%',
    'G#4': '60.4%',
    'A#4': '72.9%',
  };

  return (
    <section id="pianoGameSection" className="mt-4">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            Music &amp; Rhythm
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold italic text-[#6a2c48] sm:text-4xl">
            Sweetheart Piano 🎹
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-[#f2c8d8] bg-white p-1">
            <button
              type="button"
              onClick={() => {
                setPianoMode('tiles');
                tilesStateRef.current = 'TITLE_MENU';
                setTilesState('TITLE_MENU');
              }}
              className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                pianoMode === 'tiles'
                  ? 'bg-[#c93b6b] text-white'
                  : 'text-[#7d3655] hover:text-[#b8295c]'
              }`}
            >
              Piano Tiles
            </button>
            <button
              type="button"
              onClick={() => {
                setPianoMode('free');
                tilesStateRef.current = 'TITLE_MENU';
                setTilesState('TITLE_MENU');
              }}
              className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                pianoMode === 'free'
                  ? 'bg-[#c93b6b] text-white'
                  : 'text-[#7d3655] hover:text-[#b8295c]'
              }`}
            >
              Free Piano
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 py-2 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span>{muted ? 'Muted' : 'Sound'}</span>
          </button>
        </div>
      </div>

      <div className="rounded-[28px] border border-[#f5d5e1] bg-white/95 p-4 shadow-[0_14px_40px_rgba(184,72,117,0.09)] sm:p-6">
        {pianoMode === 'tiles' ? (
          <>
            {/* HUD */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f6dce6] bg-[#fff7fa] px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-5 sm:gap-6">
                <div>
                  <span className="text-xs text-[#9c657d]">Notes Hit</span>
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
                  <span className="text-xs text-[#9c657d]">Streak</span>
                  <p className="font-bold text-[#c93b6b] tabular-nums">{streak}</p>
                </div>
                <div>
                  <span className="text-xs text-[#9c657d]">Speed</span>
                  <p className="font-bold text-[#b8295c] tabular-nums">{speedMult.toFixed(1)}x</p>
                </div>
              </div>

              <span className="text-xs text-[#8e536d]">
                Tap tiles or press <strong className="text-[#6a2c48]">D · F · J · K</strong>
              </span>
            </div>

            {/* 4-Lane Piano Tiles Arena */}
            <div className="relative mx-auto h-[420px] w-full max-w-[460px] overflow-hidden rounded-[22px] border border-[#f3c6d7] bg-gradient-to-b from-[#2b1120] to-[#1b0a14] shadow-inner select-none">
              {/* 4 Vertical Lanes */}
              <div className="grid h-full grid-cols-4">
                {[0, 1, 2, 3].map((lane) => (
                  <button
                    key={lane}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      hitLane(lane);
                    }}
                    aria-label={`Piano lane ${lane + 1}`}
                    className={`relative h-full cursor-pointer border-r border-white/10 transition-colors last:border-r-0 ${
                      laneFlash === lane ? 'bg-pink-300/15' : 'bg-transparent'
                    }`}
                  >
                    <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-bold text-white/75">
                      {LANE_KEYS[lane]}
                    </span>
                  </button>
                ))}
              </div>

              {/* Falling Tiles */}
              {tiles.map((tile) => (
                <div
                  key={tile.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    hitLane(tile.lane);
                  }}
                  style={{
                    left: `${tile.lane * 25 + 1.5}%`,
                    top: `${tile.y}%`,
                    width: '22%',
                    height: '20%',
                  }}
                  className={`absolute flex cursor-pointer items-center justify-center rounded-xl border transition-opacity duration-150 ${
                    tile.hit
                      ? 'pointer-events-none scale-95 border-pink-200 bg-pink-300/30 opacity-0'
                      : 'border-[#ffdbe9] bg-gradient-to-b from-[#fffdfd] via-[#ffe6f0] to-[#df6798] shadow-[0_8px_20px_rgba(223,103,152,0.45)]'
                  }`}
                >
                  <Music className="h-5 w-5 text-[#8d2c54]" />
                </div>
              ))}

              {/* Title Overlay */}
              {tilesState === 'TITLE_MENU' ? (
                <div className="animate-pop-in absolute inset-0 flex flex-col items-center justify-center bg-[#240f1b]/82 px-6 text-center backdrop-blur-sm">
                  <p className="text-[11px] font-semibold tracking-[0.22em] text-[#f5b3cb] uppercase">
                    Rhythm Melody Challenge
                  </p>
                  <h3 className="mt-2 font-display text-4xl font-bold italic text-white">
                    Piano Tiles 🎹
                  </h3>
                  <p className="mt-2 max-w-xs text-sm text-[#f7d8e4]">
                    Tap each falling rose tile before it reaches the bottom to play a sweet melody. Don&apos;t tap an empty lane!
                  </p>
                  <button
                    type="button"
                    onClick={startTilesGame}
                    className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-7 py-3 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(201,59,107,0.4)] transition-transform hover:-translate-y-0.5"
                  >
                    <Play className="h-4 w-4" />
                    <span>Start Playing</span>
                  </button>
                </div>
              ) : null}

              {/* Game Over Overlay */}
              {tilesState === 'GAME_OVER' ? (
                <div className="animate-pop-in absolute inset-0 flex flex-col items-center justify-center bg-[#240f1b]/86 px-6 text-center backdrop-blur-sm">
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#f5b3cb] uppercase">
                    Sweet Performance!
                  </p>
                  <h3 className="mt-2 font-display text-3xl font-bold italic text-white">
                    Game Over 🎹💗
                  </h3>
                  <p className="mt-2 text-base font-semibold text-[#ffdce9] tabular-nums">
                    Notes Hit: {score} · Best: {bestScore}
                  </p>
                  <button
                    type="button"
                    onClick={startTilesGame}
                    className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-7 py-3 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(201,59,107,0.4)] transition-transform hover:-translate-y-0.5"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Play Again</span>
                  </button>
                </div>
              ) : null}
            </div>
          </>
        ) : (
          /* Free Play Piano Keyboard */
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#f6dce6] bg-[#fff7fa] px-4 py-3 text-xs text-[#7f4e64]">
              <span>
                Tap any key or use your computer keyboard (<strong className="text-[#6a2c48]">A S D F G H J K</strong>) to play your own song! 🎶
              </span>
              <span className="font-semibold text-[#b8295c]">
                {activeFreeNote ? `Playing: ${activeFreeNote}` : 'Ready to play ♡'}
              </span>
            </div>

            <div className="relative mx-auto h-56 w-full max-w-[640px] rounded-2xl border border-[#ebafc6] bg-[#2a111f] p-3 shadow-inner select-none">
              <div className="relative grid h-full grid-cols-8 gap-1.5">
                {whiteKeys.map((k) => {
                  const active = activeFreeNote === k.note;
                  return (
                    <button
                      key={k.note}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setActiveFreeNote(k.note);
                        playPianoNote(k.freq, 0.55);
                      }}
                      onPointerUp={() => setActiveFreeNote(null)}
                      onPointerLeave={() => setActiveFreeNote(null)}
                      className={`flex h-full cursor-pointer flex-col items-center justify-end rounded-b-xl border pb-3 transition-all duration-75 ${
                        active
                          ? 'translate-y-0.5 border-[#df6798] bg-[#ffe3ee] shadow-inner'
                          : 'border-[#f3d4e0] bg-gradient-to-b from-white to-[#fff5f9] shadow-md hover:bg-[#fff0f6]'
                      }`}
                    >
                      <span className="text-xs font-bold text-[#6a2c48]">{k.label}</span>
                      <span className="mt-0.5 text-[10px] font-medium text-[#ad778e]">
                        {k.key}
                      </span>
                    </button>
                  );
                })}

                {blackKeys.map((k) => {
                  const active = activeFreeNote === k.note;
                  return (
                    <button
                      key={k.note}
                      type="button"
                      style={{left: blackOffsets[k.note]}}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setActiveFreeNote(k.note);
                        playPianoNote(k.freq, 0.55);
                      }}
                      onPointerUp={() => setActiveFreeNote(null)}
                      onPointerLeave={() => setActiveFreeNote(null)}
                      className={`absolute top-0 z-10 flex h-[58%] w-[8.5%] cursor-pointer flex-col items-center justify-end rounded-b-lg border pb-2 transition-all duration-75 ${
                        active
                          ? 'translate-y-0.5 border-[#f4a4c2] bg-[#9e355f]'
                          : 'border-[#4a1e34] bg-gradient-to-b from-[#4e2238] to-[#2b101e] shadow-lg'
                      }`}
                    >
                      <span className="text-[10px] font-semibold text-pink-100">
                        {k.key}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
