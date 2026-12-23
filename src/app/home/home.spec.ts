import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { contentInterceptor } from '../../testing/content-fixtures';
import type { ContentIndex } from '../content/models';
import { Home } from './home';

async function render(index?: ContentIndex) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(withInterceptors([contentInterceptor(index)]))],
  });
  const fixture = TestBed.createComponent(Home);
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const cardLinks = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLAnchorElement>('ul a'));

describe('Home', () => {
  it('renders one card per week, newest first, as links with subject and date range', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')).toBeTruthy();
    expect(el.querySelector('[data-testid="school-year"]')?.textContent?.trim()).toBe('3.º ano · Ano letivo 2026/2027');
    const cards = cardLinks(el);
    expect(cards.map((a) => a.getAttribute('href'))).toEqual([
      '/semanas/2026-12-18-portugues',
      '/semanas/2026-09-28-matematica',
      '/semanas/2026-09-21-portugues',
    ]);
    expect(cards[0].textContent).toContain('Português');
    expect(cards[0].textContent).toContain('18 dez – 4 jan');
    expect(cards[1].textContent).toContain('28 set – 2 out');
    expect(cards[2].textContent).toContain('21 – 25 set');
  });

  it('shows the subject image with an empty alt, or the emoji when there is none', async () => {
    const { el } = await render();
    const cards = cardLinks(el);
    const img = cards[1].querySelector('img');
    expect(img?.getAttribute('src')).toBe('/content/subjects/matematica.webp');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('width')).toBe('850');
    expect(img?.getAttribute('height')).toBe('210');
    expect(cards[1].textContent).not.toContain('🔢');
    expect(cards[0].querySelector('img')).toBeNull();
    expect(cards[0].textContent).toContain('📖');
  });

  it('offers "Todas" plus one chip per subject that has weeks', async () => {
    const { el } = await render();
    const chips = Array.from(el.querySelectorAll('button')).map((b) => b.textContent?.trim());
    expect(chips).toEqual(['Todas', 'Português', 'Matemática']);
    expect(el.querySelector('button')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('filters the cards by subject and back to all', async () => {
    const { fixture, el } = await render();
    const chip = (label: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === label)!;

    chip('Matemática').click();
    await fixture.whenStable();
    expect(cardLinks(el)).toHaveLength(1);
    expect(chip('Matemática').getAttribute('aria-pressed')).toBe('true');
    expect(chip('Todas').getAttribute('aria-pressed')).toBe('false');

    chip('Português').click();
    await fixture.whenStable();
    expect(cardLinks(el)).toHaveLength(2);

    chip('Todas').click();
    await fixture.whenStable();
    expect(cardLinks(el)).toHaveLength(3);
  });

  it('shows the empty state when there are no weeks', async () => {
    const { el } = await render({ subjects: [], weeks: [] });
    expect(el.textContent).toContain('Ainda não há semanas');
    expect(el.querySelectorAll('button')).toHaveLength(0);
  });

  it('shows an error message when the index fails to load', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([(req) => throwError(() => new HttpErrorResponse({ status: 500, url: req.url }))])),
      ],
    });
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Não foi possível carregar as semanas');
    expect(el.querySelectorAll('ul a')).toHaveLength(0);
    expect(el.querySelectorAll('button')).toHaveLength(0);
  });
});
