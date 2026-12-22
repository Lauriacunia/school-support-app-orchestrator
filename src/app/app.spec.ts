import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('renders the header title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('header a')?.textContent).toContain('Os Meus Trabalhos de Casa');
    expect(el.querySelector('main')).toBeTruthy();
  });

  it('renders the disclaimer and the credit links in the footer', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const footer = el.querySelector('footer');
    expect(footer).toBeTruthy();
    expect(
      el.querySelector('main')!.compareDocumentPosition(footer!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(footer?.querySelector('h2')?.textContent?.trim()).toBe('Aviso');
    const paragraphs = Array.from(footer?.querySelectorAll('section p') ?? []).map((p) =>
      p.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(paragraphs).toEqual([
      'Este site foi criado sem fins lucrativos, com o único objetivo de ajudar as famílias portuguesas a acompanhar o processo de aprendizagem das suas crianças.',
      'Os conteúdos são gerados com inteligência artificial (IA) a partir do material educativo e podem conter erros. Em caso de dúvida, consulte a bibliografia oficial.',
    ]);
    expect(footer?.textContent?.replace(/\s+/g, ' ')).toContain('Desenvolvido por Laura Acuña');
    expect(footer?.className).not.toContain('text-center');
    expect(footer?.querySelector('.text-center')).toBeNull();
    const links = Array.from(footer?.querySelectorAll('a') ?? []);
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://www.linkedin.com/in/lauriacunia',
      'https://github.com/Lauriacunia',
    ]);
    for (const a of links) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
      expect(a.textContent).toContain('(abre num novo separador)');
      expect(a.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    }
  });
});
