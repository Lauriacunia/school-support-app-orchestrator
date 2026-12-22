import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { MUSIC_AUDIO_FACTORY } from './quiz/music';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { contentInterceptor } from '../testing/content-fixtures';
import { routes } from './app.routes';
import { Home } from './home/home';
import { QuizPage } from './quiz/quiz-page';

describe('routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([contentInterceptor()])),
        { provide: MUSIC_AUDIO_FACTORY, useValue: () => null },
      ],
    });
  });

  it('redirects unknown URLs to the home page', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/nao-existe/de-todo');
    expect(TestBed.inject(Router).url).toBe('/');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(Home);
  });

  it('shows the quiz for the quiz route', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/semanas/2026-09-21-portugues/brincar/jogo');
    expect(harness.routeDebugElement?.componentInstance).toBeInstanceOf(QuizPage);
    const el = harness.routeNativeElement as HTMLElement;
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(el.querySelector('h1')?.textContent).toContain('Jogo de teste');
  });
});
