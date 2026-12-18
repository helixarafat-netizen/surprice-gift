import {memo, useEffect, useRef} from 'react';

const EMOJI_POOL = [
  '❤️',
  '💗',
  '💕',
  '💖',
  '🌸',
  '🦋',
  '🧸',
  '🌷',
  '✨',
  '🥰',
];

interface EmojiParticle {
  id: number;
  emoji: string;
  size: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRiseSpeed: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  rot: number;
  rotSpeed: number;
  baseOpacity: number;
  opacity: number;
  scale: number;
  targetScale: number;
  releasedBoost: number;
  dragged: boolean;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function getParticleCount(): number {
  if (typeof window === 'undefined') return 14;
  return window.innerWidth < 640 ? 12 : 18;
}

export const FloatingStickers = memo(function FloatingStickers() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const particlesRef = useRef<EmojiParticle[]>([]);
  const count = getParticleCount();

  // Keep a stable initial emoji list for rendering DOM nodes once
  const emojiSeeds = useRef<Array<{id: number; emoji: string; size: number}>>(
    Array.from({length: count}, (_, i) => ({
      id: i,
      emoji: EMOJI_POOL[i % EMOJI_POOL.length],
      size: i % 3 === 0 ? 28 : i % 2 === 0 ? 24 : 21,
    })),
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const width = window.innerWidth || 1024;
    const height = window.innerHeight || 768;

    const initParticles = (): EmojiParticle[] =>
      emojiSeeds.current.map((seed, idx) => {
        const laneWidth = width / Math.max(1, emojiSeeds.current.length);
        const startX =
          laneWidth * idx + randomBetween(laneWidth * 0.15, laneWidth * 0.85);
        const baseRiseSpeed = randomBetween(14, 28); // very slow, soft upward drift (px/s)
        return {
          id: seed.id,
          emoji: seed.emoji,
          size: seed.size,
          x: Math.max(16, Math.min(width - 44, startX)),
          y: randomBetween(20, height - 20),
          vx: 0,
          vy: -baseRiseSpeed,
          baseRiseSpeed,
          swayAmp: randomBetween(10, 22),
          swayFreq: randomBetween(0.35, 0.72),
          swayPhase: randomBetween(0, Math.PI * 2),
          rot: randomBetween(-14, 14),
          rotSpeed: randomBetween(-8, 8),
          baseOpacity: randomBetween(0.62, 0.9),
          opacity: randomBetween(0.62, 0.9),
          scale: 1,
          targetScale: 1,
          releasedBoost: 0,
          dragged: false,
        };
      });

    particlesRef.current = initParticles();

    let viewportW = width;
    let viewportH = height;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedSec = 0;
    let paused = document.hidden;

    // Active drag tracking (strictly only when user directly grabs an emoji)
    let grabbedId: number | null = null;
    let grabbedPointerId: number | null = null;
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    let lastDragX = 0;

    const applyTransform = (p: EmojiParticle, el: HTMLButtonElement | null) => {
      if (!el) return;
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${p.rot.toFixed(1)}deg) scale(${p.scale.toFixed(3)})`;
      el.style.opacity = p.opacity.toFixed(3);
    };

    // Draw initial positions immediately
    particlesRef.current.forEach((p, idx) => applyTransform(p, itemRefs.current[idx]));

    const onResize = () => {
      viewportW = window.innerWidth || viewportW;
      viewportH = window.innerHeight || viewportH;
      for (const p of particlesRef.current) {
        if (p.x > viewportW - 20) p.x = randomBetween(16, Math.max(40, viewportW - 44));
        if (p.y > viewportH + 60) p.y = randomBetween(20, viewportH);
      }
    };

    const onVisibilityChange = () => {
      paused = document.hidden;
      if (!paused) {
        lastTime = performance.now();
      }
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      if (grabbedId === null || grabbedPointerId !== e.pointerId) return;
      const p = particlesRef.current[grabbedId];
      if (!p) return;

      const dx = e.clientX - lastDragX;
      lastDragX = e.clientX;
      const rawX = e.clientX - grabOffsetX;
      const rawY = e.clientY - grabOffsetY;
      const targetX = Math.max(4, Math.min(viewportW - 40, rawX));
      const targetY = Math.max(4, Math.min(viewportH - 40, rawY));
      p.vx = (targetX - p.x) * 8;
      p.vy = (targetY - p.y) * 8;
      p.x = targetX;
      p.y = targetY;
      p.rot = Math.max(-28, Math.min(28, p.rot * 0.8 + dx * 0.9));
    };

    const releaseGrab = (pointerId?: number) => {
      if (grabbedId !== null && (pointerId === undefined || grabbedPointerId === pointerId)) {
        const p = particlesRef.current[grabbedId];
        if (p) {
          p.dragged = false;
          p.targetScale = 1;
          // Transition into a very slow, soft upward float after release
          p.vx = Math.max(-24, Math.min(24, p.vx * 0.08));
          p.vy = -p.baseRiseSpeed * 1.15;
          p.releasedBoost = 1;
        }
        grabbedId = null;
        grabbedPointerId = null;
      }
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      releaseGrab(e.pointerId);
    };

    const onWindowPointerCancel = (e: PointerEvent) => {
      releaseGrab(e.pointerId);
    };

    const onButtonPointerDown = (idx: number, e: PointerEvent) => {
      const p = particlesRef.current[idx];
      if (!p) return;
      e.preventDefault();
      e.stopPropagation();

      grabbedId = idx;
      grabbedPointerId = e.pointerId;
      grabOffsetX = e.clientX - p.x;
      grabOffsetY = e.clientY - p.y;
      lastDragX = e.clientX;
      p.dragged = true;
      p.targetScale = 1.28;
      p.opacity = 1;

      const btn = itemRefs.current[idx];
      try {
        btn?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(10);
        } catch {
          // Optional haptic feedback
        }
      }
    };

    const boundDownHandlers = itemRefs.current.map((btn, idx) => {
      if (!btn) return null;
      const fn = (e: Event) => onButtonPointerDown(idx, e as PointerEvent);
      btn.addEventListener('pointerdown', fn);
      return {btn, fn};
    });

    window.addEventListener('resize', onResize, {passive: true});
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pointermove', onWindowPointerMove, {passive: true});
    window.addEventListener('pointerup', onWindowPointerUp, {passive: true});
    window.addEventListener('pointercancel', onWindowPointerCancel, {passive: true});

    const step = (now: number) => {
      rafId = window.requestAnimationFrame(step);
      if (paused || prefersReducedMotion) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsedSec += dt;

      for (let i = 0; i < particlesRef.current.length; i++) {
        const p = particlesRef.current[i];
        const el = itemRefs.current[i];

        if (p.dragged) {
          p.scale += (p.targetScale - p.scale) * Math.min(1, dt * 14);
          p.opacity += (1 - p.opacity) * Math.min(1, dt * 12);
          applyTransform(p, el);
          continue;
        }

        p.targetScale = 1;

        // Natural soft damping back toward very slow upward float
        const swayVelocity =
          Math.cos(elapsedSec * p.swayFreq + p.swayPhase) * p.swayAmp;
        const targetVy = -p.baseRiseSpeed * (1 + p.releasedBoost * 0.25);

        p.vx += (swayVelocity - p.vx) * Math.min(1, dt * 1.45);
        p.vy += (targetVy - p.vy) * Math.min(1, dt * 1.2);
        p.releasedBoost = Math.max(0, p.releasedBoost - dt * 0.35);

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.rotSpeed * dt;
        if (p.rot > 24 || p.rot < -24) {
          p.rotSpeed = -p.rotSpeed;
        }

        // Smoothly fade near top/bottom edges so wrapping feels continuous and magical
        let edgeFade = 1;
        if (p.y < 70) {
          edgeFade = Math.max(0, (p.y + 50) / 120);
        } else if (p.y > viewportH - 60) {
          edgeFade = Math.max(0, (viewportH + 60 - p.y) / 120);
        }
        const targetOpacity = p.baseOpacity * edgeFade;
        p.opacity += (targetOpacity - p.opacity) * Math.min(1, dt * 6);
        p.scale += (p.targetScale - p.scale) * Math.min(1, dt * 8);

        // Keep emojis strictly inside visible horizontal screen bounds
        if (p.x < 4) {
          p.x = 4;
          p.vx = Math.abs(p.vx);
        } else if (p.x > viewportW - 40) {
          p.x = Math.max(4, viewportW - 40);
          p.vx = -Math.abs(p.vx);
        }

        // Seamless vertical loop from bottom to top without leaving viewport scroll bounds
        if (p.y < -42) {
          p.y = viewportH - 6;
          p.x = randomBetween(8, Math.max(16, viewportW - 44));
          p.vx = 0;
          p.vy = -p.baseRiseSpeed;
          p.opacity = 0;
          p.swayPhase = randomBetween(0, Math.PI * 2);
        }

        applyTransform(p, el);
      }
    };

    if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(step);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      boundDownHandlers.forEach((entry) => {
        if (entry) entry.btn.removeEventListener('pointerdown', entry.fn);
      });
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed inset-0 z-[35] overflow-hidden"
      aria-hidden="false"
    >
      {emojiSeeds.current.map((item, idx) => (
        <button
          key={item.id}
          ref={(el) => {
            itemRefs.current[idx] = el;
          }}
          type="button"
          aria-label={`Drag ${item.emoji} emoji and release to float upward`}
          style={{
            fontSize: `${item.size}px`,
            touchAction: 'none',
            willChange: 'transform, opacity',
          }}
          className="no-glass pointer-events-auto fixed top-0 left-0 grid h-9 w-9 cursor-grab touch-none place-items-center bg-transparent leading-none select-none focus-visible:outline-none active:cursor-grabbing"
        >
          <span className="drop-shadow-[0_4px_10px_rgba(214,68,125,0.22)]">
            {item.emoji}
          </span>
        </button>
      ))}
    </div>
  );
});
