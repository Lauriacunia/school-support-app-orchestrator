import { TestBed } from '@angular/core/testing';
import { pickVoice, SpeechService } from './speech';

const voice = (lang: string, extra: object = {}) => ({ lang, name: lang, ...extra });

describe('pickVoice', () => {
  it('prefers pt-PT over pt-BR, whatever the order', () => {
    const br = voice('pt-BR');
    const pt = voice('pt-PT');
    expect(pickVoice([br, pt])).toBe(pt);
    expect(pickVoice([pt, br])).toBe(pt);
  });

  it('accepts underscores and different casing', () => {
    const pt = voice('pt_pt');
    expect(pickVoice([voice('en-US'), pt])).toBe(pt);
  });

  it('prefers the default voice among several pt-PT voices', () => {
    const a = voice('pt-PT');
    const b = voice('pt-PT', { default: true });
    expect(pickVoice([a, b])).toBe(b);
  });

  it('never picks pt-BR or other languages when there is no pt-PT voice', () => {
    expect(pickVoice([voice('pt-BR'), voice('es-ES')])).toBeUndefined();
    expect(pickVoice([])).toBeUndefined();
  });

  it('falls back to a plain "pt" voice', () => {
    const pt = voice('pt');
    expect(pickVoice([voice('pt-BR'), pt])).toBe(pt);
  });
});

class FakeUtterance {
  lang = '';
  rate = 1;
  voice: unknown = null;
  constructor(public text: string) {}
}

function installSpeech(voices: ReturnType<typeof voice>[]) {
  const listeners: Record<string, () => void> = {};
  const synth = {
    cancel: vi.fn(),
    speak: vi.fn(),
    getVoices: vi.fn(() => voices),
    addEventListener: vi.fn((name: string, fn: () => void) => (listeners[name] = fn)),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return { synth, listeners };
}

describe('SpeechService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is unavailable when the API is missing', () => {
    const service = TestBed.inject(SpeechService);
    expect(service.available()).toBe(false);
    expect(() => service.speak('olá')).not.toThrow();
    expect(() => service.cancel()).not.toThrow();
  });

  it('speaks in pt-PT with the pt-PT voice, cancelling earlier speech first', () => {
    const pt = voice('pt-PT');
    const { synth } = installSpeech([voice('pt-BR'), pt]);
    const service = TestBed.inject(SpeechService);
    expect(service.available()).toBe(true);
    service.speak('Olá');
    const utterance = synth.speak.mock.calls[0][0] as FakeUtterance;
    expect(utterance.text).toBe('Olá');
    expect(utterance.lang).toBe('pt-PT');
    expect(utterance.voice).toBe(pt);
    expect(synth.cancel.mock.invocationCallOrder[0]).toBeLessThan(synth.speak.mock.invocationCallOrder[0]);
  });

  it('does not set a voice when only pt-BR exists, but still asks for pt-PT', () => {
    const { synth } = installSpeech([voice('pt-BR')]);
    TestBed.inject(SpeechService).speak('Olá');
    const utterance = synth.speak.mock.calls[0][0] as FakeUtterance;
    expect(utterance.voice).toBeNull();
    expect(utterance.lang).toBe('pt-PT');
  });

  it('picks up voices that load later (voiceschanged)', () => {
    const voices: ReturnType<typeof voice>[] = [];
    const { synth, listeners } = installSpeech(voices);
    const service = TestBed.inject(SpeechService);
    voices.push(voice('pt-BR'), voice('pt-PT'));
    listeners['voiceschanged']();
    service.speak('Olá');
    expect((synth.speak.mock.calls[0][0] as FakeUtterance).voice).toMatchObject({ lang: 'pt-PT' });
  });

  it('cancel() stops the speech', () => {
    const { synth } = installSpeech([]);
    const service = TestBed.inject(SpeechService);
    synth.cancel.mockClear();
    service.cancel();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
  });
});
