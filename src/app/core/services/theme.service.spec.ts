import { ApplicationRef, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

/**
 * Il tema stagionale. La scelta iniziale la fa lo script di `index.html`
 * (provato da `scripts/lib/natale.test.mjs`): qui c'è ciò che succede dopo.
 */
describe('ThemeService — tema Natale', () => {
  const html = document.documentElement;
  let temaPrima: string | undefined;

  beforeEach(() => {
    temaPrima = html.dataset['theme'];
    localStorage.removeItem('bff-theme');
    localStorage.removeItem('bff-natale');
    jasmine.clock().install();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    localStorage.removeItem('bff-theme');
    localStorage.removeItem('bff-natale');
    if (temaPrima === undefined) delete html.dataset['theme'];
    else html.dataset['theme'] = temaPrima;
  });

  function crea(adesso: string, tema: string): ThemeService {
    jasmine.clock().mockDate(new Date(adesso));
    html.dataset['theme'] = tema;
    const service = TestBed.inject(ThemeService);
    TestBed.inject(ApplicationRef).tick();
    return service;
  }

  const valori = (s: ThemeService) => s.options().map((o) => o.value);

  it('in stagione la voce c’è e il tema attivo non tocca bff-theme', () => {
    localStorage.setItem('bff-theme', 'tramonto');
    const s = crea('2027-01-10T23:59:00+01:00', 'natale');
    expect(valori(s)).toEqual(['light', 'tramonto', 'dark', 'natale']);
    expect(s.theme()).toBe('natale');
    expect(s.icon()).toBe('snowflake');
    expect(localStorage.getItem('bff-theme')).toBe('tramonto');
  });

  it('scegliere un altro tema spegne Natale, risceglierlo lo riaccende', () => {
    const s = crea('2026-12-26T12:00:00+01:00', 'natale');
    s.set('dark');
    TestBed.inject(ApplicationRef).tick();
    expect(localStorage.getItem('bff-natale')).toBe('off');
    expect(localStorage.getItem('bff-theme')).toBe('dark');

    s.set('natale');
    TestBed.inject(ApplicationRef).tick();
    expect(localStorage.getItem('bff-natale')).toBeNull();
    expect(localStorage.getItem('bff-theme')).toBe('dark');
    expect(html.dataset['theme']).toBe('natale');
  });

  it('a feste finite la voce non c’è e la scelta non scrive la chiave', () => {
    const s = crea('2027-01-11T00:00:00+01:00', 'light');
    expect(valori(s)).toEqual(['light', 'tramonto', 'dark']);
    s.set('dark');
    expect(localStorage.getItem('bff-natale')).toBeNull();
  });
});
