import { TestBed } from '@angular/core/testing';
import { Home } from './home';

describe('Home', () => {
  it('renders the sample subject pill, date range and primary button', async () => {
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.pill-tag')?.textContent).toContain('Português');
    expect(el.textContent).toContain('18 dez – 4 jan');
    expect(el.querySelector('button.btn-primary')?.textContent).toContain('Ver semana');
  });
});
