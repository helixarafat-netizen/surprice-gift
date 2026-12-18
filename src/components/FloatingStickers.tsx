import {CSSProperties, memo} from 'react';

const STICKERS = [
  {emoji: '🎀', x: '5%', y: '13%', size: '26px', duration: '6.5s', delay: '-1s', hideMobile: false},
  {emoji: '🦋', x: '88%', y: '12%', size: '25px', duration: '7.2s', delay: '-3s', hideMobile: false},
  {emoji: '🌸', x: '8%', y: '76%', size: '24px', duration: '6s', delay: '-2s', hideMobile: false},
  {emoji: '🧸', x: '87%', y: '78%', size: '26px', duration: '6.8s', delay: '-4s', hideMobile: false},
  {emoji: '✨', x: '48%', y: '5%', size: '21px', duration: '5.5s', delay: '-2.5s', hideMobile: true},
  {emoji: '💗', x: '74%', y: '48%', size: '20px', duration: '7.5s', delay: '-1.5s', hideMobile: true},
  {emoji: '💕', x: '20%', y: '44%', size: '20px', duration: '6.8s', delay: '-3.5s', hideMobile: false},
  {emoji: '🌷', x: '61%', y: '88%', size: '23px', duration: '6.2s', delay: '-0.5s', hideMobile: false},
];

export const FloatingStickers = memo(function FloatingStickers() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden contain-layout contain-paint"
      aria-hidden="true"
    >
      {STICKERS.map((item, idx) => (
        <span
          key={idx}
          className={`animate-sticker absolute opacity-75 select-none ${
            item.hideMobile ? 'hidden sm:block' : ''
          }`}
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
});
