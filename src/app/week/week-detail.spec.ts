import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { contentInterceptor, NO_HOMEWORK_WEEK, testIndex } from '../../testing/content-fixtures';
import { WeekDetail } from './week-detail';

async function render(weekId: string, interceptor = contentInterceptor()) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(withInterceptors([interceptor]))],
  });
  const fixture = TestBed.createComponent(WeekDetail);
  fixture.componentRef.setInput('weekId', weekId);
  await fixture.whenStable();
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('WeekDetail', () => {
  it('renders header, back link and the four numbered sections', async () => {
    const { el } = await render('2026-09-21-portugues');
    expect(el.querySelector('h1')?.textContent).toContain('21 – 25 set');
    expect(el.querySelector('.pill-tag')?.textContent).toContain('Português');
    const back = el.querySelector('a');
    expect(back?.textContent).toContain('Todas as semanas');
    expect(back?.getAttribute('href')).toBe('/');

    const headings = Array.from(el.querySelectorAll('h2')).map((h) => h.textContent?.replace(/\s+/g, ' ').trim());
    expect(headings).toEqual([
      '01 Resumo dos Conteúdos',
      '02 Soluções dos Trabalhos de Casa',
      '03 Exercícios Complementares',
      '04 Vamos Brincar!',
    ]);
    const bullets = Array.from(el.querySelectorAll('#sec-summary + ul li')).map((li) => li.textContent);
    expect(bullets).toEqual(['Primeiro ponto de 2026-09-21-portugues.', 'Segundo ponto.']);
  });

  it('shows the study cards button when the week has study cards', async () => {
    const { el } = await render('2026-09-21-portugues');
    const link = el.querySelector<HTMLAnchorElement>('#sec-summary ~ a');
    expect(link?.textContent?.replace(/\s+/g, ' ').trim()).toBe('🃏 Cartões de estudo');
    expect(link?.getAttribute('href')).toBe('/semanas/2026-09-21-portugues/estudar');
    expect(link?.querySelector('[aria-hidden=true]')?.textContent).toBe('🃏');
  });

  it('hides the study cards button when the week has none', async () => {
    const { el } = await render('2026-12-18-portugues');
    expect(el.textContent).not.toContain('Cartões de estudo');
  });

  it('links to the activities', async () => {
    const { el } = await render('2026-09-21-portugues');
    const link = el.querySelector<HTMLAnchorElement>('#sec-play ~ ul a');
    expect(link?.textContent).toContain('Jogo de teste');
    expect(link?.getAttribute('href')).toBe('/semanas/2026-09-21-portugues/brincar/jogo');
  });

  it('enables download and print when the PDF is available', async () => {
    const { el } = await render('2026-12-18-portugues');
    const download = el.querySelector<HTMLAnchorElement>('a[download]');
    expect(download?.getAttribute('download')).toBe('Soluções.pdf');
    expect(download?.getAttribute('href')).toBe('/content/weeks/2026-12-18-portugues/homework-solutions.pdf');
    expect(el.querySelectorAll('button:disabled')).toHaveLength(0);
    expect(el.textContent).not.toContain('Em preparação');
  });

  it('disables the buttons and says "Em preparação" when the PDF is missing', async () => {
    const { el } = await render('2026-09-28-matematica');
    expect(el.querySelectorAll('button:disabled')).toHaveLength(4);
    expect(el.querySelectorAll('a[download]')).toHaveLength(0);
    expect(el.textContent?.match(/Em preparação/g)).toHaveLength(2);
  });

  it('shows a neutral message instead of the buttons when the week has no homework solutions', async () => {
    const index = {
      ...testIndex,
      weeks: [
        {
          id: NO_HOMEWORK_WEEK,
          subject: 'matematica',
          startDate: '2026-10-05',
          endDate: '2026-10-09',
          available: { homeworkSolutions: false, extraExercises: true, studyCards: false },
        },
      ],
    };
    const { el } = await render(NO_HOMEWORK_WEEK, contentInterceptor(index));
    const block = el.querySelector('#sec-homework')?.parentElement;
    expect(block?.textContent).toContain('Sem soluções de TPC nesta semana.');
    expect(block?.textContent).not.toContain('Em preparação');
    expect(block?.querySelector('app-file-actions')).toBeNull();
    expect(el.querySelectorAll('a[download]')).toHaveLength(1);
  });

  it('handles one available and one missing PDF independently', async () => {
    const { el } = await render('2026-09-21-portugues');
    expect(el.querySelectorAll('a[download]')).toHaveLength(1);
    expect(el.querySelectorAll('button:disabled')).toHaveLength(2);
  });

  it('sets the page title to subject and date range', async () => {
    await render('2026-09-21-portugues');
    expect(TestBed.inject(Title).getTitle()).toBe('Português · 21 – 25 set');
  });

  it('shows a friendly message and a link home for an unknown week', async () => {
    const { el } = await render('2030-01-01-nada');
    expect(el.querySelector('h1')?.textContent).toContain('Não encontrámos esta semana');
    expect(el.querySelector('h2')).toBeNull();
    const links = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(links).toContain('/');
    expect(TestBed.inject(Title).getTitle()).toBe('Semana não encontrada');
  });

  it('shows the not-found message when the week is indexed but its week.json fails to load', async () => {
    const base = contentInterceptor();
    const broken: typeof base = (req, next) =>
      req.url.endsWith('/week.json')
        ? throwError(() => new HttpErrorResponse({ status: 500, url: req.url }))
        : base(req, next);
    const { el } = await render('2026-09-21-portugues', broken);
    expect(el.querySelector('h1')?.textContent).toContain('Não encontrámos esta semana');
    expect(el.querySelector('h2')).toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('Semana não encontrada');
  });
});
