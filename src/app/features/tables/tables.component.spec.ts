import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { PreflopService } from '../../core/services/preflop.service';
import { MATRIX_HANDS } from './preflop-display';
import { TablesComponent } from './tables.component';

const HANDS = Object.fromEntries(
  MATRIX_HANDS.map((h) => [h, { freq: { RAI: 1 }, ev: { RAI: 0.5 }, hand_ev: 0.5 }]),
);
const raise = (code: string, betsize: number) => ({
  code,
  betsize,
  type: 'RAISE',
  display: code === 'RAI' ? 'ALLIN' : 'RAISE',
  is_terminal: false,
  total_frequency: 0.5,
});
const nodo = (depth: string, path: string, actions: unknown[]) => ({
  format: 'spin',
  depth_label: depth,
  stacks: `${depth}-${depth}-${depth}`,
  preflop_actions: path,
  depth: Number(depth),
  history: path ? path.split('-') : [],
  active_position: path ? 'SB' : 'BTN',
  pot: 1.5,
  players: [
    { position: 'BTN', stack: Number(depth) },
    { position: 'SB', stack: Number(depth) },
    { position: 'BB', stack: Number(depth) },
  ],
  actions,
  hands: HANDS,
});

/** A 10 bb si apre a 2, a 16 bb a 2.5; a 5 bb c'è solo l'all-in. */
const NODI: Record<string, unknown> = {
  '10|': nodo('10', '', [raise('R2', 2), raise('RAI', 10)]),
  '10|R2': nodo('10', 'R2', [raise('RAI', 10)]),
  '16|': nodo('16', '', [raise('R2.5', 2.5), raise('RAI', 16)]),
  '16|R2.5': nodo('16', 'R2.5', [raise('RAI', 16)]),
  '5|': nodo('5', '', [raise('RAI', 5)]),
};

describe('TablesComponent — la situazione resta cambiando stack', () => {
  let fixture: ComponentFixture<TablesComponent>;
  const el = () => fixture.nativeElement as HTMLElement;

  async function apri(link: Record<string, string>) {
    TestBed.configureTestingModule({
      imports: [TablesComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: PreflopService,
          useValue: {
            getMeta: () => of({ formats: [{ format: 'spin', depths: ['5', '10', '16'] }], depths: [] }),
            getNode: (_f: string, d: string, p: string) =>
              NODI[`${d}|${p}`]
                ? of(NODI[`${d}|${p}`])
                : throwError(() => ({ status: 404 })),
            prefetchChildren: () => undefined,
          },
        },
      ],
    });
    TestBed.inject(AuthService).user.set({
      id: 'u1', email: 'qa@bestfishforever.it', role: 'USER', verified: true,
    });
    fixture = TestBed.createComponent(TablesComponent);
    // il router scrive l'indirizzo, qui lo riportiamo negli input
    spyOn(TestBed.inject(Router), 'navigate').and.callFake((_c, extra) => {
      for (const [k, v] of Object.entries(extra?.queryParams ?? {}))
        if (k !== 'combo') fixture.componentRef.setInput(k, v ?? undefined);
      return Promise.resolve(true);
    });
    for (const [k, v] of Object.entries(link)) fixture.componentRef.setInput(k, v);
    for (let i = 0; i < 6; i++) await fixture.whenStable();
  }

  it('⚠️ segue la stessa sequenza con la taglia più vicina, e lo dice', async () => {
    await apri({ formato: 'spin', stack: '16', azioni: 'R2' });
    expect(el().querySelector('.pf__avviso')?.textContent).toContain('la stessa sequenza');
    expect(el().querySelector('.pf__avviso')?.textContent).toContain('A 16 bb');
  });

  it('⚠️ se lì c’è solo l’all-in si ferma e lo dice, invece di cambiare giocata', async () => {
    await apri({ formato: 'spin', stack: '5', azioni: 'R2' });
    expect(el().querySelector('.pf__avviso')?.textContent).toContain("sei all'inizio della mano");
  });

  it('una sequenza che esiste non mostra avvisi', async () => {
    await apri({ formato: 'spin', stack: '10', azioni: 'R2' });
    expect(el().querySelector('.pf__avviso')).toBeNull();
    const a = Array.from(el().querySelectorAll('a')).find((x) =>
      x.textContent?.includes('Allenati su questa situazione'),
    )!;
    expect(a.getAttribute('href')).toBe(
      '/allenamento?formato=spin&stack=10&posizione=SB&situazione=VS_OPEN',
    );
  });

  it('la mano del link arriva già scelta, una inventata no', async () => {
    await apri({ formato: 'spin', stack: '10', mano: 'A5s' });
    expect(el().querySelector('.pf__detail-hand')?.textContent).toContain('A5s');
    fixture.componentRef.setInput('mano', 'ZZ');
    await fixture.whenStable();
    expect(el().querySelector('.pf__detail-hand')?.textContent).toContain('A5s');
  });
});
