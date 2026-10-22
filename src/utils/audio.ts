/**
 * Sound Manager and Web Audio Synthesizer
 * Provides offline synthesized sound effects, victory jingles, and
 * melodic audio clips for Iraqi Songs & Husseini Latmiyat questions.
 */

class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;
  private currentTrackStop: (() => void) | null = null;
  private isTrackPlaying: boolean = false;
  private trackTimer: number | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tarabba_sound_enabled');
      if (saved !== null) {
        this.enabled = saved === 'true';
      }
    }
  }

  public initCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggleMute(): boolean {
    this.enabled = !this.enabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem('tarabba_sound_enabled', String(this.enabled));
    }
    if (this.enabled) {
      this.playClick();
    } else {
      this.stopMelody();
    }
    return this.enabled;
  }

  // --- UI Sound Effects ---

  public playClick() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.05);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {
      // ignore
    }
  }

  public playSelect() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.14);
    } catch {
      // ignore
    }
  }

  public playTimerTick() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.03);
    } catch {
      // ignore
    }
  }

  public playHurry() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(950, ctx.currentTime);
      osc.frequency.setValueAtTime(1150, ctx.currentTime + 0.04);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch {
      // ignore
    }
  }

  public playCorrect() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
        gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.08);
        osc.stop(ctx.currentTime + idx * 0.08 + 0.25);
      });
    } catch {
      // ignore
    }
  }

  public playWrong() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const notes = [280, 220, 180];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.1);
        gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.1 + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.1);
        osc.stop(ctx.currentTime + idx * 0.1 + 0.2);
      });
    } catch {
      // ignore
    }
  }

  public playSteal() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const freqs = [350, 520, 700, 950];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.07);
        gain.gain.setValueAtTime(0.2, ctx.currentTime + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.07 + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.07);
        osc.stop(ctx.currentTime + idx * 0.07 + 0.2);
      });
    } catch {
      // ignore
    }
  }

  public playDouble() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const freqs = [400, 600, 800, 1200];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.06);
        gain.gain.setValueAtTime(0.1, ctx.currentTime + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.06 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.06);
        osc.stop(ctx.currentTime + idx * 0.06 + 0.18);
      });
    } catch {
      // ignore
    }
  }

  public playVictory() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const melody = [
        { f: 523.25, d: 0.15 },
        { f: 659.25, d: 0.15 },
        { f: 783.99, d: 0.15 },
        { f: 1046.5, d: 0.35 },
        { f: 783.99, d: 0.12 },
        { f: 1046.5, d: 0.6 },
      ];
      let t = ctx.currentTime;
      melody.forEach(note => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note.f, t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + note.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + note.d);
        t += note.d * 0.85;
      });
    } catch {
      // ignore
    }
  }

  // --- Melodic Audio Clip Synthesizer for Songs & Latmiyat (Up to 60 seconds) ---

  public isPlayingMelody(): boolean {
    return this.isTrackPlaying;
  }

  public stopMelody() {
    if (this.currentTrackStop) {
      try {
        this.currentTrackStop();
      } catch {
        // ignore
      }
      this.currentTrackStop = null;
    }
    if (this.trackTimer) {
      clearInterval(this.trackTimer);
      this.trackTimer = null;
    }
    this.isTrackPlaying = false;
  }

  /**
   * Synthesizes and plays an authentic melodic audio clip for songs or latmiyat
   * @param type 'song' | 'latmiya'
   * @param snippetSeed number or string used to generate unique distinct melodies
   * @param onTimeUpdate callback for current elapsed seconds
   * @param onEnd callback when playback completes (max 60 seconds)
   */
  public playMelodicClip(
    type: 'song' | 'latmiya',
    snippetSeed: string,
    onTimeUpdate: (seconds: number) => void,
    onEnd: () => void
  ) {
    this.stopMelody();
    const ctx = this.initCtx();
    if (!ctx) return;

    this.isTrackPlaying = true;
    let elapsedSeconds = 0;
    const maxDuration = 60; // 60 seconds as requested

    // Pick scale and tempo based on seed and type
    let hash = 0;
    for (let i = 0; i < snippetSeed.length; i++) {
      hash = (hash << 5) - hash + snippetSeed.charCodeAt(i);
      hash |= 0;
    }
    const seedVal = Math.abs(hash);

    // Traditional Iraqi Maqamat scales (Bayati, Rast, Hijaz, Nahawand)
    const iraqiSongScales = [
      // Bayati D: D4, E4 half flat (~311), F4, G4, A4, Bb4, C5, D5
      [293.66, 311.13, 349.23, 392.0, 440.0, 466.16, 523.25, 587.33],
      // Rast C: C4, D4, E4 half flat (~330), F4, G4, A4, B4 half flat, C5
      [261.63, 293.66, 330.0, 349.23, 392.0, 440.0, 493.88, 523.25],
      // Hijaz D: D4, Eb4, F#4, G4, A4, Bb4, C5, D5
      [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 523.25, 587.33],
      // Nahawand C: C4, D4, Eb4, F4, G4, Ab4, B4, C5
      [261.63, 293.66, 311.13, 349.23, 392.0, 415.3, 493.88, 523.25],
    ];

    // Solemn Husseini Latmiya cadences (Bayati, Saba, Hijaz with gentle rhythm)
    const latmiyaScales = [
      // Saba D: D4, E4 half-flat, F4, Gb4, A4, Bb4, C5
      [293.66, 311.13, 349.23, 369.99, 440.0, 466.16, 523.25],
      // Bayati Husseini: D4, Eb4, F4, G4, A4, Bb4
      [293.66, 315.0, 349.23, 392.0, 440.0, 466.16],
      // Hijaz Kar: C4, Db4, E4, F4, G4, Ab4, B4, C5
      [261.63, 277.18, 329.63, 349.23, 392.0, 415.3, 493.88, 523.25],
    ];

    const scales = type === 'song' ? iraqiSongScales : latmiyaScales;
    const scale = scales[seedVal % scales.length];
    const bpm = type === 'song' ? 88 + (seedVal % 24) : 66 + (seedVal % 16);
    const beatDuration = 60 / bpm;

    // Pattern generator for melody
    const activeNodes: (OscillatorNode | GainNode)[] = [];
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.enabled ? 0.35 : 0.001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    // Rhythm bass/percussion pulse generator
    const scheduleBeat = (time: number, isDownbeat: boolean) => {
      if (!this.isTrackPlaying) return;
      try {
        const drumOsc = ctx.createOscillator();
        const drumGain = ctx.createGain();
        drumOsc.type = 'sine';
        const startFreq = type === 'song' ? (isDownbeat ? 120 : 90) : (isDownbeat ? 85 : 70);
        drumOsc.frequency.setValueAtTime(startFreq, time);
        drumOsc.frequency.exponentialRampToValueAtTime(30, time + 0.12);
        drumGain.gain.setValueAtTime(isDownbeat ? 0.22 : 0.12, time);
        drumGain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
        drumOsc.connect(drumGain);
        drumGain.connect(masterGain);
        drumOsc.start(time);
        drumOsc.stop(time + 0.16);
      } catch {
        // ignore
      }
    };

    // Melodic instrument note
    const scheduleNote = (freq: number, time: number, duration: number, isOrnament: boolean = false) => {
      if (!this.isTrackPlaying) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        // Iraqi acoustic timbre: triangle + slight warmth
        osc.type = type === 'song' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, time);

        // Gentle vibrato
        if (duration > 0.4) {
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.frequency.setValueAtTime(5, time);
          lfoGain.gain.setValueAtTime(freq * 0.015, time);
          lfo.connect(osc.frequency);
          lfo.start(time);
          lfo.stop(time + duration);
        }

        const noteVol = isOrnament ? 0.12 : 0.22;
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(noteVol, time + 0.03);
        gain.gain.setValueAtTime(noteVol * 0.8, time + duration * 0.7);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(time);
        osc.stop(time + duration + 0.05);
      } catch {
        // ignore
      }
    };

    // Pre-calculate 60 seconds of musical phrases
    let curTime = ctx.currentTime + 0.05;
    let stepIndex = 0;
    const phraseLength = 8; // 8-beat phrases

    while (curTime < ctx.currentTime + maxDuration + 1) {
      const phraseStep = stepIndex % phraseLength;
      const isDownbeat = phraseStep === 0 || phraseStep === 4;

      // Rhythm pulse
      scheduleBeat(curTime, isDownbeat);

      // Melody note
      const noteOffset = ((seedVal * 7 + stepIndex * 3) % scale.length);
      const noteFreq = scale[noteOffset];
      const noteDuration = beatDuration * (phraseStep % 2 === 0 ? 0.9 : 0.6);
      scheduleNote(noteFreq, curTime, noteDuration);

      // Add ornamental grace note occasionally
      if (phraseStep === 3 || phraseStep === 7) {
        const graceFreq = scale[(noteOffset + 1) % scale.length];
        scheduleNote(graceFreq, curTime + beatDuration * 0.5, beatDuration * 0.35, true);
      }

      curTime += beatDuration;
      stepIndex++;
    }

    // Interval to track elapsed seconds and update caller
    this.trackTimer = window.setInterval(() => {
      if (!this.isTrackPlaying) {
        if (this.trackTimer) clearInterval(this.trackTimer);
        return;
      }
      elapsedSeconds += 1;
      onTimeUpdate(elapsedSeconds);

      if (elapsedSeconds >= maxDuration) {
        this.stopMelody();
        onEnd();
      }
    }, 1000);

    this.currentTrackStop = () => {
      this.isTrackPlaying = false;
      try {
        masterGain.gain.setValueAtTime(masterGain.gain.value, ctx.currentTime);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
        setTimeout(() => {
          try {
            masterGain.disconnect();
          } catch {
            // ignore
          }
        }, 250);
      } catch {
        // ignore
      }
      activeNodes.forEach(n => {
        try {
          if ('stop' in n && typeof n.stop === 'function') n.stop();
          n.disconnect();
        } catch {
          // ignore
        }
      });
    };
  }
}

export const soundManager = new SoundManager();
export const audio = soundManager;

/**
 * Validates a YouTube Video ID format (11 characters alphanumeric and underscores/hyphens, excluding placeholders)
 */
export const isValidYoutubeId = (id?: string | null): boolean => {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  return /^[a-zA-Z0-9_-]{11}$/.test(trimmed) && !trimmed.startsWith('yt_');
};

/**
 * Computes maximum audio duration capped strictly at 60 seconds
 */
export const computeAudioDuration = (audioDuration?: number): number => {
  return Math.min(audioDuration || 60, 60);
};

/**
 * Formats elapsed seconds into mm:ss
 */
export const formatAudioSeconds = (sec: number): string => {
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m < 10 ? '0' : ''}${m}:${rem < 10 ? '0' : ''}${rem}`;
};
