import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { throwError } from 'rxjs';
import { contentInterceptor, testQuiz } from '../../testing/content-fixtures';
import { MUSIC_AUDIO_FACTORY } from './music';
import { QUIZ_NOW, QUIZ_RANDOM } from './quiz-game';
import { QuizPage } from './quiz-page';

const WEEK = '2026-09-21-portugues';

/** Controllable clock for the double-tap guard. */
let now = 1000;

async function render(weekId: string, activityId: string, interceptor = contentInterceptor()) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([interceptor])),
      { provide: QUIZ_RANDOM, useValue: () => 0 },
      { provide: QUIZ_NOW, useValue: () => now },
      { provide: MUSIC_AUDIO_FACTORY, useValue: () => null },
    ],
  });
  const fixture = TestBed.createComponent(QuizPage);
  fixture.componentRef.setInput('weekId', weekId);
  fixture.componentRef.setInput('activityId', activityId);
  await settle(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

const q = (el: HTMLElement, sel: string) => el.querySelector<HTMLElement>(sel);
const hrefs = (el: HTMLElement) => Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'));

describe('QuizPage', () => {
  beforeEach(() => (now = 1000));
  afterEach(() => vi.unstubAllGlobals());

  it('shows the start screen with title, question count and the time toggle off', async () => {
    const { el } = await render(WEEK, 'jogo');
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(q(el, 'h1')!.textContent).toContain('Jogo de teste');
    expect(el.textContent).toContain('3 perguntas');
    expect(q(el, 'input[type=checkbox]')!.hasAttribute('checked') || (q(el, 'input[type=checkbox]') as HTMLInputElement).checked).toBe(false);
    expect(el.textContent).toContain('Jogar com tempo');
    expect(Array.from(el.querySelectorAll('button')).map((b) => b.textContent!.trim())).toContain('Começar');
  });

  it('sets the page title to activity and subject', async () => {
    await render(WEEK, 'jogo');
    expect(TestBed.inject(Title).getTitle()).toBe('Jogo de teste · Português');
  });

  it('shows a friendly message for an unknown week', async () => {
    const { el } = await render('2030-01-01-nada', 'jogo');
    expect(q(el, 'h1')!.textContent).toContain('Não encontrámos esta semana');
    expect(hrefs(el)).toContain('/');
    expect(TestBed.inject(Title).getTitle()).toBe('Semana não encontrada');
  });

  it('shows a friendly message for an unknown activity, linking back to the week', async () => {
    const { el } = await render(WEEK, 'nao-existe');
    expect(q(el, 'h1')!.textContent).toContain('Não encontrámos este jogo');
    expect(hrefs(el)).toContain(`/semanas/${WEEK}`);
    expect(TestBed.inject(Title).getTitle()).toBe('Jogo não encontrado');
  });

  it('shows a friendly message when the quiz file fails to load', async () => {
    const base = contentInterceptor();
    const broken: typeof base = (req, next) =>
      req.url.endsWith('/quiz-jogo.json')
        ? throwError(() => new HttpErrorResponse({ status: 404, url: req.url }))
        : base(req, next);
    const { el } = await render(WEEK, 'jogo', broken);
    expect(q(el, 'h1')!.textContent).toContain('Não conseguimos abrir este jogo');
    expect(hrefs(el)).toContain(`/semanas/${WEEK}`);
    expect(el.querySelector('app-quiz-game')).toBeNull();
  });

  it('treats a quiz without questions as broken', async () => {
    const base = contentInterceptor();
    const empty: typeof base = (req, next) =>
      req.url.endsWith('/quiz-jogo.json')
        ? base({ ...req, url: '/content/index.json' } as typeof req, next)
        : base(req, next);
    const { el } = await render(WEEK, 'jogo', empty);
    expect(q(el, 'h1')!.textContent).toContain('Não conseguimos abrir este jogo');
  });

  describe('playing', () => {
    function stubSpeech() {
      const synth = {
        cancel: vi.fn(),
        speak: vi.fn(),
        getVoices: () => [],
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      vi.stubGlobal('speechSynthesis', synth);
      vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
      return synth;
    }
    const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button'));
    const byText = (el: HTMLElement, text: string) => buttons(el).find((b) => b.textContent!.includes(text))!;
    /** A deliberate tap: waits past the double-tap guard first. */
    async function click(fixture: ComponentFixture<unknown>, b: HTMLElement) {
      now += 600;
      b.click();
      await settle(fixture);
    }
    /** Clicks the tile with the given label. */
    const tile = (el: HTMLElement, label: string) =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('.tile')).find((b) => b.textContent!.includes(label))!;

    it('plays from start to the results (random = 0 keeps the order stable)', async () => {
      const { fixture, el } = await render(WEEK, 'jogo');
      await click(fixture, byText(el, 'Começar'));

      // Three questions, shuffled by the injected source; read each prompt and answer correctly.
      const prompts = testQuiz.questions.map((x) => x.prompt);
      const seen: string[] = [];
      for (let i = 0; i < 3; i++) {
        expect(el.querySelectorAll('h1')).toHaveLength(1);
        expect(el.textContent).toContain(`Pergunta ${i + 1} de 3`);
        const prompt = q(el, 'h1')!.textContent!.trim();
        seen.push(prompt);
        const source = testQuiz.questions.find((x) => x.prompt === prompt)!;
        const right = source.type === 'true-false' ? 'Verdadeiro' : source.options[source.answer];
        const tiles = el.querySelectorAll('.tile');
        expect(tiles).toHaveLength(source.type === 'true-false' ? 2 : source.options.length);

        await click(fixture, tile(el, right));
        expect(el.textContent).toContain('Certo!');
        expect(el.querySelector('[role=status]')!.textContent).toContain('Certo!');
        expect(el.querySelectorAll<HTMLButtonElement>('.tile:disabled')).toHaveLength(tiles.length);
        expect(document.activeElement).toBe(byText(el, 'Seguinte'));
        await click(fixture, byText(el, 'Seguinte'));
      }
      expect([...seen].sort()).toEqual([...prompts].sort());

      // Results: 3 of 3, 100 + 120 + 140 points, best streak 3.
      expect(q(el, 'h1')!.textContent).toContain('Perfeito!');
      expect(el.textContent).toContain('Acertaste em 3 de 3 perguntas');
      expect(el.textContent).toContain('360');
      expect(el.textContent).toContain('Voltar à semana');
      expect(hrefs(el)).toContain(`/semanas/${WEEK}`);
      expect(document.activeElement).toBe(q(el, 'h1'));

      await click(fixture, byText(el, 'Jogar outra vez'));
      expect(el.textContent).toContain('Pergunta 1 de 3');
      expect(el.textContent).toContain('Pontos: 0');
    });

    it('is kind on mistakes: shows the right answer and the explanation, 0 points', async () => {
      const { fixture, el } = await render(WEEK, 'jogo');
      await click(fixture, byText(el, 'Começar'));
      // Find the arithmetic question, answering wrongly.
      for (let i = 0; i < 3 && !q(el, 'h1')!.textContent!.includes('2 + 2'); i++) {
        await click(fixture, el.querySelector<HTMLElement>('.tile')!);
        await click(fixture, byText(el, 'Seguinte'));
      }
      expect(q(el, 'h1')!.textContent).toContain('2 + 2');
      await click(fixture, tile(el, '3'));
      const result = q(el, '[aria-label=Resultado]')!;
      expect(result.textContent).toContain('Quase!');
      expect(result.textContent).toContain('A resposta certa é: 4');
      expect(result.textContent).toContain('Dois mais dois são quatro.');
      expect(result.textContent).toContain('0 pontos');
      expect(el.querySelector('.tile.is-correct')!.textContent).toContain('4');
      expect(el.querySelector('.tile.is-wrong')!.textContent).toContain('(a tua resposta)');
    });

    it('shows the read-aloud button only when speech is available', async () => {
      const { fixture, el } = await render(WEEK, 'jogo');
      await click(fixture, byText(el, 'Começar'));
      expect(el.querySelector('[aria-label="Ouvir a pergunta"]')).toBeNull();
    });

    it('reads aloud and cancels the speech on answer and when leaving', async () => {
      const synth = {
        cancel: vi.fn(),
        speak: vi.fn(),
        getVoices: () => [],
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      vi.stubGlobal('speechSynthesis', synth);
      vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
      const { fixture, el } = await render(WEEK, 'jogo');
      await click(fixture, byText(el, 'Começar'));
      await click(fixture, el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!);
      expect(synth.speak).toHaveBeenCalledTimes(1);
      const text = (synth.speak.mock.calls[0][0] as { text: string }).text;
      expect(text).toContain(q(el, 'h1')!.textContent!.trim());

      synth.cancel.mockClear();
      await click(fixture, el.querySelector<HTMLElement>('.tile')!);
      expect(synth.cancel).toHaveBeenCalled();

      synth.cancel.mockClear();
      fixture.destroy();
      expect(synth.cancel).toHaveBeenCalled();
    });

    describe('double-tap guard', () => {
      /** A tap shortly after the previous one, as in a double tap. */
      async function quick(fixture: ComponentFixture<unknown>, b: HTMLElement) {
        now += 100;
        b.click();
        await settle(fixture);
      }

      it('ignores a second tap on Seguinte and a second tap on a tile, but not a later one', async () => {
        const { fixture, el } = await render(WEEK, 'jogo');
        await click(fixture, byText(el, 'Começar'));
        await quick(fixture, el.querySelector<HTMLElement>('.tile')!); // right after "Começar"
        expect(el.querySelector('[aria-label=Resultado]')).toBeNull();

        await click(fixture, el.querySelector<HTMLElement>('.tile')!);
        expect(el.querySelector('[aria-label=Resultado]')).not.toBeNull();
        await quick(fixture, byText(el, 'Seguinte')); // double tap on the tile lands on Seguinte
        expect(el.textContent).toContain('Pergunta 1 de 3');
        expect(el.querySelector('[aria-label=Resultado]')).not.toBeNull();

        await click(fixture, byText(el, 'Seguinte'));
        expect(el.textContent).toContain('Pergunta 2 de 3');
        await quick(fixture, el.querySelector<HTMLElement>('.tile')!); // double tap on Seguinte lands on a tile
        expect(el.querySelector('[aria-label=Resultado]')).toBeNull();
        expect(el.querySelectorAll('.tile:disabled')).toHaveLength(0);

        await click(fixture, el.querySelector<HTMLElement>('.tile')!); // a normal tap still works
        expect(el.querySelector('[aria-label=Resultado]')).not.toBeNull();
      });

      it('shows the results after the last Seguinte and ignores quick taps there', async () => {
        const { fixture, el } = await render(WEEK, 'jogo');
        await click(fixture, byText(el, 'Começar'));
        for (let i = 0; i < 3; i++) {
          await click(fixture, el.querySelector<HTMLElement>('.tile')!);
          await click(fixture, byText(el, 'Seguinte'));
        }
        expect(q(el, 'h1')!.textContent).toBeTruthy();
        // The results link (not the top back link, which is never guarded).
        const link = el.querySelector<HTMLAnchorElement>('a[data-tap-guard]')!;
        const quickLink = new MouseEvent('click', { bubbles: true, cancelable: true });
        now += 100;
        link.dispatchEvent(quickLink);
        expect(quickLink.defaultPrevented).toBe(true);
        await quick(fixture, byText(el, 'Jogar outra vez'));
        expect(el.textContent).toContain('Acertaste em');
        await click(fixture, byText(el, 'Jogar outra vez'));
        expect(el.textContent).toContain('Pergunta 1 de 3');
      });

      it('never guards the top back link or the read-aloud button right after a screen change', async () => {
        const synth = stubSpeech();
        const { fixture, el } = await render(WEEK, 'jogo');
        TestBed.inject(Router).resetConfig([{ path: '**', children: [] }]); // let the back link navigate
        await click(fixture, byText(el, 'Começar'));
        // A click that is stopped by the guard never reaches the document in the bubbling phase.
        const reached: Element[] = [];
        const onClick = (e: Event) => reached.push(e.target as Element);
        document.addEventListener('click', onClick);
        try {
          const back = el.querySelector<HTMLAnchorElement>('a.back-link')!;
          const speak = el.querySelector<HTMLElement>('[aria-label="Ouvir a pergunta"]')!;
          now += 100; // still inside the guard window
          speak.click();
          expect(synth.speak).toHaveBeenCalledTimes(1);
          const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
          back.dispatchEvent(ev);
          expect(reached).toContain(speak);
          expect(reached).toContain(back);
          // ...while a tile in the same window is still ignored.
          const tileEl = el.querySelector<HTMLElement>('.tile')!;
          tileEl.click();
          expect(reached).not.toContain(tileEl);

          await click(fixture, tileEl);
          now += 100;
          speak.click();
          expect(synth.speak).toHaveBeenCalledTimes(2);
        } finally {
          document.removeEventListener('click', onClick);
        }
      });

      it('does not guard the back link on the question screen by key repeat either', async () => {
        const { fixture, el } = await render(WEEK, 'jogo');
        await click(fixture, byText(el, 'Começar'));
        const back = el.querySelector<HTMLAnchorElement>('a.back-link')!;
        const repeat = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true });
        back.dispatchEvent(repeat);
        expect(repeat.defaultPrevented).toBe(false);
      });

      it('ignores key-repeat activations but not a normal key press', async () => {
        const { fixture, el } = await render(WEEK, 'jogo');
        await click(fixture, byText(el, 'Começar'));
        await click(fixture, el.querySelector<HTMLElement>('.tile')!);
        const next = byText(el, 'Seguinte');
        const repeat = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true });
        next.dispatchEvent(repeat);
        expect(repeat.defaultPrevented).toBe(true);
        const first = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        next.dispatchEvent(first);
        expect(first.defaultPrevented).toBe(false);
        const other = new KeyboardEvent('keydown', { key: 'Tab', repeat: true, bubbles: true, cancelable: true });
        next.dispatchEvent(other);
        expect(other.defaultPrevented).toBe(false);
      });
    });

    it('cancels the speech when moving on with Seguinte', async () => {
      const synth = stubSpeech();
      const { fixture, el } = await render(WEEK, 'jogo');
      await click(fixture, byText(el, 'Começar'));
      await click(fixture, el.querySelector<HTMLElement>('.tile')!);
      synth.cancel.mockClear();
      await click(fixture, byText(el, 'Seguinte'));
      expect(synth.cancel).toHaveBeenCalled();
    });

    describe('with the countdown', () => {
      // Fake timers only after the page has loaded: whenStable() needs real timers.
      afterEach(() => vi.useRealTimers());

      it('stops the timer when leaving the page', async () => {
        const { fixture } = await startTimed();
        const clear = vi.spyOn(globalThis, 'clearInterval');
        fixture.destroy();
        expect(clear).toHaveBeenCalled();
        expect(() => vi.advanceTimersByTime(31_000)).not.toThrow();
      });

      it('cancels the speech when the time runs out', async () => {
        const synth = stubSpeech();
        await startTimed();
        synth.cancel.mockClear();
        vi.advanceTimersByTime(31_000);
        expect(synth.cancel).toHaveBeenCalled();
      });

      async function startTimed() {
        const { fixture, el } = await render(WEEK, 'jogo');
        const toggle = q(el, 'input[type=checkbox]') as HTMLInputElement;
        toggle.click();
        vi.useFakeTimers();
        byText(el, 'Começar').click();
        fixture.detectChanges();
        return { fixture, el };
      }

      it('shows the timer only when the toggle is on', async () => {
        const { el } = await startTimed();
        expect(el.querySelector('[role=timer]')).not.toBeNull();
        expect(el.textContent).toContain('30 s');
      });

      it('runs out of time: counts as wrong and shows the feedback', async () => {
        const { fixture, el } = await startTimed();
        vi.advanceTimersByTime(31_000);
        fixture.detectChanges();
        const result = q(el, '[aria-label=Resultado]')!;
        expect(result.textContent).toContain('O tempo acabou!');
        expect(result.textContent).toContain('A resposta certa é');
        expect(result.textContent).toContain('0 pontos');
        expect(el.querySelector('[role=timer]')).toBeNull();
      });

      it('adds a speed bonus for a quick correct answer', async () => {
        const { fixture, el } = await startTimed();
        const prompt = q(el, 'h1')!.textContent!.trim();
        const source = testQuiz.questions.find((x) => x.prompt === prompt)!;
        const right = source.type === 'true-false' ? 'Verdadeiro' : source.options[source.answer];
        vi.advanceTimersByTime(3_000);
        now += 600;
        tile(el, right).click();
        fixture.detectChanges();
        expect(q(el, '[aria-label=Resultado]')!.textContent).toMatch(/rapidez \+4\d/);
      });
    });
  });
});
