export const SOUND_CUES = {
  click: [{ frequency: 560, duration: 0.075, volume: 0.11 }],
  select: [{ frequency: 480, duration: 0.09, volume: 0.12 }, { frequency: 640, duration: 0.11, volume: 0.09, delay: 0.035 }],
  timerTick: [{ frequency: 620, duration: 0.09, volume: 0.1 }],
  hurry: [{ frequency: 610, duration: 0.12, volume: 0.11 }, { frequency: 760, duration: 0.11, volume: 0.1, delay: 0.09 }],
  timeout: [{ frequency: 540, duration: 0.18, volume: 0.13 }, { frequency: 430, duration: 0.24, volume: 0.1, delay: 0.11 }],
  correct: [{ frequency: 523.25, duration: 0.2, volume: 0.12 }, { frequency: 659.25, duration: 0.2, volume: 0.12, delay: 0.12 }, { frequency: 783.99, duration: 0.34, volume: 0.13, delay: 0.25 }],
  wrong: [{ frequency: 392, duration: 0.18, volume: 0.1 }, { frequency: 329.63, duration: 0.24, volume: 0.09, delay: 0.12 }],
  steal: [{ frequency: 493.88, duration: 0.16, volume: 0.1 }, { frequency: 587.33, duration: 0.22, volume: 0.1, delay: 0.12 }],
  double: [{ frequency: 523.25, duration: 0.16, volume: 0.1 }, { frequency: 659.25, duration: 0.2, volume: 0.11, delay: 0.1 }],
  victory: [{ frequency: 523.25, duration: 0.2, volume: 0.11 }, { frequency: 659.25, duration: 0.2, volume: 0.11, delay: 0.13 }, { frequency: 783.99, duration: 0.24, volume: 0.11, delay: 0.26 }, { frequency: 659.25, duration: 0.34, volume: 0.1, delay: 0.43 }],
} as const;

/**
 * Sound Manager and Web Audio Synthesizer for offline game sound effects.
 */

class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;
  private currentTrackStop: (() => void) | null = null;
  private isTrackPlaying: boolean = false;
  private trackTimer: number | null = null;
  private activeEffectBus: GainNode | null = null;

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
      this.stopEffects();
      this.stopMelody();
    }
    return this.enabled;
  }

  public stopEffects() {
    if (!this.activeEffectBus) return;
    const bus = this.activeEffectBus;
    this.activeEffectBus = null;
    try {
      const now = this.ctx?.currentTime ?? 0;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(0.0001, now + 0.015);
      window.setTimeout(() => {
        try { bus.disconnect(); } catch {}
      }, 30);
    } catch (error) {
      console.warn('Unable to stop active sound effects.', error);
    }
  }

  // --- UI Sound Effects ---

  private playCue(cue: readonly { frequency: number; duration: number; volume: number; delay?: number }[]) {
    if (!this.enabled) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      if (this.activeEffectBus) {
        const previousBus = this.activeEffectBus;
        try {
          previousBus.gain.cancelScheduledValues(now);
          previousBus.gain.setValueAtTime(previousBus.gain.value, now);
          previousBus.gain.linearRampToValueAtTime(0.0001, now + 0.015);
          window.setTimeout(() => {
            try { previousBus.disconnect(); } catch {}
          }, 30);
        } catch (error) {
          console.warn('Unable to fade the previous sound effect.', error);
        }
      }

      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.62, now);
      bus.connect(ctx.destination);
      this.activeEffectBus = bus;

      for (const note of cue) {
        const startAt = now + (note.delay ?? 0);
        const stopAt = startAt + note.duration;
        const tone = ctx.createOscillator();
        const toneGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        tone.type = 'sine';
        tone.frequency.setValueAtTime(note.frequency, startAt);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, startAt);
        filter.Q.setValueAtTime(0.55, startAt);
        toneGain.gain.setValueAtTime(0.0001, startAt);
        toneGain.gain.linearRampToValueAtTime(note.volume, startAt + Math.min(0.025, note.duration * 0.2));
        toneGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
        tone.connect(toneGain);
        toneGain.connect(filter);
        filter.connect(bus);
        tone.start(startAt);
        tone.stop(stopAt + 0.01);
        tone.onended = () => {
          try {
            tone.disconnect();
            toneGain.disconnect();
            filter.disconnect();
          } catch (error) {
            console.warn('Unable to release a sound effect node.', error);
          }
        };
      }

      const lastNote = cue.reduce((end, note) => Math.max(end, (note.delay ?? 0) + note.duration), 0);
      window.setTimeout(() => {
        if (this.activeEffectBus !== bus) return;
        try {
          bus.disconnect();
        } catch (error) {
          console.warn('Unable to release the sound effect bus.', error);
        }
        this.activeEffectBus = null;
      }, (lastNote + 0.1) * 1000);
    } catch (error) {
      console.warn('Unable to play the requested sound effect.', error);
      this.stopEffects();
    }
  }

  public playClick() {
    this.playCue(SOUND_CUES.click);
  }

  public playSelect() {
    this.playCue(SOUND_CUES.select);
  }

  public playTimerTick() {
    this.playCue(SOUND_CUES.timerTick);
  }

  public playHurry() {
    this.playCue(SOUND_CUES.hurry);
  }

  public playTimeout() {
    this.playCue(SOUND_CUES.timeout);
  }

  public playCorrect() {
    this.playCue(SOUND_CUES.correct);
  }

  public playWrong() {
    this.playCue(SOUND_CUES.wrong);
  }

  public playSteal() {
    this.playCue(SOUND_CUES.steal);
  }

  public playDouble() {
    this.playCue(SOUND_CUES.double);
  }

  public playVictory() {
    this.playCue(SOUND_CUES.victory);
  }

  // Synthetic melody helper; this does not play original song or latmiya recordings.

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
   * Synthesizes a demonstration melody for songs or latmiyat question types.
   * This generated sound is not an original recording and must not be presented as one.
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

let youtubeApiPromise: Promise<void> | null = null;

export interface SoundCloudWidget {
  bind(eventName: string, listener: (event?: { currentPosition?: number }) => void): void;
  unbind(eventName: string): void;
  play(): void;
  pause(): void;
  seekTo(position: number): void;
}

interface SoundCloudWidgetApi {
  Widget(iframe: HTMLIFrameElement): SoundCloudWidget;
  Events: {
    READY: string;
    PLAY: string;
    PAUSE: string;
    PLAY_PROGRESS: string;
    FINISH: string;
    ERROR: string;
  };
}

declare global {
  interface Window {
    SC?: SoundCloudWidgetApi;
  }
}

let soundCloudApiPromise: Promise<void> | null = null;

export const loadSoundCloudWidgetApi = (): Promise<void> => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('SoundCloud playback requires a browser environment.'));
  }
  if (window.SC?.Widget) return Promise.resolve();
  if (soundCloudApiPromise) return soundCloudApiPromise;

  soundCloudApiPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://w.soundcloud.com/player/api.js"]'
    );
    const script = existingScript ?? document.createElement('script');
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
      if (error) reject(error);
      else if (window.SC?.Widget) resolve();
      else reject(new Error('SoundCloud widget API loaded without a player.'));
    };
    const timeout = window.setTimeout(() => {
      finish(new Error('Timed out loading the SoundCloud widget API.'));
    }, 15000);
    const onLoad = () => finish();
    const onError = () => finish(new Error('Unable to load the SoundCloud widget API.'));

    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    if (!existingScript) {
      script.src = 'https://w.soundcloud.com/player/api.js';
      script.async = true;
      document.head.appendChild(script);
    }
  }).catch(error => {
    soundCloudApiPromise = null;
    throw error;
  });

  return soundCloudApiPromise;
};

export const getSoundCloudEmbedUrl = (trackUrl?: string | null): string | null => {
  if (!trackUrl) return null;
  try {
    const parsedUrl = new URL(trackUrl);
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'soundcloud.com') return null;
    if (parsedUrl.pathname.split('/').filter(Boolean).length !== 2) return null;

    const embedUrl = new URL('https://w.soundcloud.com/player/');
    embedUrl.searchParams.set('url', parsedUrl.href);
    embedUrl.searchParams.set('auto_play', 'false');
    embedUrl.searchParams.set('hide_related', 'true');
    embedUrl.searchParams.set('show_comments', 'false');
    embedUrl.searchParams.set('show_user', 'false');
    embedUrl.searchParams.set('show_teaser', 'false');
    embedUrl.searchParams.set('show_artwork', 'false');
    embedUrl.searchParams.set('sharing', 'false');
    embedUrl.searchParams.set('download', 'false');
    embedUrl.searchParams.set('visual', 'false');
    return embedUrl.href;
  } catch {
    return null;
  }
};

export const loadYouTubeIframeApi = (): Promise<void> => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('YouTube playback requires a browser environment.'));
  }
  if (window.YT?.Player) return Promise.resolve();
  if (youtubeApiPromise) return youtubeApiPromise;

  youtubeApiPromise = new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      finish(new Error('Timed out loading the YouTube player API.'));
    }, 15000);
    const previousReady = window.onYouTubeIframeAPIReady;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    };

    window.onYouTubeIframeAPIReady = () => {
      try {
        previousReady?.();
      } finally {
        if (window.YT?.Player) finish();
        else finish(new Error('YouTube player API initialized without a player.'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (existingScript) {
      existingScript.addEventListener('error', () => {
        finish(new Error('Unable to load the YouTube player API.'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => finish(new Error('Unable to load the YouTube player API.'));
    document.head.appendChild(script);
  }).catch(error => {
    youtubeApiPromise = null;
    throw error;
  });

  return youtubeApiPromise;
};

/**
 * Validates a YouTube Video ID format (11 characters alphanumeric and underscores/hyphens, excluding placeholders)
 */
export const isValidYoutubeId = (id?: string | null): boolean => {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  return /^[a-zA-Z0-9_-]{11}$/.test(trimmed) && !trimmed.startsWith('yt_');
};

export const getYouTubePlaybackErrorMessage = (code?: number): string => {
  switch (code) {
    case 2:
      return 'معرّف المقطع أو إعدادات تشغيله غير صالحة.';
    case 5:
      return 'تعذّر على مشغل HTML5 تشغيل هذا المقطع. قد يكون السبب صيغة البث أو قيود المتصفح أو Android WebView.';
    case 100:
      return 'المقطع محذوف أو خاص أو غير متاح.';
    case 101:
    case 150:
      return 'مالك المقطع لا يسمح بتضمينه داخل اللعبة.';
    case 153:
      return 'رفض YouTube التشغيل لعدم توفر بيانات تعريف أو إحالة صالحة للطلب.';
    default:
      return 'تعذّر تشغيل المقطع من YouTube. تحقق من الاتصال أو اختر ملفاً صوتياً من جهازك.';
  }
};

export const isPlayableAudioContentType = (contentType?: string | null): boolean => {
  const normalized = contentType?.split(';', 1)[0].trim().toLowerCase();
  return Boolean(normalized && (normalized.startsWith('audio/') || normalized === 'application/octet-stream'));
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
