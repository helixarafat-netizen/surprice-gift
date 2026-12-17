import type {CSSProperties} from 'react';
import {useEffect, useState} from 'react';

interface FallingStarsProps {
  triggerKey: number;
}

const STAR_ITEMS = Array.from({length: 26}, (_, i) => {
  const left = 3 + ((i * 37) % 94);
  const size = 16 + ((i * 7) % 16);
  const dur = 1.5 + ((i * 3) % 8) * 0.14;
  const del = (i % 7) * 75;
  const sway = (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 6);
  const color =
    i % 3 === 0 ? '#FFD166' : i % 3 === 1 ? '#FF8FB8' : '#FBBF24';
  return {left, size, dur, del, sway, color};
});

export function FallingStars({triggerKey}: FallingStarsProps) {
  const [activeKey, setActiveKey] = useState(0);

  useEffect(() => {
    if (triggerKey <= 0) return;
    setActiveKey(triggerKey);
    const timer = window.setTimeout(() => {
      setActiveKey((curr) => (curr === triggerKey ? 0 : curr));
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [triggerKey]);

  if (activeKey === 0) return null;

  return (
    <div
      key={activeKey}
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
      aria-hidden="true"
    >
      {STAR_ITEMS.map((star, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          className="animate-star-fall absolute -top-10 drop-shadow-[0_4px_10px_rgba(255,193,7,0.45)] will-change-transform"
          style={
            {
              left: `${star.left}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              '--dur': `${star.dur}s`,
              '--del': `${star.del}ms`,
              '--sway': `${star.sway}px`,
            } as CSSProperties
          }
        >
          <path
            d="M12 2.2l2.9 6.1 6.7.9-4.9 4.7 1.2 6.7L12 17.4l-5.9 3.2 1.2-6.7-4.9-4.7 6.7-.9L12 2.2z"
            fill={star.color}
            stroke="#FFFDF7"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </div>
  );
}
