import {
  DOCUMENT,
  effect,
  inject,
  InjectionToken,
  OnDestroy,
  Service,
  signal,
  untracked,
} from '@angular/core';
import { SpeechService } from './speech';

/** Where the track lives (see public/audio/README.md for its source and licence). */
export const QUIZ_MUSIC_URL = '/audio/quiz-music.mp3';
export const MUSIC_MUTED_KEY = 'quiz-music-muted';
export const MUSIC_VOLUME = 0.3;
export const MUSIC_DUCKED_VOLUME = 0.08;
/** Time constant of the gain ramp (seconds): short enough to feel instant, long enough to avoid clicks. */
const RAMP_SECONDS = 0.05;

/** The subset of HTMLAudioElement the service uses, so tests can fake it. */
export interface MusicTrack {
  loop: boolean;
  volume: number;
  preload: string;
  currentTime: number;
  play(): Promise<void> | void;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
  addEventListener(type: 'error', listener: () => void): void;
  removeEventListener(type: 'error', listener: () => void): void;
}

/** The subset of AudioContext the service uses. */
export interface MusicGainNode {
  gain: {
    value: number;
    setTargetAtTime(target: number, startTime: number, timeConstant: number): unknown;
  };
  connect(destination: unknown): unknown;
}
export interface MusicContext {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: unknown;
  createMediaElementSource(audio: MusicTrack): { connect(destination: unknown): unknown };
  createGain(): MusicGainNode;
  resume(): Promise<void>;
  close(): Promise<void>;
}

/** Creates the audio element; returns null where there is no audio (server). */
export const MUSIC_AUDIO_FACTORY = new InjectionToken<(url: string) => MusicTrack | null>(
  'MUSIC_AUDIO_FACTORY',
  {
    providedIn: 'root',
    factory: () => (url) => (typeof Audio === 'undefined' ? null : new Audio(url)),
  },
);

/** Creates the Web Audio context; returns null where it is unavailable. */
export const MUSIC_CONTEXT_FACTORY = new InjectionToken<() => MusicContext | null>(
  'MUSIC_CONTEXT_FACTORY',
  {
    providedIn: 'root',
    factory: () => () => {
      const g = globalThis as unknown as {
        AudioContext?: new () => MusicContext;
        webkitAudioContext?: new () => MusicContext;
      };
      const Ctor = g.AudioContext ?? g.webkitAudioContext;
      return Ctor ? new Ctor() : null;
    },
  },
);

/**
 * Looping background music for the quiz. Provided by the game component, so it is released
 * with it. A no-op on the server and whenever the track is missing or cannot play.
 *
 * The level is set through a Web Audio gain node, because iOS Safari ignores
 * `HTMLMediaElement.volume`. Without Web Audio, the music is paused while the voice speaks
 * instead of being ducked, so it never plays at full volume over the voice.
 */
@Service({ autoProvided: false })
export class MusicService implements OnDestroy {
  private readonly doc = inject(DOCUMENT);
  private readonly speech = inject(SpeechService);
  private readonly audioFactory = inject(MUSIC_AUDIO_FACTORY);
  private readonly contextFactory = inject(MUSIC_CONTEXT_FACTORY);
  private context: MusicContext | null = null;
  private gain: MusicGainNode | null = null;
  /** True once Web Audio was tried (and failed), so the pause-during-speech fallback applies. */
  private fallback = false;
  private contextTried = false;
  /** True between the start of a game and its results. */
  private running = false;

  private readonly onError = () => this.release(true);
  private readonly onVisibility = () => {
    if (this.doc.visibilityState === 'hidden') this.audio?.pause();
    else if (this.shouldPlay()) this.play();
  };

  private audio: MusicTrack | null = this.openAudio();
  readonly muted = signal(this.readMuted());
  /** False on the server or once the track failed to load: the mute button is then hidden. */
  readonly available = signal(this.audio !== null);

  /** Follows the voice: lowers the music while it speaks (or pauses it, in the fallback). */
  private readonly followSpeech = effect(() => {
    const speaking = this.speech.speaking();
    untracked(() => this.applyLevel(speaking));
  });

  ngOnDestroy(): void {
    this.release(false);
  }

  /** Call synchronously from a click handler: browsers only allow audio after a gesture. */
  start(): void {
    this.running = true;
    if (this.audio) this.audio.currentTime = 0;
    if (this.shouldPlay()) this.play();
  }

  stop(): void {
    this.running = false;
    this.audio?.pause();
  }

  /** Call synchronously from a click handler. */
  toggleMuted(): void {
    const muted = !this.muted();
    this.muted.set(muted);
    this.writeMuted(muted);
    if (muted) this.audio?.pause();
    else if (this.shouldPlay()) this.play();
  }

  private openAudio(): MusicTrack | null {
    const audio = this.audioFactory(QUIZ_MUSIC_URL);
    if (!audio) return null;
    audio.loop = true;
    audio.preload = 'metadata';
    audio.addEventListener('error', this.onError);
    this.doc.addEventListener('visibilitychange', this.onVisibility);
    return audio;
  }

  private shouldPlay(): boolean {
    if (this.fallback && this.speech.speaking()) return false;
    return this.running && !this.muted() && this.doc.visibilityState !== 'hidden';
  }

  private level(speaking: boolean): number {
    return speaking ? MUSIC_DUCKED_VOLUME : MUSIC_VOLUME;
  }

  /** Reacts to speech starting or ending. */
  private applyLevel(speaking: boolean): void {
    if (!this.audio) return;
    if (this.gain && this.context) {
      this.gain.gain.setTargetAtTime(this.level(speaking), this.context.currentTime, RAMP_SECONDS);
    } else if (this.fallback) {
      if (speaking) this.audio.pause();
      else if (this.shouldPlay()) this.play();
    }
  }

  /**
   * Routes the audio through a gain node. Runs once, inside the first click, so the context
   * is allowed to start. If Web Audio is missing or throws, switches to the fallback.
   */
  private setupGraph(): void {
    if (this.contextTried || !this.audio) return;
    this.contextTried = true;
    let context: MusicContext | null = null;
    try {
      context = this.contextFactory();
      if (!context) throw new Error('No AudioContext');
      const gain = context.createGain();
      gain.gain.value = this.level(this.speech.speaking());
      context.createMediaElementSource(this.audio).connect(gain);
      gain.connect(context.destination);
      this.context = context;
      this.gain = gain;
      this.audio.volume = 1;
    } catch {
      this.closeContext(context);
      this.fallback = true;
      // Desktop browsers honour the element volume; iOS ignores it, hence the pause during speech.
      this.audio.volume = MUSIC_VOLUME;
    }
  }

  private play(): void {
    if (!this.audio) return;
    this.setupGraph();
    if (this.fallback && this.speech.speaking()) return;
    try {
      const context = this.context;
      if (context && context.state !== 'running') void context.resume().catch(() => undefined);
      // Rejections (autoplay policy, missing file) are swallowed: the game works without music.
      void Promise.resolve(this.audio.play()).catch(() => undefined);
    } catch {
      // Some browsers throw synchronously.
    }
  }

  private closeContext(context: MusicContext | null): void {
    try {
      void context?.close().catch(() => undefined);
    } catch {
      // Already closed.
    }
  }

  private release(failed: boolean): void {
    const audio = this.audio;
    if (!audio) return;
    this.audio = null;
    this.doc.removeEventListener('visibilitychange', this.onVisibility);
    audio.removeEventListener('error', this.onError);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    this.closeContext(this.context);
    this.context = null;
    this.gain = null;
    if (failed) this.available.set(false);
  }

  private storage(): Storage | null {
    try {
      return this.doc.defaultView?.localStorage ?? null;
    } catch {
      return null;
    }
  }

  private readMuted(): boolean {
    try {
      return this.storage()?.getItem(MUSIC_MUTED_KEY) === '1';
    } catch {
      return false;
    }
  }

  private writeMuted(muted: boolean): void {
    try {
      this.storage()?.setItem(MUSIC_MUTED_KEY, muted ? '1' : '0');
    } catch {
      // Private mode: the choice just lasts for this visit.
    }
  }
}
