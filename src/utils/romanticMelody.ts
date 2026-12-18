// Soft built-in romantic music-box melody using Web Audio API
// Used automatically on Welcome Celebration when no custom song is uploaded in Admin Panel

const MELODY_NOTES: Array<{freq: number; dur: number}> = [
  // Gentle romantic waltz phrase (C major / A minor / F major / G major feel)
  {freq: 523.25, dur: 0.45}, // C5
  {freq: 659.25, dur: 0.45}, // E5
  {freq: 783.99, dur: 0.65}, // G5
  {freq: 659.25, dur: 0.45}, // E5
  {freq: 587.33, dur: 0.45}, // D5
  {freq: 659.25, dur: 0.85}, // E5

  {freq: 440.0, dur: 0.45}, // A4
  {freq: 523.25, dur: 0.45}, // C5
  {freq: 659.25, dur: 0.65}, // E5
  {freq: 587.33, dur: 0.45}, // D5
  {freq: 523.25, dur: 0.45}, // C5
  {freq: 493.88, dur: 0.85}, // B4

  {freq: 349.23, dur: 0.45}, // F4
  {freq: 440.0, dur: 0.45}, // A4
  {freq: 523.25, dur: 0.65}, // C5
  {freq: 659.25, dur: 0.45}, // E5
  {freq: 587.33, dur: 0.45}, // D5
  {freq: 523.25, dur: 0.75}, // C5

  {freq: 392.0, dur: 0.45}, // G4
  {freq: 493.88, dur: 0.45}, // B4
  {freq: 587.33, dur: 0.65}, // D5
  {freq: 659.25, dur: 0.45}, // E5
  {freq: 587.33, dur: 0.45}, // D5
  {freq: 523.25, dur: 1.0}, // C5
];

const BIRTHDAY_NOTES: Array<{freq: number; dur: number}> = [
  {freq: 392.0, dur: 0.34}, // G4
  {freq: 392.0, dur: 0.24}, // G4
  {freq: 440.0, dur: 0.52}, // A4
  {freq: 392.0, dur: 0.52}, // G4
  {freq: 523.25, dur: 0.52}, // C5
  {freq: 493.88, dur: 0.92}, // B4

  {freq: 392.0, dur: 0.34}, // G4
  {freq: 392.0, dur: 0.24}, // G4
  {freq: 440.0, dur: 0.52}, // A4
  {freq: 392.0, dur: 0.52}, // G4
  {freq: 587.33, dur: 0.52}, // D5
  {freq: 523.25, dur: 0.92}, // C5

  {freq: 392.0, dur: 0.34}, // G4
  {freq: 392.0, dur: 0.24}, // G4
  {freq: 783.99, dur: 0.52}, // G5
  {freq: 659.25, dur: 0.52}, // E5
  {freq: 523.25, dur: 0.52}, // C5
  {freq: 493.88, dur: 0.52}, // B4
  {freq: 440.0, dur: 0.85}, // A4

  {freq: 698.46, dur: 0.34}, // F5
  {freq: 698.46, dur: 0.24}, // F5
  {freq: 659.25, dur: 0.52}, // E5
  {freq: 523.25, dur: 0.52}, // C5
  {freq: 587.33, dur: 0.52}, // D5
  {freq: 523.25, dur: 1.05}, // C5
];

export type MelodyTheme = 'romantic' | 'birthday';

class RomanticMelodyEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private playing = false;
  private noteIndex = 0;
  private theme: MelodyTheme = 'romantic';
  private volume = 0.7;

  isPlaying(): boolean {
    return this.playing;
  }

  getTheme(): MelodyTheme {
    return this.theme;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(nextVolume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(nextVolume) ? nextVolume : 0.7));
    this.volume = clamped;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
    }
  }

  start(theme: MelodyTheme = 'romantic'): boolean {
    if (this.playing && this.theme === theme) return true;
    this.stop();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;
      if (!AudioCtx) return false;
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtx();
        this.masterGain = null;
      }
      if (!this.masterGain) {
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.theme = theme;
      this.playing = true;
      this.noteIndex = 0;
      this.scheduleNext();
      return true;
    } catch {
      this.playing = false;
      return false;
    }
  }

  stop(): void {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  private scheduleNext(): void {
    if (!this.playing || !this.ctx) return;

    const notes = this.theme === 'birthday' ? BIRTHDAY_NOTES : MELODY_NOTES;
    const note = notes[this.noteIndex % notes.length];
    this.playTone(note.freq, note.dur);
    this.noteIndex = (this.noteIndex + 1) % notes.length;

    this.timerId = window.setTimeout(() => {
      this.scheduleNext();
    }, note.dur * 1000);
  }

  private playTone(freq: number, durationSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const harmony = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const harmonyGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    harmony.type = 'triangle';
    harmony.frequency.setValueAtTime(freq * 0.5, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec * 0.95);

    harmonyGain.gain.setValueAtTime(0.0001, now);
    harmonyGain.gain.exponentialRampToValueAtTime(0.045, now + 0.05);
    harmonyGain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec * 0.95);

    osc.connect(gain);
    harmony.connect(harmonyGain);
    gain.connect(this.masterGain);
    harmonyGain.connect(this.masterGain);

    osc.start(now);
    harmony.start(now);
    osc.stop(now + durationSec);
    harmony.stop(now + durationSec);
  }
}

export const romanticMelody = new RomanticMelodyEngine();
