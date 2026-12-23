import { HttpErrorResponse, HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { contentInterceptor } from '../../testing/content-fixtures';
import { StudyCardsPage } from './study-cards-page';

const WEEK = '2026-09-21-portugues';

async function render(weekId: string, interceptor = contentInterceptor()) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(withInterceptors([interceptor]))],
  });
  const fixture = TestBed.createComponent(StudyCardsPage);
  fixture.componentRef.setInput('weekId', weekId);
  await fixture.whenStable();
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const hrefs = (el: HTMLElement) => Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'));

describe('StudyCardsPage', () => {
  it('renders the header with back link, title, date range and subject', async () => {
    const { el } = await render(WEEK);
    expect(el.querySelector('a')?.textContent).toContain('Voltar à semana');
    expect(el.querySelector('a')?.getAttribute('href')).toBe(`/semanas/${WEEK}`);
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')?.textContent).toContain('Cartões de estudo');
    expect(el.querySelector('.pill-tag')?.textContent).toContain('Português');
    expect(el.textContent).toContain('21 – 25 set');
  });

  it('renders one article per card with heading, explanation and examples', async () => {
    const { el } = await render(WEEK);
    const articles = el.querySelectorAll('article');
    expect(articles).toHaveLength(2);
    const first = articles[0];
    expect(first.querySelector('h2')?.textContent).toContain('Acentos gráficos');
    expect(first.getAttribute('aria-labelledby')).toBe(first.querySelector('h2')?.id);
    expect(first.querySelector('h2 [aria-hidden=true]')?.textContent).toBe('✏️');
    expect(Array.from(first.querySelectorAll('.text-xl p')).map((p) => p.textContent)).toEqual([
      'O acento mostra a sílaba mais forte.',
      'Agudo abre o som.',
    ]);
    expect(Array.from(first.querySelectorAll('[aria-label=Exemplos] li')).map((li) => li.textContent)).toEqual([
      'café',
      'avô',
      'árvore',
    ]);
    expect(articles[1].querySelector('h2 [aria-hidden=true]')).toBeNull();
  });

  it('shows "Para os pais" collapsed, with its three parts', async () => {
    const { el } = await render(WEEK);
    const details = el.querySelectorAll('details');
    expect(details).toHaveLength(1);
    expect(details[0].open).toBe(false);
    expect(details[0].querySelector('summary')?.textContent).toContain('Para os pais');
    expect(Array.from(details[0].querySelectorAll('h3')).map((h) => h.textContent)).toEqual([
      'Erros comuns',
      'Como verificar',
      'Pergunta para fazer',
    ]);
    expect(details[0].querySelectorAll('li')).toHaveLength(2);
    expect(details[0].textContent).toContain('Peça para dizer a palavra em voz alta.');
    expect(details[0].textContent).toContain('Qual é a diferença entre «avó» e «avô»?');
  });

  it('hides the parents block when a card has none', async () => {
    const { el } = await render(WEEK);
    expect(el.querySelectorAll('article')[1].querySelector('details')).toBeNull();
  });

  it('hides absent parts of the parents block', async () => {
    const base = contentInterceptor();
    const body = {
      cards: [{ topic: 'T', explanation: ['E.'], examples: ['a', 'b'], parents: { askTheChild: 'Porquê?' } }],
    };
    const partial: typeof base = (req, next) =>
      req.url.endsWith('/study-cards.json') ? of(new HttpResponse({ status: 200, body })) : base(req, next);
    const { el } = await render(WEEK, partial);
    expect(Array.from(el.querySelectorAll('details h3')).map((h) => h.textContent)).toEqual(['Pergunta para fazer']);
  });

  it('sets the page title', async () => {
    await render(WEEK);
    expect(TestBed.inject(Title).getTitle()).toBe('Cartões de estudo · Português · 21 – 25 set');
  });

  it('shows the not-found message for an unknown week', async () => {
    const { el } = await render('2030-01-01-nada');
    expect(el.querySelector('h1')?.textContent).toContain('Não encontrámos esta semana');
    expect(el.querySelector('article')).toBeNull();
    expect(hrefs(el)).toContain('/');
    expect(TestBed.inject(Title).getTitle()).toBe('Semana não encontrada');
  });

  it('shows a friendly message for a week without study cards, linking back', async () => {
    const { el } = await render('2026-12-18-portugues');
    expect(el.querySelector('h1')?.textContent).toContain('Ainda não há cartões de estudo');
    expect(el.querySelector('article')).toBeNull();
    expect(hrefs(el)).toContain('/semanas/2026-12-18-portugues');
    expect(TestBed.inject(Title).getTitle()).toBe('Sem cartões de estudo');
  });

  it('shows the same message when the file fails to load', async () => {
    const base = contentInterceptor();
    const broken: typeof base = (req, next) =>
      req.url.endsWith('/study-cards.json')
        ? throwError(() => new HttpErrorResponse({ status: 404, url: req.url }))
        : base(req, next);
    const { el } = await render(WEEK, broken);
    expect(el.querySelector('h1')?.textContent).toContain('Ainda não há cartões de estudo');
  });
});
