import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

interface DraggableEmojiProps {
  children: ReactNode;
  ariaLabel: string;
  className?: string;
  buttonClassName?: string;
  idleClassName?: string;
  idleStyle?: CSSProperties;
  containerStyle?: CSSProperties;
  floatSway?: number;
}

type DragPhase = 'idle' | 'dragging' | 'floating' | 'respawning';

interface DragState {
  phase: DragPhase;
  dx: number;
  dy: number;
  rot: number;
  floatY: number;
  floatSway: number;
  animKey: number;
}

const INITIAL_STATE: DragState = {
  phase: 'idle',
  dx: 0,
  dy: 0,
  rot: 0,
  floatY: -900,
  floatSway: 24,
  animKey: 0,
};

export function DraggableEmoji({
  children,
  ariaLabel,
  className = '',
  buttonClassName = '',
  idleClassName = '',
  idleStyle,
  containerStyle,
  floatSway,
}: DraggableEmojiProps) {
  const [state, setState] = useState<DragState>(INITIAL_STATE);
  const pointerRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    originDx: number;
    originDy: number;
    lastX: number;
    moved: boolean;
  } | null>(null);
  const floatTimerRef = useRef<number | null>(null);
  const respawnTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (floatTimerRef.current !== null) {
      window.clearTimeout(floatTimerRef.current);
      floatTimerRef.current = null;
    }
    if (respawnTimerRef.current !== null) {
      window.clearTimeout(respawnTimerRef.current);
      respawnTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLButtonElement>) => {
      if (state.phase === 'floating') return;
      clearTimers();
      e.stopPropagation();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }

      const originDx = state.phase === 'dragging' ? state.dx : 0;
      const originDy = state.phase === 'dragging' ? state.dy : 0;

      pointerRef.current = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originDx,
        originDy,
        lastX: e.clientX,
        moved: false,
      };

      setState((prev) => ({
        ...prev,
        phase: 'dragging',
        dx: originDx,
        dy: originDy,
        rot: 0,
      }));

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(12);
        } catch {
          // Optional haptic feedback
        }
      }
    },
    [clearTimers, state.dx, state.dy, state.phase],
  );

  const handlePointerMove = useCallback((e: PointerEvent<HTMLButtonElement>) => {
    const active = pointerRef.current;
    if (!active || active.id !== e.pointerId) return;

    e.stopPropagation();
    const dx = active.originDx + (e.clientX - active.startX);
    const dy = active.originDy + (e.clientY - active.startY);
    const deltaX = e.clientX - active.lastX;
    active.lastX = e.clientX;
    if (Math.abs(dx - active.originDx) > 3 || Math.abs(dy - active.originDy) > 3) {
      active.moved = true;
    }

    const tilt = Math.max(-28, Math.min(28, deltaX * 2.2 + dx * 0.08));
    setState((prev) => ({
      ...prev,
      phase: 'dragging',
      dx,
      dy,
      rot: tilt,
    }));
  }, []);

  const finishDrag = useCallback(
    (e: PointerEvent<HTMLButtonElement>) => {
      const active = pointerRef.current;
      if (!active || active.id !== e.pointerId) return;
      pointerRef.current = null;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      const viewportH =
        typeof window !== 'undefined' ? window.innerHeight : 800;
      const targetFloatY = -(viewportH + 180);
      const sway =
        floatSway ?? (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 24);

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(16);
        } catch {
          // Optional haptic feedback
        }
      }

      setState((prev) => ({
        phase: 'floating',
        dx: prev.dx,
        dy: prev.dy,
        rot: prev.rot,
        floatY: prev.dy + targetFloatY,
        floatSway: sway,
        animKey: prev.animKey + 1,
      }));

      clearTimers();
      floatTimerRef.current = window.setTimeout(() => {
        setState((prev) => ({
          ...INITIAL_STATE,
          phase: 'respawning',
          animKey: prev.animKey,
        }));
        respawnTimerRef.current = window.setTimeout(() => {
          setState((prev) => ({
            ...INITIAL_STATE,
            animKey: prev.animKey,
          }));
        }, 720);
      }, 4250);
    },
    [clearTimers, floatSway],
  );

  const isDragging = state.phase === 'dragging';
  const isFloating = state.phase === 'floating';
  const isRespawning = state.phase === 'respawning';

  const outerStyle: CSSProperties = {
    ...containerStyle,
    transform: isDragging
      ? `translate3d(${state.dx}px, ${state.dy}px, 0) rotate(${state.rot}deg) scale(1.22)`
      : isFloating
        ? undefined
        : 'translate3d(0, 0, 0)',
    transition: isDragging ? 'none' : undefined,
    ...(isFloating
      ? ({
          '--float-start-x': `${state.dx}px`,
          '--float-start-y': `${state.dy}px`,
          '--float-end-y': `${state.floatY}px`,
          '--float-sway': `${state.floatSway}px`,
          '--float-rot': `${state.rot}deg`,
        } as CSSProperties)
      : {}),
  };

  return (
    <div
      key={isFloating ? `float-${state.animKey}` : 'base'}
      className={`${className} ${
        isFloating
          ? 'animate-emoji-float-up'
          : isRespawning
            ? 'animate-emoji-respawn'
            : ''
      }`}
      style={outerStyle}
    >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        aria-label={ariaLabel}
        style={{touchAction: 'none'}}
        className={`no-glass pointer-events-auto cursor-grab touch-none select-none bg-transparent focus-visible:outline-none active:cursor-grabbing ${buttonClassName}`}
      >
        <span
          className={
            isDragging || isFloating
              ? 'inline-block'
              : `inline-block ${idleClassName}`
          }
          style={idleStyle}
        >
          {children}
        </span>
      </button>
    </div>
  );
}
