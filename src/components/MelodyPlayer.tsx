import {ChangeEvent} from 'react';
import {Disc3, Music2, Pause, Play, Upload} from 'lucide-react';
import {HoverText} from './HoverText';

interface MelodyPlayerProps {
  audioUrl: string | null;
  trackName: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onSelectFile: (file: File) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function MelodyPlayer({
  audioUrl,
  trackName,
  isPlaying,
  currentTime,
  duration,
  onSelectFile,
  onTogglePlay,
  onSeek,
}: MelodyPlayerProps) {
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onSelectFile(file);
  };

  return (
    <section id="melodySection" className="mt-6">
      <div className="mb-5">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
          <HoverText text="Set the mood" variant="soft" />
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
          <HoverText text="Our Little Melody 🎵" variant="display" />
        </h2>
      </div>

      <div className="rounded-[26px] border border-[#f5d5e1] bg-white/95 p-5 shadow-[0_14px_38px_rgba(184,72,117,0.08)] transition-all duration-200 hover:border-[#ebafc6] hover:shadow-[0_18px_46px_rgba(184,72,117,0.13)] sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-[200px] flex-1 items-center gap-4">
            <div
              className={`grid h-16 w-16 shrink-0 place-items-center rounded-full border border-[#f3c6d7] bg-gradient-to-br from-[#ffe8f0] to-[#f8c4d8] text-[#b8295c] shadow-inner ${
                isPlaying ? 'animate-spin-slow' : ''
              }`}
            >
              {audioUrl ? (
                <Disc3 className="h-8 w-8" />
              ) : (
                <Music2 className="h-7 w-7" />
              )}
            </div>

            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-[#5e2942]">
                <HoverText text={trackName} variant="soft" />
              </p>
              <p className="mt-0.5 text-xs text-[#9c657d]">
                <HoverText
                  text={
                    audioUrl
                      ? isPlaying
                        ? 'Now playing across all pages 🎶'
                        : 'Ready to play whenever you are ♡'
                      : 'Choose an audio file from your device'
                  }
                />
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {audioUrl ? (
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause music' : 'Play music'}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_6px_18px_rgba(201,59,107,0.26)] transition-transform hover:-translate-y-0.5"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-4 w-4" />
                    <HoverText text="Pause" variant="onAccent" />
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <HoverText text="Play" variant="onAccent" />
                  </>
                )}
              </button>
            ) : null}

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-5 py-2.5 text-sm font-semibold text-[#8d3a5c] whitespace-nowrap transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#ffe9f1]">
              <Upload className="h-4 w-4 shrink-0" />
              <HoverText text="Choose music" />
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {audioUrl ? (
          <div className="mt-6 flex items-center gap-3 border-t border-[#f7e2ea] pt-5">
            <span className="w-10 text-xs font-medium text-[#8f5770] tabular-nums">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.5}
              value={currentTime}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Seek audio position"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#fae1eb] accent-[#c93b6b]"
            />
            <span className="w-10 text-right text-xs font-medium text-[#8f5770] tabular-nums">
              {formatTime(duration)}
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
