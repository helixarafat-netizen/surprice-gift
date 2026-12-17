import type {CSSProperties} from 'react';

const STICKERS = [
  {emoji: '🎀', x: '5%', y: '13%', size: '28px', duration: '6s', delay: '-1s'},
  {emoji: '🦋', x: '88%', y: '12%', size: '27px', duration: '7s', delay: '-3s'},
  {emoji: '🌸', x: '8%', y: '76%', size: '26px', duration: '5.5s', delay: '-2s'},
  {emoji: '🧸', x: '87%', y: '78%', size: '29px', duration: '6.5s', delay: '-4s'},
  {emoji: '✨', x: '48%', y: '5%', size: '22px', duration: '5s', delay: '-2.5s'},
  {emoji: '💗', x: '74%', y: '48%', size: '21px', duration: '7.5s', delay: '-1.5s'},
  {emoji: '💕', x: '20%', y: '44%', size: '21px', duration: '6.8s', delay: '-3.5s'},
  {emoji: '🌷', x: '61%', y: '88%', size: '24px', duration: '5.8s', delay: '-0.5s'},
];

export function FloatingStickers() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
      aria-hidden="true"
    >
      {STICKERS.map((item, idx) => (
        <span
          key={idx}
          className="animate-sticker absolute opacity-80 drop-shadow-[0_6px_10px_rgba(201,59,107,0.18)] will-change-transform select-none"
          style={
            {
              left: item.x,
              top: item.y,
              fontSize: item.size,
              '--duration': item.duration,
              '--delay': item.delay,
            } as CSSProperties
          }
        >
          {item.emoji}
        </span>
      ))}
    </div>
  );
}
