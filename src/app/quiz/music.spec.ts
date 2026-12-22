import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { contentInterceptor } from '../../testing/content-fixtures';
import {
  MUSIC_AUDIO_FACTORY,
  MUSIC_CONTEXT_FACTORY,
  MUSIC_DUCKED_VOLUME,
  MUSIC_MUTED_KEY,
  MUSIC_VOLUME,
  MusicContext,
  MusicTrack,
  QUIZ_MUSIC_URL,
} from './music';
import { QUIZ_NOW, QUIZ_RANDOM } from './quiz-game';
import { QuizPage } from './quiz-page';

const WEEK = '2026-09-21-portugues';
let now = 1000;

class FakeAudio implements MusicTrack {
  loop = false;
  volume = 1;
  preload = '';
  currentTime = 0;
  paused = true;
  released = false;
  rejectPlay = false;
  private listeners = new Set<() => void>();
  play = vi.fn(() => {
    this.paused = false;
    return this.rejectPlay ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve();
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  load = vi.fn(() => {
    this.released = true;
  });
  removeAttribute = vi.fn();
  addEventListener(_t: 'error', l: () => void) {
    this.listeners.add(l);
  }
  removeEventListener(_t: 'error', l: () => void) {
    this.listeners.delete(l);
  }
  fail() {
    this.listeners.forEach((l) => l());
  }
}

class FakeContext implements MusicContext {
  state = 'suspended';
  currentTime = 1;
  destination = {};
  gain = { value: -1, setTargetAtTime: vi.fn() };
  node = { gain: this.gain, connect: vi.fn() };
  source = { connect: vi.fn() };
  resume = vi.fn(() => {
    this.state = 'running';
    return Promise.resolve();
  });
  close = vi.fn(() => {
    this.state = 'closed';
    return Promise.resolve();
  });
  createGain = vi.fn(() => this.node);
  createMediaElementSource = vi.fn(() => this.source);
  /** Last level asked for through setTargetAtTime, or the initial value. */
  get level() {
    const calls = this.gain.setTargetAtTime.mock.calls;
    return calls.length ? calls[calls.length - 1][0] : this.gain.value;
  }
}

class FakeUtterance {
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

let audio: FakeAudio;
let ctx: FakeContext | null;
let utterances: FakeUtterance[];
let store: Record<string, string>;

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

async function render() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([contentInterceptor()])),
      { provide: QUIZ_RANDOM, useValue: () => 0 },
      { provide: QUIZ_NOW, useValue: () => now },
      { provide: MUSIC_AUDIO_FACTORY, useValue: () => audio },
      { provide: MUSIC_CONTEXT_FACTORY, useValue: () => ctx },
    ],
  });
  const fixture = TestBed.createComponent(QuizPage);
  fixture.componentRef.setInput('weekId', WEEK);
  fixture.componentRef.setInput('activityId', 'jogo');
  await settle(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const byText = (el: HTMLElement, text: string) =>
  Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.includes(text))!;
const muteButton = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-pressed]');
async function click(fixture: ComponentFixture<unknown>, b: HTMLElement) {
  now += 600;
  b.click();
  await settle(fixture);
}
/** Answers every question (first tile, then Seguinte) until the results screen. */
async function finish(fixture: ComponentFixture<unknown>, el: HTMLElement) {
  for (let i = 0; i < 3; i++) {
    await click(fixture, el.querySelector<HTMLElement>('.tile')!);
    await click(fixture, byText(el, 'Seguinte'));
  }
}
function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('Quiz music', () => {
  beforeEach(() => {
    now = 1000;
    audio = new FakeAudio();
    ctx = new FakeContext();
    utterances = [];
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => (store[k] = v),
    });
    vi.stubGlobal('speechSynthesis', {
      cancel: vi.fn(),
      speak: vi.fn((u: FakeUtterance) => utterances.push(u)),
      getVoices: () => [],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (document as { visibilityState?: unknown }).visibilityState;
  });

  it('configures a loop and does not play or create the context before "Começar"', async () => {
    await render();
    expect(audio.loop).toBe(true);
    expect(ctx!.createGain).not.toHaveBeenCalled();
    expect(QUIZ_MUSIC_URL).toBe('/audio/quiz-music.mp3');
    expect(audio.play).not.toHaveBeenCalled();
  });

  it('starts on "Começar", synchronously inside the click', async () => {
    const { el } = await render();
    now += 600;
    byText(el, 'Começar').click();
    expect(audio.play).toHaveBeenCalledTimes(1);
    // The context is resumed in the same call chain, and routed through a gain of about 0.3.
    expect(ctx!.resume).toHaveBeenCalledTimes(1);
    expect(ctx!.createGain).toHaveBeenCalledTimes(1);
    expect(ctx!.gain.value).toBe(MUSIC_VOLUME);
    expect(ctx!.source.connect).toHaveBeenCalledWith(ctx!.node);
    expect(ctx!.node.connect).toHaveBeenCalledWith(ctx!.destination);
    expect(audio.volume).toBe(1);
  });

  it('creates the context once, and resumes it on later starts and unmutes', async () => {
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    ctx!.state = 'suspended';
    await click(fixture, muteButton(el)!);
    await click(fixture, muteButton(el)!);
    expect(ctx!.createGain).toHaveBeenCalledTimes(1);
    expect(ctx!.resume).toHaveBeenCalledTimes(2);
  });

  it('closes the context on destroy', async () => {
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    fixture.destroy();
    expect(ctx!.close).toHaveBeenCalledTimes(1);
  });

  describe('without Web Audio', () => {
    beforeEach(() => (ctx = null));

    it('pauses the music while speech speaks and resumes afterwards', async () => {
      const { fixture, el } = await render();
      await click(fixture, byText(el, 'Começar'));
      expect(audio.paused).toBe(false);
      await click(fixture, el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!);
      expect(audio.paused).toBe(true);
      utterances[0].onend!();
      await settle(fixture);
      expect(audio.paused).toBe(false);
    });

    it('does not resume after speech when muted meanwhile', async () => {
      const { fixture, el } = await render();
      await click(fixture, byText(el, 'Começar'));
      await click(fixture, el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!);
      await click(fixture, muteButton(el)!);
      utterances[0].onend!();
      await settle(fixture);
      expect(audio.paused).toBe(true);
    });

    it('does not resume after speech once the game has ended', async () => {
      const { fixture, el } = await render();
      await click(fixture, byText(el, 'Começar'));
      await click(fixture, el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!);
      await finish(fixture, el);
      expect(audio.paused).toBe(true);
    });

    it('does not start while speaking when unmuted mid-speech', async () => {
      store[MUSIC_MUTED_KEY] = '1';
      const { fixture, el } = await render();
      await click(fixture, byText(el, 'Começar'));
      await click(fixture, el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!);
      await click(fixture, muteButton(el)!);
      expect(audio.paused).toBe(true);
    });
  });

  it('falls back to pausing when the context throws', async () => {
    ctx!.createGain.mockImplementation(() => {
      throw new Error('boom');
    });
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    expect(audio.paused).toBe(false);
    expect(ctx!.close).toHaveBeenCalled();
    await click(fixture, el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!);
    expect(audio.paused).toBe(true);
  });

  it('does not start when muted, and respects the stored choice', async () => {
    store[MUSIC_MUTED_KEY] = '1';
    const { fixture, el } = await render();
    expect(muteButton(el)!.getAttribute('aria-pressed')).toBe('true');
    expect(muteButton(el)!.getAttribute('aria-label')).toBe('Ligar a música');
    await click(fixture, byText(el, 'Começar'));
    expect(audio.play).not.toHaveBeenCalled();
  });

  it('toggling mute pauses and resumes the music and is saved', async () => {
    const { fixture, el } = await render();
    expect(muteButton(el)!.getAttribute('aria-pressed')).toBe('false');
    expect(muteButton(el)!.getAttribute('aria-label')).toBe('Desligar a música');
    expect(muteButton(el)!.textContent).toContain('🎵');
    await click(fixture, byText(el, 'Começar'));

    await click(fixture, muteButton(el)!);
    expect(audio.paused).toBe(true);
    expect(store[MUSIC_MUTED_KEY]).toBe('1');
    expect(muteButton(el)!.textContent).toContain('🔇');

    await click(fixture, muteButton(el)!);
    expect(audio.paused).toBe(false);
    expect(store[MUSIC_MUTED_KEY]).toBe('0');
  });

  it('mute button works at once, inside the tap guard window, and shows on every screen', async () => {
    const { fixture, el } = await render();
    expect(muteButton(el)).not.toBeNull();
    await click(fixture, byText(el, 'Começar'));
    expect(muteButton(el)).not.toBeNull();
    now += 10; // right after a screen change
    muteButton(el)!.click();
    expect(store[MUSIC_MUTED_KEY]).toBe('1');
    await finish(fixture, el);
    expect(muteButton(el)).not.toBeNull();
  });

  it('ducks under speech and restores afterwards, also on error and cancel', async () => {
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    const speak = () => click(fixture, el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!);

    await speak();
    expect(ctx!.level).toBe(MUSIC_DUCKED_VOLUME);
    utterances[0].onend!();
    await settle(fixture);
    expect(ctx!.level).toBe(MUSIC_VOLUME);

    await speak();
    expect(ctx!.level).toBe(MUSIC_DUCKED_VOLUME);
    utterances[1].onerror!();
    await settle(fixture);
    expect(ctx!.level).toBe(MUSIC_VOLUME);

    await speak();
    expect(ctx!.level).toBe(MUSIC_DUCKED_VOLUME);
    await click(fixture, el.querySelector<HTMLElement>('.tile')!); // answering cancels the speech
    expect(ctx!.level).toBe(MUSIC_VOLUME);
  });

  it('a stale end event from a cancelled utterance does not restore the volume', async () => {
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    const speak = () => click(fixture, el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!);
    await speak();
    await speak();
    utterances[0].onend!();
    await settle(fixture);
    expect(ctx!.level).toBe(MUSIC_DUCKED_VOLUME);
  });

  it('stops on the results and restarts on "Jogar outra vez"', async () => {
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    await finish(fixture, el);
    expect(audio.paused).toBe(true);
    audio.play.mockClear();
    await click(fixture, byText(el, 'Jogar outra vez'));
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.paused).toBe(false);
  });

  it('"Jogar outra vez" stays silent when muted', async () => {
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    await finish(fixture, el);
    await click(fixture, muteButton(el)!);
    await click(fixture, byText(el, 'Jogar outra vez'));
    expect(audio.paused).toBe(true);
  });

  it('pauses when the tab is hidden and resumes when visible, unless muted or finished', async () => {
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    setVisibility('hidden');
    expect(audio.paused).toBe(true);
    setVisibility('visible');
    expect(audio.paused).toBe(false);

    await click(fixture, muteButton(el)!);
    setVisibility('hidden');
    setVisibility('visible');
    expect(audio.paused).toBe(true);

    await click(fixture, muteButton(el)!);
    await finish(fixture, el);
    setVisibility('hidden');
    setVisibility('visible');
    expect(audio.paused).toBe(true);
  });

  it('pauses and releases the track on destroy', async () => {
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    fixture.destroy();
    expect(audio.paused).toBe(true);
    expect(audio.load).toHaveBeenCalled();
    audio.play.mockClear();
    setVisibility('hidden');
    setVisibility('visible');
    expect(audio.play).not.toHaveBeenCalled();
  });

  it('a missing track hides the mute button and the game still works', async () => {
    const { fixture, el } = await render();
    audio.fail();
    await settle(fixture);
    expect(muteButton(el)).toBeNull();
    await click(fixture, byText(el, 'Começar'));
    await finish(fixture, el);
    expect(el.textContent).toContain('Jogar outra vez');
  });

  it('a rejected play() (autoplay policy) is harmless', async () => {
    audio.rejectPlay = true;
    const { fixture, el } = await render();
    await click(fixture, byText(el, 'Começar'));
    expect(el.textContent).toContain('Pergunta 1 de 3');
    expect(muteButton(el)).not.toBeNull();
  });

  it('works without any audio (server) and with storage that throws', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([contentInterceptor()])),
        { provide: QUIZ_RANDOM, useValue: () => 0 },
        { provide: QUIZ_NOW, useValue: () => now },
        { provide: MUSIC_AUDIO_FACTORY, useValue: () => null },
        { provide: MUSIC_CONTEXT_FACTORY, useValue: () => null },
      ],
    });
    const fixture = TestBed.createComponent(QuizPage);
    fixture.componentRef.setInput('weekId', WEEK);
    fixture.componentRef.setInput('activityId', 'jogo');
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(muteButton(el)).toBeNull();
    await click(fixture, byText(el, 'Começar'));
    expect(el.textContent).toContain('Pergunta 1 de 3');

    // With audio but throwing storage, toggling still works for the visit.
    TestBed.resetTestingModule();
    audio = new FakeAudio();
    ctx = new FakeContext();
    const r = await render();
    await click(r.fixture, muteButton(r.el)!);
    expect(muteButton(r.el)!.getAttribute('aria-pressed')).toBe('true');
  });
});
