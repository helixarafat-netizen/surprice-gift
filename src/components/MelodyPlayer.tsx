import {ChangeEvent} from 'react';
import {Disc3, Lock, Music2, Pause, Play, RotateCcw, Upload} from 'lucide-react';
import {HoverText} from './HoverText';

interface MelodyPlayerProps {
  isAdmin: boolean;
  audioUrl: string | null;
  trackName: string;
  hasPublicOverride: boolean;
  isPlaying: boolean;
  melodyPlaying: boolean;
  currentTime: number;
  duration: number;
  onOpenAdmin: () => void;
  onSelectFile: (file: File) => void;
  onClearPublicAudio: () => void;
  onTogglePlay: () => void;
  onToggleAnyMusic: () => void;
  onSeek: (time: number) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function MelodyPlayer({
  isAdmin,
  audioUrl,
  trackName,
  hasPublicOverride,
  isPlaying,
  melodyPlaying,
  currentTime,
  duration,
  onOpenAdmin,
  onSelectFile,
  onClearPublicAudio,
  onTogglePlay,
  onToggleAnyMusic,
  onSeek,
}: MelodyPlayerProps) {
  const activePlaying = audioUrl ? isPlaying : melodyPlaying;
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
                activePlaying ? 'animate-spin-slow' : ''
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
                <HoverText
                  text={audioUrl ? trackName : 'Romantic Melody'}
                  variant="soft"
                />
              </p>
              <p className="mt-0.5 text-xs text-[#9c657d]">
                <HoverText
                  text={
                    activePlaying
                      ? 'Saved permanently · Now playing across all pages 🎶'
                      : audioUrl
                        ? 'Saved permanently · Ready to play whenever you are ♡'
                        : isAdmin
                          ? 'Built-in melody ready · Or upload a song to save permanently'
                          : 'Built-in romantic melody ready ♡'
                  }
                />
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={audioUrl ? onTogglePlay : onToggleAnyMusic}
              aria-label={activePlaying ? 'Turn off music' : 'Play music'}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_6px_18px_rgba(201,59,107,0.26)] transition-transform hover:-translate-y-0.5"
            >
              {activePlaying ? (
                <>
                  <Pause className="h-4 w-4" />
                  <HoverText text="Turn Off" variant="onAccent" />
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <HoverText text="Play" variant="onAccent" />
                </>
              )}
            </button>

            {isAdmin ? (
              <>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-5 py-2.5 text-sm font-semibold text-[#8d3a5c] whitespace-nowrap transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#ffe9f1]">
                  <Upload className="h-4 w-4 shrink-0" />
                  <HoverText text={audioUrl ? 'Change music' : 'Upload music'} />
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {hasPublicOverride ? (
                  <button
                    type="button"
                    onClick={onClearPublicAudio}
                    aria-label="Remove saved song and reset to default melody"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 py-2.5 text-sm font-semibold text-[#7d3655] whitespace-nowrap transition-colors hover:bg-[#fff3f8] hover:text-[#b8295c]"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" />
                    <span>Remove</span>
                  </button>
                ) : null}
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 py-2.5 text-xs font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
              >
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Admin login to upload</span>
              </button>
            )}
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
