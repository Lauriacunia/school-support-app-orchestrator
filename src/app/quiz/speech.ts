import { DOCUMENT, inject, OnDestroy, Service, signal } from '@angular/core';

export interface VoiceLike {
  lang: string;
  name?: string;
  default?: boolean;
  localService?: boolean;
}

const normalize = (lang: string) => lang.replace('_', '-').toLowerCase();

/**
 * Picks the voice for European Portuguese. A pt-PT voice always wins over pt-BR.
 * Without a pt-PT voice, a neutral "pt" voice is accepted; pt-BR is never chosen
 * here (the utterance still asks for pt-PT, so the browser decides on its own).
 */
export function pickVoice<T extends VoiceLike>(voices: readonly T[]): T | undefined {
  const pt = voices.filter((v) => normalize(v.lang) === 'pt-pt');
  if (pt.length > 0) return pt.find((v) => v.default) ?? pt.find((v) => v.localService) ?? pt[0];
  return voices.find((v) => normalize(v.lang) === 'pt');
}

/** Web Speech API wrapper. Safe on the server: it simply reports itself unavailable. */
@Service()
export class SpeechService implements OnDestroy {
  private readonly win = inject(DOCUMENT).defaultView as (Window & typeof globalThis) | null;
  private readonly synth: SpeechSynthesis | null =
    this.win && 'speechSynthesis' in this.win && 'SpeechSynthesisUtterance' in this.win
      ? this.win.speechSynthesis
      : null;
  private readonly voices = signal<SpeechSynthesisVoice[]>(this.synth?.getVoices() ?? []);
  readonly available = signal(this.synth !== null);
  private readonly _speaking = signal(false);
  /** True from speak() until the utterance ends, errors or is cancelled. */
  readonly speaking = this._speaking.asReadonly();
  private current: object | null = null;
  private readonly refreshVoices = () => this.voices.set(this.synth?.getVoices() ?? []);

  constructor() {
    // Voices load asynchronously in most browsers.
    this.synth?.addEventListener?.('voiceschanged', this.refreshVoices);
  }

  ngOnDestroy(): void {
    this.synth?.removeEventListener?.('voiceschanged', this.refreshVoices);
    this.synth?.cancel();
  }

  speak(text: string): void {
    if (!this.synth || !this.win) return;
    this.synth.cancel();
    const utterance = new this.win.SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-PT';
    utterance.rate = 0.9;
    // getVoices() again: the list may have filled since the last event.
    const voices = this.voices().length > 0 ? this.voices() : this.synth.getVoices();
    const voice = pickVoice(voices);
    if (voice) utterance.voice = voice;
    // Only the latest utterance may clear the flag (cancel() ends the previous one asynchronously).
    this.current = utterance;
    const done = () => {
      if (this.current === utterance) {
        this.current = null;
        this._speaking.set(false);
      }
    };
    utterance.onend = done;
    utterance.onerror = done;
    this._speaking.set(true);
    this.synth.speak(utterance);
  }

  cancel(): void {
    this.current = null;
    this._speaking.set(false);
    this.synth?.cancel();
  }
}
