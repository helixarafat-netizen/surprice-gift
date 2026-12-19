import {ChangeEvent} from 'react';
import {
  Disc3,
  Headphones,
  ListMusic,
  Lock,
  Music2,
  Pause,
  Play,
  Plus,
  Power,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useMusic, useMusicProgress} from '../context/MusicContext';
import {HoverText} from './HoverText';
import {MusicSettingsPanel} from './MusicSettingsPanel';

interface MelodyPlayerProps {
  isAdmin: boolean;
  onOpenAdmin: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Saved';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

function VolumeGlyph({volume}: {volume: number}) {
  if (volume <= 0.01) return <VolumeX className="h-4 w-4 text-[#b8295c]" />;
  if (volume < 0.5) return <Volume1 className="h-4 w-4 text-[#b8295c]" />;
  return <Volume2 className="h-4 w-4 text-[#b8295c]" />;
}

export function MelodyPlayer({isAdmin, onOpenAdmin}: MelodyPlayerProps) {
  const {
    bgTracks,
    bgActiveTrackId,
    bgCurrentTrack,
    bgTrackTitle,
    bgEnabled,
    bgIsPlaying,
    bgVolume,
    bgAutoplayBlocked,
    bgError,
    playBackground,
    pauseBackground,
    toggleBackgroundEnabled,
    setBackgroundVolume,
    selectBackgroundTrack,
    uploadBackgroundFiles,
    deleteBackgroundTrack,
    dismissBackgroundAutoplayNotice,
    playlistTracks,
    playlistCurrentTrack,
    playlistTrackTitle,
    playlistEnabled,
    playlistIsPlaying,
    playlistVolume,
    playlistShuffle,
    playlistRepeat,
    playlistAutoplayBlocked,
    playlistError,
    playPlaylist,
    pausePlaylist,
    stopPlaylist,
    togglePlaylistEnabled,
    nextPlaylistTrack,
    prevPlaylistTrack,
    seekPlaylist,
    setPlaylistVolume,
    togglePlaylistShuffle,
    cyclePlaylistRepeat,
    selectPlaylistTrack,
    uploadPlaylistFiles,
    deletePlaylistTrack,
    dismissPlaylistAutoplayNotice,
  } = useMusic();

  const {currentTime, duration} = useMusicProgress();

  const handleBackgroundFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (picked.length > 0) {
      void uploadBackgroundFiles(picked, isAdmin);
    }
  };

  const handlePlaylistFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (picked.length > 0) {
      void uploadPlaylistFiles(picked, isAdmin);
    }
  };

  const activePlaylistIdx = playlistCurrentTrack
    ? playlistTracks.findIndex((t) => t.id === playlistCurrentTrack.id)
    : -1;

  const repeatLabel =
    playlistRepeat === 'one'
      ? 'Repeat One'
      : playlistRepeat === 'all'
        ? 'Repeat All'
        : 'Repeat Off';

  return (
    <section id="melodySection" className="mt-3 space-y-5 sm:mt-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            <HoverText text="Dual Independent Audio Studio" variant="soft" />
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#6a2c48] sm:text-4xl">
            <HoverText text="Our Music & Ambience 🎵" variant="display" />
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold ${
              bgIsPlaying
                ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                : 'border-[#f2c8d8] bg-white text-[#8f5770]'
            }`}
          >
            <Music2 className="h-3.5 w-3.5" />
            <span>BG: {bgIsPlaying ? 'Playing' : bgEnabled ? 'Paused' : 'Off'}</span>
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold ${
              playlistIsPlaying
                ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                : 'border-[#f2c8d8] bg-white text-[#8f5770]'
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            <span>
              Playlist: {playlistIsPlaying ? 'Playing' : playlistEnabled ? 'Paused' : 'Off'}
            </span>
          </span>
        </div>
      </div>

      {/* Browser Autoplay Prompt Banner (only shown if browser blocks playback) */}
      {bgAutoplayBlocked || playlistAutoplayBlocked ? (
        <div className="animate-pop-in flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eb9bbb] bg-[#fff2f7] px-4 py-3 text-xs text-[#6a2c48] shadow-sm">
          <p className="font-medium">
            Your browser paused automatic audio playback. Tap Start to begin sound cleanly! 🎵
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {bgAutoplayBlocked ? (
              <button
                type="button"
                onClick={() => void playBackground()}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3.5 text-xs font-semibold text-white shadow-sm"
              >
                <Play className="h-3 w-3" />
                <span>Start Background Music</span>
              </button>
            ) : null}
            {playlistAutoplayBlocked ? (
              <button
                type="button"
                onClick={() => void playPlaylist()}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3.5 text-xs font-semibold text-white shadow-sm"
              >
                <Play className="h-3 w-3" />
                <span>Start Playlist Song</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                dismissBackgroundAutoplayNotice();
                dismissPlaylistAutoplayNotice();
              }}
              className="cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-3 py-1 text-[11px] font-semibold text-[#8f5770]"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {/* =====================================================================
          PLAYER 1: BACKGROUND MUSIC SYSTEM 🎵 (Strictly Independent Audio)
          ===================================================================== */}
      <div className="rounded-[26px] border border-[#f5d5e1] bg-white/95 p-5 shadow-[0_14px_38px_rgba(184,72,117,0.08)] transition-all duration-200 hover:border-[#ebafc6] sm:p-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#f7e2ea] pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#fff0f6] text-[#c93b6b]">
              <Music2 className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#5e2942]">
                1. Background Music System 🎵
              </h3>
              <p className="text-xs text-[#9c657d]">
                Continuous ambience across all pages · Plays independently from Playlist
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleBackgroundEnabled()}
            aria-pressed={bgEnabled}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors ${
              bgEnabled
                ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                : 'border-[#e5cfd9] bg-white text-[#8f5770] hover:text-[#b8295c]'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            <span>Background {bgEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-[200px] flex-1 items-center gap-4">
            <div
              className={`grid h-15 w-15 shrink-0 place-items-center rounded-full border border-[#f3c6d7] bg-gradient-to-br from-[#ffe8f0] to-[#f8c4d8] text-[#b8295c] shadow-inner ${
                bgIsPlaying ? 'animate-spin-slow' : ''
              }`}
            >
              {bgCurrentTrack ? (
                <Disc3 className="h-7 w-7" />
              ) : (
                <Sparkles className="h-6 w-6" />
              )}
            </div>

            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[#5e2942] sm:text-lg">
                {bgTrackTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#9c657d]">
                {bgError
                  ? bgError
                  : !bgEnabled
                    ? 'Background music is turned OFF'
                    : bgIsPlaying
                      ? 'Playing continuously across all pages 🎶'
                      : 'Paused · Independent of Playlist audio'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (bgIsPlaying) {
                  pauseBackground();
                } else {
                  void playBackground();
                }
              }}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_6px_18px_rgba(201,59,107,0.26)] transition-transform hover:-translate-y-0.5"
            >
              {bgIsPlaying ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Pause BG</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>Play BG</span>
                </>
              )}
            </button>

            {isAdmin ? (
              <label className="no-glass relative inline-flex h-10 cursor-pointer items-center gap-2 overflow-hidden rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-4 text-xs font-semibold text-[#8d3a5c] whitespace-nowrap transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#ffe9f1] sm:text-sm">
                <Upload className="h-4 w-4 shrink-0" />
                <span>Upload BG Audio</span>
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  onChange={handleBackgroundFilePick}
                  className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            ) : (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] whitespace-nowrap hover:border-[#df6798] hover:text-[#b8295c]"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Admin to Upload BG</span>
              </button>
            )}
          </div>
        </div>

        {/* Background Music Independent Volume Control */}
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-[#f5dfe9] bg-[#fff9fb] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setBackgroundVolume(bgVolume > 0 ? 0 : 0.7)}
            aria-label="Mute or unmute background music"
            className="cursor-pointer rounded-lg p-1 hover:bg-[#ffeef5]"
          >
            <VolumeGlyph volume={bgVolume} />
          </button>
          <span className="text-xs font-semibold text-[#7d3655] whitespace-nowrap">
            BG Volume
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={bgVolume}
            onChange={(e) => setBackgroundVolume(Number(e.target.value))}
            aria-label="Background music volume slider"
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#fae1eb] accent-[#c93b6b]"
          />
          <span className="w-10 text-right text-xs font-semibold text-[#7d3655] tabular-nums">
            {Math.round(bgVolume * 100)}%
          </span>
        </div>

        {/* Background Track Selector (Built-in + Saved Background Songs) */}
        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold text-[#8f5770]">
            Select Background Sound ({bgTracks.length + 1} options):
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div
              role="button"
              tabIndex={0}
              onClick={() => selectBackgroundTrack(null, true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectBackgroundTrack(null, true);
                }
              }}
              className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                bgActiveTrackId === null
                  ? 'border-[#df6798] bg-[#fff3f8]'
                  : 'border-[#f4dce6] bg-[#fffafc] hover:border-[#ebafc6]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                    bgActiveTrackId === null
                      ? 'bg-gradient-to-br from-[#df5382] to-[#c93b6b] text-white'
                      : 'bg-[#ffeaf2] text-[#b8295c]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <span className="truncate font-semibold text-[#5e2942]">
                  Romantic Melody (Built-in)
                </span>
              </div>
              <span className="shrink-0 rounded-full border border-[#f2c8d8] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#8d3a5c]">
                {bgActiveTrackId === null
                  ? bgIsPlaying
                    ? 'Playing'
                    : 'Active'
                  : 'Use'}
              </span>
            </div>

            {bgTracks.map((track) => {
              const isSelected = bgCurrentTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectBackgroundTrack(track.id, true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectBackgroundTrack(track.id, true);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                    isSelected
                      ? 'border-[#df6798] bg-[#fff3f8]'
                      : 'border-[#f4dce6] bg-white hover:border-[#ebafc6]'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                        isSelected
                          ? 'bg-gradient-to-br from-[#df5382] to-[#c93b6b] text-white'
                          : 'bg-[#fff0f6] text-[#9c4c6b]'
                      }`}
                    >
                      <Music2 className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#5e2942]">
                        {track.name}
                      </p>
                      <p className="text-[10px] text-[#9c657d]">
                        {formatFileSize(track.size)} · Saved permanently
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded-full border border-[#f2c8d8] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#8d3a5c]">
                      {isSelected && bgIsPlaying
                        ? 'Playing'
                        : isSelected
                          ? 'Active'
                          : 'Play'}
                    </span>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void deleteBackgroundTrack(track.id, isAdmin);
                        }}
                        aria-label={`Delete background track ${track.name}`}
                        className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[#9c657d] hover:bg-[#ffe5ef] hover:text-[#b8295c]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* =====================================================================
          PLAYER 2: PLAYLIST MUSIC SYSTEM 🎧 (Strictly Independent Audio)
          ===================================================================== */}
      <div className="rounded-[26px] border border-[#f5d5e1] bg-white/95 p-5 shadow-[0_14px_38px_rgba(184,72,117,0.08)] transition-all duration-200 hover:border-[#ebafc6] sm:p-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#f7e2ea] pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#fff0f6] text-[#c93b6b]">
              <Headphones className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#5e2942]">
                2. Playlist Music Player 🎧 ({playlistTracks.length} songs)
              </h3>
              <p className="text-xs text-[#9c657d]">
                Plays simultaneously with Background Music or solo · Stays playing across pages
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={togglePlaylistEnabled}
              aria-pressed={playlistEnabled}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors ${
                playlistEnabled
                  ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                  : 'border-[#e5cfd9] bg-white text-[#8f5770] hover:text-[#b8295c]'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              <span>Playlist {playlistEnabled ? 'ON' : 'OFF'}</span>
            </button>

            {isAdmin ? (
              <label className="no-glass relative inline-flex h-9 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3.5 text-xs font-semibold text-[#b8295c] hover:border-[#df6798] hover:bg-[#ffe9f1]">
                <Plus className="h-3.5 w-3.5" />
                <span>Add Songs</span>
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  onChange={handlePlaylistFilePick}
                  className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            ) : (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Admin to Add</span>
              </button>
            )}
          </div>
        </div>

        {/* Now Playing Header + Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-[200px] flex-1 items-center gap-4">
            <div
              className={`grid h-15 w-15 shrink-0 place-items-center rounded-full border border-[#f3c6d7] bg-gradient-to-br from-[#ffe8f0] to-[#f8c4d8] text-[#b8295c] shadow-inner ${
                playlistIsPlaying ? 'animate-spin-slow' : ''
              }`}
            >
              <Disc3 className="h-7 w-7" />
            </div>

            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[#5e2942] sm:text-lg">
                {playlistTrackTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#9c657d]">
                {playlistError
                  ? playlistError
                  : playlistTracks.length === 0
                    ? 'Add songs to build your permanent playlist'
                    : playlistIsPlaying
                      ? `Track ${activePlaylistIdx + 1} of ${playlistTracks.length} · Playing simultaneously capable 🎶`
                      : `Track ${activePlaylistIdx + 1} of ${playlistTracks.length} · ${playlistEnabled ? 'Ready / Paused' : 'Turned OFF'}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={togglePlaylistShuffle}
              aria-pressed={playlistShuffle}
              title={playlistShuffle ? 'Shuffle On' : 'Shuffle Off'}
              className={`inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                playlistShuffle
                  ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                  : 'border-[#f2c8d8] bg-white text-[#7d3655] hover:border-[#df6798]'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Shuffle</span>
            </button>

            <button
              type="button"
              onClick={prevPlaylistTrack}
              disabled={playlistTracks.length === 0}
              aria-label="Previous song"
              title="Previous song"
              className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] transition-colors hover:border-[#df6798] hover:bg-[#fff5f9] hover:text-[#b8295c] disabled:opacity-40"
            >
              <SkipBack className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (playlistIsPlaying) {
                  pausePlaylist();
                } else {
                  void playPlaylist();
                }
              }}
              disabled={playlistTracks.length === 0}
              aria-label={playlistIsPlaying ? 'Pause playlist' : 'Play playlist'}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_6px_18px_rgba(201,59,107,0.26)] transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            >
              {playlistIsPlaying ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={stopPlaylist}
              disabled={playlistTracks.length === 0}
              aria-label="Stop playlist"
              title="Stop playlist"
              className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655] transition-colors hover:border-[#df6798] hover:bg-[#fff5f9] hover:text-[#b8295c] disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Stop</span>
            </button>

            <button
              type="button"
              onClick={nextPlaylistTrack}
              disabled={playlistTracks.length === 0}
              aria-label="Next song"
              title="Next song"
              className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#7d3655] transition-colors hover:border-[#df6798] hover:bg-[#fff5f9] hover:text-[#b8295c] disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={cyclePlaylistRepeat}
              title={repeatLabel}
              className={`inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                playlistRepeat !== 'off'
                  ? 'border-[#df6798] bg-[#ffeaf2] text-[#b8295c]'
                  : 'border-[#f2c8d8] bg-white text-[#7d3655] hover:border-[#df6798]'
              }`}
            >
              {playlistRepeat === 'one' ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {playlistRepeat === 'one'
                  ? 'Repeat 1'
                  : playlistRepeat === 'all'
                    ? 'Repeat'
                    : 'No Repeat'}
              </span>
            </button>
          </div>
        </div>

        {/* Playlist Seek Bar + Time */}
        <div className="mt-5 flex items-center gap-3 border-t border-[#f7e2ea] pt-4">
          <span className="w-10 text-xs font-medium text-[#8f5770] tabular-nums">
            {formatTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.5}
            value={Math.min(currentTime, duration || 0)}
            disabled={!playlistCurrentTrack}
            onChange={(e) => seekPlaylist(Number(e.target.value))}
            aria-label="Seek playlist song position"
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#fae1eb] accent-[#c93b6b] disabled:opacity-50"
          />
          <span className="w-10 text-right text-xs font-medium text-[#8f5770] tabular-nums">
            {formatTime(duration)}
          </span>
        </div>

        {/* Playlist Independent Volume Control */}
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-[#f5dfe9] bg-[#fff9fb] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setPlaylistVolume(playlistVolume > 0 ? 0 : 0.85)}
            aria-label="Mute or unmute playlist music"
            className="cursor-pointer rounded-lg p-1 hover:bg-[#ffeef5]"
          >
            <VolumeGlyph volume={playlistVolume} />
          </button>
          <span className="text-xs font-semibold text-[#7d3655] whitespace-nowrap">
            Playlist Volume
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={playlistVolume}
            onChange={(e) => setPlaylistVolume(Number(e.target.value))}
            aria-label="Playlist music volume slider"
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#fae1eb] accent-[#c93b6b]"
          />
          <span className="w-10 text-right text-xs font-semibold text-[#7d3655] tabular-nums">
            {Math.round(playlistVolume * 100)}%
          </span>
        </div>

        {/* Saved Playlist Queue */}
        <div className="mt-5 space-y-2 border-t border-[#f7e2ea] pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#6a2c48]">
              <ListMusic className="h-4 w-4 text-[#c93b6b]" />
              <span>Saved Playlist Queue ({playlistTracks.length})</span>
            </p>
            <span className="text-[11px] text-[#9c657d]">
              Tap any song to play without stopping background music
            </span>
          </div>

          {playlistTracks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#efc8d8] bg-[#fff9fb] px-4 py-6 text-center text-xs text-[#9c657d]">
              No playlist songs yet.{' '}
              {isAdmin
                ? 'Tap "Add Songs" above to upload MP3, WAV, or audio files permanently!'
                : 'Log in as Admin to add favorite songs here.'}
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {playlistTracks.map((track, idx) => {
                const isSelected = playlistCurrentTrack?.id === track.id;
                const isTrackPlaying = isSelected && playlistIsPlaying;
                return (
                  <div
                    key={track.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => selectPlaylistTrack(track.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectPlaylistTrack(track.id);
                      }
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors ${
                      isSelected
                        ? 'border-[#df6798] bg-[#fff3f8]'
                        : 'border-[#f4dce6] bg-white hover:border-[#ebafc6] hover:bg-[#fff7fa]'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-bold tabular-nums ${
                          isSelected
                            ? 'bg-gradient-to-br from-[#df5382] to-[#c93b6b] text-white'
                            : 'bg-[#fff0f6] text-[#9c4c6b]'
                        }`}
                      >
                        {isTrackPlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : isSelected ? (
                          <Play className="h-3.5 w-3.5" />
                        ) : (
                          idx + 1
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#5e2942]">
                          {track.name}
                        </p>
                        <p className="truncate text-[11px] text-[#9c657d]">
                          {isTrackPlaying
                            ? 'Now playing 🎧 · Saved permanently'
                            : `${formatFileSize(track.size)} · Saved permanently`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-full border border-[#f2c8d8] bg-white px-3 py-1 text-[11px] font-semibold text-[#8d3a5c]">
                        {isTrackPlaying
                          ? 'Playing'
                          : isSelected
                            ? 'Paused'
                            : 'Play'}
                      </span>

                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deletePlaylistTrack(track.id, isAdmin);
                          }}
                          aria-label={`Delete ${track.name}`}
                          className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-[#9c657d] hover:bg-[#ffe5ef] hover:text-[#b8295c]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          MUSIC SETTINGS PANEL ⚙️ (Unified Side-by-Side Overview)
          ===================================================================== */}
      <MusicSettingsPanel />
    </section>
  );
}
