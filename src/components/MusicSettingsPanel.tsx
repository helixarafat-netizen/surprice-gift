import {
  Camera,
  Headphones,
  Music2,
  Pause,
  Play,
  Power,
  Repeat,
  Repeat1,
  Settings2,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {useMusic} from '../context/MusicContext';

function VolumeIcon({volume}: {volume: number}) {
  if (volume <= 0.01) return <VolumeX className="h-4 w-4 text-[#b8295c]" />;
  if (volume < 0.5) return <Volume1 className="h-4 w-4 text-[#b8295c]" />;
  return <Volume2 className="h-4 w-4 text-[#b8295c]" />;
}

interface MusicSettingsPanelProps {
  compact?: boolean;
}

export function MusicSettingsPanel({compact = false}: MusicSettingsPanelProps) {
  const {
    bgTrackTitle,
    bgEnabled,
    bgIsPlaying,
    bgVolume,
    bgError,
    playBackground,
    pauseBackground,
    toggleBackgroundEnabled,
    setBackgroundVolume,
    playlistTracks,
    playlistTrackTitle,
    playlistEnabled,
    playlistIsPlaying,
    playlistVolume,
    playlistShuffle,
    playlistRepeat,
    playlistError,
    togglePlaylistPlay,
    togglePlaylistEnabled,
    stopPlaylist,
    nextPlaylistTrack,
    prevPlaylistTrack,
    setPlaylistVolume,
    togglePlaylistShuffle,
    cyclePlaylistRepeat,
    photoCurrentSrc,
    photoCurrentTitle,
    photoIsPlaying,
    photoVolume,
    photoError,
    togglePhotoMusicPlay,
    stopPhotoMusic,
    setPhotoVolume,
  } = useMusic();

  const repeatLabel =
    playlistRepeat === 'one'
      ? 'Repeat One'
      : playlistRepeat === 'all'
        ? 'Repeat All'
        : 'Repeat Off';

  return (
    <div
      className={
        compact
          ? 'space-y-4'
          : 'rounded-[26px] border border-[#f5d5e1] bg-white/95 p-5 shadow-[0_14px_38px_rgba(184,72,117,0.08)] sm:p-7'
      }
    >
      {!compact ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#f7e2ea] pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#ffe8f1] to-[#fbd1e3] text-[#c93b6b]">
              <Settings2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#5e2942]">
                Music Settings Panel
              </h3>
              <p className="text-xs text-[#9c657d]">
                Three independent audio players: Background, Playlist, and Photo Music
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3 py-1 text-[11px] font-semibold text-[#b8295c]">
            3 Independent Players
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Background Music Settings Section */}
        <div className="rounded-2xl border border-[#f3cde0] bg-gradient-to-br from-[#fff8fb] to-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#ffe7f0] text-[#c93b6b]">
                <Music2 className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-wider text-[#b45b81] uppercase">
                  Background Music
                </p>
                <p className="truncate text-sm font-semibold text-[#5e2942]">
                  {bgTrackTitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleBackgroundEnabled()}
              aria-pressed={bgEnabled}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                bgEnabled
                  ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                  : 'border-[#e5cfd9] bg-white text-[#8f5770]'
              }`}
            >
              <Power className="h-3 w-3" />
              <span>{bgEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          {bgError ? (
            <p className="mt-2 text-[11px] font-medium text-[#c93b6b]">
              {bgError}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (bgIsPlaying) {
                  pauseBackground();
                } else {
                  void playBackground();
                }
              }}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
            >
              {bgIsPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Play</span>
                </>
              )}
            </button>

            <span className="text-[11px] font-medium text-[#8f5770]">
              {!bgEnabled
                ? 'Turned Off'
                : bgIsPlaying
                  ? 'Playing continuously'
                  : 'Paused'}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-2.5 border-t border-[#f5dfe9] pt-3">
            <button
              type="button"
              onClick={() => setBackgroundVolume(bgVolume > 0 ? 0 : 0.7)}
              aria-label="Toggle background music mute"
              className="cursor-pointer rounded-lg p-1 hover:bg-[#ffeef5]"
            >
              <VolumeIcon volume={bgVolume} />
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={bgVolume}
              onChange={(e) => setBackgroundVolume(Number(e.target.value))}
              aria-label="Background music volume"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#fae1eb] accent-[#c93b6b]"
            />
            <span className="w-9 text-right text-[11px] font-semibold text-[#7d3655] tabular-nums">
              {Math.round(bgVolume * 100)}%
            </span>
          </div>
        </div>

        {/* Playlist Music Settings Section */}
        <div className="rounded-2xl border border-[#f3cde0] bg-gradient-to-br from-[#fff8fb] to-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#ffe7f0] text-[#c93b6b]">
                <Headphones className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-wider text-[#b45b81] uppercase">
                  Playlist Music
                </p>
                <p className="truncate text-sm font-semibold text-[#5e2942]">
                  {playlistTrackTitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={togglePlaylistEnabled}
              aria-pressed={playlistEnabled}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                playlistEnabled
                  ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                  : 'border-[#e5cfd9] bg-white text-[#8f5770]'
              }`}
            >
              <Power className="h-3 w-3" />
              <span>{playlistEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          {playlistError ? (
            <p className="mt-2 text-[11px] font-medium text-[#c93b6b]">
              {playlistError}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={prevPlaylistTrack}
              disabled={playlistTracks.length === 0}
              aria-label="Previous playlist song"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c] disabled:opacity-40"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void togglePlaylistPlay()}
              disabled={playlistTracks.length === 0}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            >
              {playlistIsPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={stopPlaylist}
              disabled={playlistTracks.length === 0}
              aria-label="Stop playlist song"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c] disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={nextPlaylistTrack}
              disabled={playlistTracks.length === 0}
              aria-label="Next playlist song"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c] disabled:opacity-40"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={togglePlaylistShuffle}
              aria-pressed={playlistShuffle}
              title={playlistShuffle ? 'Shuffle On' : 'Shuffle Off'}
              className={`ml-auto inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
                playlistShuffle
                  ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                  : 'border-[#f2c8d8] bg-white text-[#8f5770]'
              }`}
            >
              <Shuffle className="h-3 w-3" />
              <span>Shuffle</span>
            </button>

            <button
              type="button"
              onClick={cyclePlaylistRepeat}
              title={repeatLabel}
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
                playlistRepeat !== 'off'
                  ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                  : 'border-[#f2c8d8] bg-white text-[#8f5770]'
              }`}
            >
              {playlistRepeat === 'one' ? (
                <Repeat1 className="h-3 w-3" />
              ) : (
                <Repeat className="h-3 w-3" />
              )}
              <span>
                {playlistRepeat === 'one'
                  ? '1'
                  : playlistRepeat === 'all'
                    ? 'All'
                    : 'Off'}
              </span>
            </button>
          </div>

          <div className="mt-4 flex items-center gap-2.5 border-t border-[#f5dfe9] pt-3">
            <button
              type="button"
              onClick={() =>
                setPlaylistVolume(playlistVolume > 0 ? 0 : 0.85)
              }
              aria-label="Toggle playlist music mute"
              className="cursor-pointer rounded-lg p-1 hover:bg-[#ffeef5]"
            >
              <VolumeIcon volume={playlistVolume} />
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={playlistVolume}
              onChange={(e) => setPlaylistVolume(Number(e.target.value))}
              aria-label="Playlist music volume"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#fae1eb] accent-[#c93b6b]"
            />
            <span className="w-9 text-right text-[11px] font-semibold text-[#7d3655] tabular-nums">
              {Math.round(playlistVolume * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* Photo Gallery Attached Music Independent Controls */}
      <div className="mt-4 rounded-2xl border border-[#f3cde0] bg-gradient-to-br from-[#fff8fb] to-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#ffe7f0] text-[#c93b6b]">
              <Camera className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wider text-[#b45b81] uppercase">
                Photo Music (Gallery)
              </p>
              <p className="truncate text-sm font-semibold text-[#5e2942]">
                {photoCurrentSrc
                  ? photoCurrentTitle || 'Attached Photo Song'
                  : 'Click a photo with music in Memories Gallery'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!photoCurrentSrc}
              onClick={() => void togglePhotoMusicPlay()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3.5 text-xs font-semibold text-white shadow-sm disabled:opacity-45"
            >
              {photoIsPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Play</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!photoCurrentSrc}
              onClick={stopPhotoMusic}
              aria-label="Stop photo music"
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c] disabled:opacity-45"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {photoError ? (
          <p className="mt-2 text-[11px] font-medium text-[#c93b6b]">
            {photoError}
          </p>
        ) : null}

        <div className="mt-3 flex items-center gap-2.5 border-t border-[#f5dfe9] pt-3">
          <button
            type="button"
            onClick={() => setPhotoVolume(photoVolume > 0 ? 0 : 0.9)}
            aria-label="Toggle photo music mute"
            className="cursor-pointer rounded-lg p-1 hover:bg-[#ffeef5]"
          >
            <VolumeIcon volume={photoVolume} />
          </button>
          <span className="text-[11px] font-semibold text-[#7d3655] whitespace-nowrap">
            Photo Volume
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={photoVolume}
            onChange={(e) => setPhotoVolume(Number(e.target.value))}
            aria-label="Photo music volume"
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#fae1eb] accent-[#c93b6b]"
          />
          <span className="w-9 text-right text-[11px] font-semibold text-[#7d3655] tabular-nums">
            {Math.round(photoVolume * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}

interface MusicSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenMusicPage: () => void;
}

export function MusicSettingsModal({
  open,
  onClose,
  onOpenMusicPage,
}: MusicSettingsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Music Settings"
      onClick={onClose}
    >
      <div
        className="animate-pop-in max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-[#f5d5e1] bg-[#fffdfd] p-5 shadow-[0_24px_70px_rgba(61,24,40,0.35)] sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#f4d6e2] pb-3.5">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
              Dual Audio Studio
            </p>
            <h2 className="mt-1 flex items-center gap-2 font-display text-2xl font-bold text-[#6a2c48] sm:text-3xl">
              <Settings2 className="h-6 w-6 text-[#c93b6b]" />
              <span>Music Settings</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close music settings"
            className="grid h-10 w-10 cursor-pointer place-items-center rounded-full text-[#8f5770] transition-colors hover:bg-[#fff0f6] hover:text-[#b8295c]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <MusicSettingsPanel compact />

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#f4d6e2] pt-4">
          <p className="text-xs text-[#8f5770]">
            Both players run independently — you can play both at the same time!
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMusicPage();
              }}
              className="h-9 cursor-pointer rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-4 text-xs font-semibold text-[#b8295c] hover:border-[#df6798]"
            >
              Open Music Page
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white shadow-sm"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
