import {memo} from 'react';

export type BearMood = 'neutral' | 'happy' | 'angry';

interface BearProps {
  className?: string;
  holdingHeart?: boolean;
  mood?: BearMood;
  lightweight?: boolean;
}

export function BubuSvg({
  className = 'h-16 w-16',
  holdingHeart = false,
  mood = 'neutral',
  lightweight = false,
}: BearProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Chubby Body */}
      <ellipse
        cx="60"
        cy="86"
        rx="28"
        ry="23"
        fill="#FFFDFD"
        stroke="#5E3A47"
        strokeWidth="3.2"
      />

      {/* Left & Right Feet */}
      <ellipse
        cx="45"
        cy="107"
        rx="10"
        ry="7"
        fill="#FFFDFD"
        stroke="#5E3A47"
        strokeWidth="3"
      />
      <ellipse
        cx="75"
        cy="107"
        rx="10"
        ry="7"
        fill="#FFFDFD"
        stroke="#5E3A47"
        strokeWidth="3"
      />

      {/* Waving Left Arm */}
      <g className={mood === 'angry' ? '' : 'animate-paw-wave'}>
        <ellipse
          cx="29"
          cy={mood === 'angry' ? 76 : 79}
          rx="11"
          ry="7.5"
          transform={`rotate(${mood === 'angry' ? -45 : -28} 29 ${mood === 'angry' ? 76 : 79})`}
          fill="#FFFDFD"
          stroke="#5E3A47"
          strokeWidth="3"
        />
      </g>

      {/* Right Arm (Waves joyfully when happy, gentle sway otherwise) */}
      <g className={mood === 'happy' ? 'animate-paw-wave-right' : ''}>
        <ellipse
          cx="90"
          cy={mood === 'angry' ? 76 : 82}
          rx="11"
          ry="7.5"
          transform={`rotate(${mood === 'angry' ? 45 : 24} 90 ${mood === 'angry' ? 76 : 82})`}
          fill="#FFFDFD"
          stroke="#5E3A47"
          strokeWidth="3"
        />
      </g>

      {/* Animated Head Group (Tilting + Wiggling Ears + Blinking Eyes + Blushing Cheeks) */}
      <g className={mood === 'angry' || lightweight ? '' : 'animate-bear-head'}>
        {/* Left & Right Ears with Wiggle */}
        <g className={lightweight ? '' : 'animate-ear-wiggle'}>
          <circle
            cx="34"
            cy="30"
            r="13"
            fill="#FFFDFD"
            stroke="#5E3A47"
            strokeWidth="3.2"
          />
          <circle cx="34" cy="30" r="7" fill="#F9B4CB" />
        </g>
        <g
          className={lightweight ? '' : 'animate-ear-wiggle'}
          style={lightweight ? undefined : {animationDelay: '0.28s'}}
        >
          <circle
            cx="86"
            cy="30"
            r="13"
            fill="#FFFDFD"
            stroke="#5E3A47"
            strokeWidth="3.2"
          />
          <circle cx="86" cy="30" r="7" fill="#F9B4CB" />

          {/* Little Pink Bow on Ear */}
          <path
            d="M78 19 C73 14, 70 20, 76 23 C71 26, 75 31, 80 25"
            fill="#EF6C9B"
            stroke="#5E3A47"
            strokeWidth="2"
          />
          <circle
            cx="79"
            cy="23"
            r="2.6"
            fill="#FF9FC1"
            stroke="#5E3A47"
            strokeWidth="1.6"
          />
        </g>

        {/* Round Head */}
        <ellipse
          cx="60"
          cy="51"
          rx="34"
          ry="28"
          fill="#FFFDFD"
          stroke="#5E3A47"
          strokeWidth="3.2"
        />

        {/* Rosy Cheeks */}
        <g className={lightweight ? '' : 'animate-cheek-pulse'}>
          <ellipse
            cx="38"
            cy="56"
            rx={mood === 'angry' ? 7.5 : 6.5}
            ry={mood === 'angry' ? 4.8 : 4}
            fill={mood === 'angry' ? '#FF5E7E' : '#FFA4C2'}
            opacity={mood === 'angry' ? 0.92 : 0.85}
          />
          <ellipse
            cx="82"
            cy="56"
            rx={mood === 'angry' ? 7.5 : 6.5}
            ry={mood === 'angry' ? 4.8 : 4}
            fill={mood === 'angry' ? '#FF5E7E' : '#FFA4C2'}
            opacity={mood === 'angry' ? 0.92 : 0.85}
          />
        </g>

        {/* Eyes by Mood */}
        {mood === 'happy' ? (
          <g>
            <path
              d="M40 50 Q46 43 52 50"
              stroke="#3B232D"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M68 50 Q74 43 80 50"
              stroke="#3B232D"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        ) : (
          <g className="animate-bear-blink">
            <circle cx="46" cy="48" r="4.3" fill="#3B232D" />
            <circle cx="44.7" cy="46.5" r="1.5" fill="#FFFFFF" />
            <circle cx="74" cy="48" r="4.3" fill="#3B232D" />
            <circle cx="72.7" cy="46.5" r="1.5" fill="#FFFFFF" />
          </g>
        )}

        {/* Angry Eyebrows */}
        {mood === 'angry' ? (
          <g>
            <path
              d="M38 40 L52 45"
              stroke="#3B232D"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M82 40 L68 45"
              stroke="#3B232D"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
        ) : null}

        {/* Nose & Mouth by Mood */}
        <ellipse cx="60" cy="54" rx="3.2" ry="2.2" fill="#5E3A47" />
        {mood === 'angry' ? (
          <path
            d="M52 63 Q60 57 68 63"
            stroke="#5E3A47"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        ) : mood === 'happy' ? (
          <path
            d="M53 58 Q60 67 67 58 Z"
            fill="#EC5B8E"
            stroke="#5E3A47"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M54.5 58.5 Q57.2 62 60 58.5 Q62.8 62 65.5 58.5"
            stroke="#5E3A47"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        )}
      </g>

      {/* Optional Mini Heart on Chest */}
      {holdingHeart ? (
        <path
          d="M60 95 C60 95 50 88 50 82.5 C50 79.5 52.5 77.5 55.2 77.5 C57.4 77.5 59.1 78.8 60 80.5 C60.9 78.8 62.6 77.5 64.8 77.5 C67.5 77.5 70 79.5 70 82.5 C70 88 60 95 60 95 Z"
          fill={mood === 'angry' ? '#9B6B7C' : '#E85185'}
          stroke="#5E3A47"
          strokeWidth="2"
        />
      ) : null}
    </svg>
  );
}

export function DuduSvg({
  className = 'h-16 w-16',
  holdingHeart = false,
  mood = 'neutral',
  lightweight = false,
}: BearProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Chubby Body */}
      <ellipse
        cx="60"
        cy="86"
        rx="29"
        ry="23"
        fill="#B98463"
        stroke="#5E3A47"
        strokeWidth="3.2"
      />
      <ellipse cx="60" cy="89" rx="17" ry="14" fill="#ECD4BE" />

      {/* Feet */}
      <ellipse
        cx="45"
        cy="107"
        rx="10"
        ry="7"
        fill="#B98463"
        stroke="#5E3A47"
        strokeWidth="3"
      />
      <ellipse
        cx="75"
        cy="107"
        rx="10"
        ry="7"
        fill="#B98463"
        stroke="#5E3A47"
        strokeWidth="3"
      />

      {/* Left Arm */}
      <g className={mood === 'happy' ? 'animate-paw-wave' : ''}>
        <ellipse
          cx="29"
          cy={mood === 'angry' ? 76 : 82}
          rx="11"
          ry="7.5"
          transform={`rotate(${mood === 'angry' ? -45 : -24} 29 ${mood === 'angry' ? 76 : 82})`}
          fill="#B98463"
          stroke="#5E3A47"
          strokeWidth="3"
        />
      </g>

      {/* Waving Right Arm */}
      <g className={mood === 'angry' ? '' : 'animate-paw-wave-right'}>
        <ellipse
          cx="91"
          cy={mood === 'angry' ? 76 : 79}
          rx="11"
          ry="7.5"
          transform={`rotate(${mood === 'angry' ? 45 : 28} 91 ${mood === 'angry' ? 76 : 79})`}
          fill="#B98463"
          stroke="#5E3A47"
          strokeWidth="3"
        />
      </g>

      {/* Animated Head Group */}
      <g
        className={mood === 'angry' || lightweight ? '' : 'animate-bear-head'}
        style={lightweight ? undefined : {animationDelay: '0.35s'}}
      >
        {/* Ears */}
        <g
          className={lightweight ? '' : 'animate-ear-wiggle'}
          style={lightweight ? undefined : {animationDelay: '0.18s'}}
        >
          <circle
            cx="34"
            cy="30"
            r="13"
            fill="#B98463"
            stroke="#5E3A47"
            strokeWidth="3.2"
          />
          <circle cx="34" cy="30" r="7" fill="#E6BE9E" />
        </g>
        <g
          className={lightweight ? '' : 'animate-ear-wiggle'}
          style={lightweight ? undefined : {animationDelay: '0.45s'}}
        >
          <circle
            cx="86"
            cy="30"
            r="13"
            fill="#B98463"
            stroke="#5E3A47"
            strokeWidth="3.2"
          />
          <circle cx="86" cy="30" r="7" fill="#E6BE9E" />
        </g>

        {/* Round Head */}
        <ellipse
          cx="60"
          cy="51"
          rx="34"
          ry="28"
          fill="#B98463"
          stroke="#5E3A47"
          strokeWidth="3.2"
        />

        {/* Cream Muzzle */}
        <ellipse cx="60" cy="57" rx="13" ry="9.5" fill="#ECD4BE" />

        {/* Rosy Cheeks */}
        <g
          className={lightweight ? '' : 'animate-cheek-pulse'}
          style={lightweight ? undefined : {animationDelay: '0.25s'}}
        >
          <ellipse
            cx="37"
            cy="56"
            rx={mood === 'angry' ? 7.5 : 6.5}
            ry={mood === 'angry' ? 4.8 : 4}
            fill={mood === 'angry' ? '#FF5E7E' : '#FF9BBA'}
            opacity={mood === 'angry' ? 0.92 : 0.85}
          />
          <ellipse
            cx="83"
            cy="56"
            rx={mood === 'angry' ? 7.5 : 6.5}
            ry={mood === 'angry' ? 4.8 : 4}
            fill={mood === 'angry' ? '#FF5E7E' : '#FF9BBA'}
            opacity={mood === 'angry' ? 0.92 : 0.85}
          />
        </g>

        {/* Eyes by Mood */}
        {mood === 'happy' ? (
          <g>
            <path
              d="M40 50 Q46 43 52 50"
              stroke="#3B232D"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M68 50 Q74 43 80 50"
              stroke="#3B232D"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        ) : (
          <g className="animate-bear-blink" style={{animationDelay: '0.4s'}}>
            <circle cx="46" cy="48" r="4.3" fill="#3B232D" />
            <circle cx="44.7" cy="46.5" r="1.5" fill="#FFFFFF" />
            <circle cx="74" cy="48" r="4.3" fill="#3B232D" />
            <circle cx="72.7" cy="46.5" r="1.5" fill="#FFFFFF" />
          </g>
        )}

        {/* Angry Eyebrows */}
        {mood === 'angry' ? (
          <g>
            <path
              d="M38 40 L52 45"
              stroke="#3B232D"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M82 40 L68 45"
              stroke="#3B232D"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
        ) : null}

        {/* Nose & Mouth by Mood */}
        <ellipse cx="60" cy="54" rx="3.4" ry="2.4" fill="#4A2E38" />
        {mood === 'angry' ? (
          <path
            d="M52 63 Q60 57 68 63"
            stroke="#4A2E38"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        ) : mood === 'happy' ? (
          <path
            d="M53 58 Q60 67 67 58 Z"
            fill="#EC5B8E"
            stroke="#4A2E38"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M54.5 58.5 Q57.2 62 60 58.5 Q62.8 62 65.5 58.5"
            stroke="#4A2E38"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        )}
      </g>

      {/* Optional Mini Heart */}
      {holdingHeart ? (
        <path
          d="M60 95 C60 95 50 88 50 82.5 C50 79.5 52.5 77.5 55.2 77.5 C57.4 77.5 59.1 78.8 60 80.5 C60.9 78.8 62.6 77.5 64.8 77.5 C67.5 77.5 70 79.5 70 82.5 C70 88 60 95 60 95 Z"
          fill={mood === 'angry' ? '#9B6B7C' : '#E85185'}
          stroke="#5E3A47"
          strokeWidth="2"
        />
      ) : null}
    </svg>
  );
}

interface BubuDuduDuoProps {
  size?: 'sm' | 'md' | 'lg';
  mood?: BearMood;
  className?: string;
}

export function BubuDuduDuo({
  size = 'md',
  mood = 'neutral',
  className = '',
}: BubuDuduDuoProps) {
  const bearSize =
    size === 'lg'
      ? 'h-24 w-24 sm:h-28 sm:w-28'
      : size === 'sm'
        ? 'h-14 w-14 sm:h-16 sm:w-16'
        : 'h-20 w-20 sm:h-24 sm:w-24';

  const stageClasses =
    size === 'lg'
      ? 'px-5 py-3 rounded-[34px]'
      : size === 'sm'
        ? 'px-3 py-1.5 rounded-[22px]'
        : 'px-4 py-2.5 rounded-[28px]';

  const bodyAnim =
    mood === 'angry'
      ? 'animate-bear-angry'
      : mood === 'happy'
        ? 'animate-bear-happy'
        : 'animate-bubu-hop';

  const moodSurface =
    mood === 'angry'
      ? 'border-[#f4b0c2] bg-gradient-to-br from-[#fff2f5] via-[#ffe5ec] to-[#ffdde7]'
      : mood === 'happy'
        ? 'border-[#f5b7d2] bg-gradient-to-br from-[#fff6fa] via-[#ffe7f2] to-[#f4e7ff]'
        : 'border-white/95 bg-gradient-to-br from-[#fff5f9] via-[#ffeaf2] to-[#f6ecff]';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      aria-label={
        mood === 'angry'
          ? 'Animated Bubu and Dudu pouting cutely'
          : mood === 'happy'
            ? 'Animated Bubu and Dudu dancing happily together'
            : 'Animated Bubu and Dudu waving and holding a heart together'
      }
    >
      {/* Floating Mood Badges */}
      {mood === 'angry' ? (
        <span
          className="animate-anger-pulse pointer-events-none absolute -top-3 left-2 z-20 text-lg drop-shadow-sm"
          aria-hidden="true"
        >
          💢
        </span>
      ) : mood === 'happy' ? (
        <span
          className="animate-heart-bubble pointer-events-none absolute -top-3 left-2 z-20 text-lg drop-shadow-sm"
          aria-hidden="true"
        >
          ✨
        </span>
      ) : (
        <span
          className="animate-heart-bubble pointer-events-none absolute -top-3 left-4 z-20 text-base drop-shadow-sm"
          aria-hidden="true"
        >
          💗
        </span>
      )}

      {/* Animated Bear Duo Stage */}
      <div
        className={`relative inline-flex items-end justify-center gap-0.5 border-[2.5px] shadow-[0_14px_34px_rgba(184,72,117,0.18)] ring-1 ring-[#f2c4da] ${stageClasses} ${moodSurface}`}
      >
        <div className={bodyAnim}>
          <BubuSvg className={bearSize} holdingHeart mood={mood} />
        </div>

        {mood === 'angry' ? (
          <span
            className="animate-anger-pulse mb-9 text-lg"
            aria-hidden="true"
          >
            💢
          </span>
        ) : mood === 'happy' ? (
          <span
            className="animate-beat mb-8 text-xl drop-shadow-sm"
            aria-hidden="true"
          >
            💞
          </span>
        ) : (
          <span
            className="animate-beat mb-7 text-lg drop-shadow-sm"
            aria-hidden="true"
          >
            💗
          </span>
        )}

        <div
          className={bodyAnim}
          style={
            mood === 'angry'
              ? {animationDelay: '0.12s'}
              : {animationDelay: '0.28s'}
          }
        >
          <DuduSvg className={bearSize} holdingHeart mood={mood} />
        </div>
      </div>

      {mood === 'angry' ? (
        <span
          className="animate-anger-pulse pointer-events-none absolute -top-3 right-2 z-20 text-lg drop-shadow-sm"
          style={{animationDelay: '0.2s'}}
          aria-hidden="true"
        >
          💢
        </span>
      ) : mood === 'happy' ? (
        <>
          <span
            className="animate-heart-bubble pointer-events-none absolute -top-3 right-2 z-20 text-lg drop-shadow-sm"
            style={{animationDelay: '0.25s'}}
            aria-hidden="true"
          >
            💞
          </span>
          <span
            className="animate-heart-bubble pointer-events-none absolute -right-2 bottom-2 z-20 text-base drop-shadow-sm"
            style={{animationDelay: '0.5s'}}
            aria-hidden="true"
          >
            💗
          </span>
        </>
      ) : (
        <span
          className="animate-heart-bubble pointer-events-none absolute -top-2 right-3 z-20 text-sm drop-shadow-sm"
          style={{animationDelay: '0.8s'}}
          aria-hidden="true"
        >
          💕
        </span>
      )}
    </div>
  );
}

export const MovingBubuDuduLayer = memo(function MovingBubuDuduLayer() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none contain-layout contain-paint"
      aria-hidden="true"
    >
      {/* Floating Animated Bubu on the Left Side (desktop only) */}
      <div className="animate-glide-a absolute top-[20%] left-2 hidden opacity-95 lg:block">
        <div className="relative">
          <span className="animate-heart-bubble absolute -top-3 right-0 z-10 text-sm">
            💕
          </span>
          <div className="animate-bubu-hop">
            <BubuSvg className="h-16 w-16" holdingHeart mood="happy" lightweight />
          </div>
        </div>
      </div>

      {/* Floating Animated Dudu on the Right Side (desktop only) */}
      <div className="animate-glide-b absolute top-[26%] right-2 hidden opacity-95 lg:block">
        <div className="relative">
          <span
            className="animate-heart-bubble absolute -top-3 left-0 z-10 text-sm"
            style={{animationDelay: '0.9s'}}
          >
            💗
          </span>
          <div className="animate-bubu-hop" style={{animationDelay: '0.35s'}}>
            <DuduSvg className="h-16 w-16" holdingHeart mood="happy" lightweight />
          </div>
        </div>
      </div>

      {/* Roaming Animated Bubu & Dudu Couple Walking Back & Forth Across the Bottom */}
      <div className="animate-roam-across fixed bottom-1.5 left-0 z-40 will-change-transform">
        <div className="animate-roam-flip flex items-end gap-0.5">
          <div className="animate-bear-waddle">
            <BubuSvg className="h-13 w-13 sm:h-15 sm:w-15" holdingHeart lightweight />
          </div>
          <span className="animate-beat mb-6 text-sm">💗</span>
          <div
            className="animate-bear-waddle"
            style={{animationDelay: '0.18s'}}
          >
            <DuduSvg className="h-13 w-13 sm:h-15 sm:w-15" holdingHeart lightweight />
          </div>
        </div>
      </div>
    </div>
  );
});
