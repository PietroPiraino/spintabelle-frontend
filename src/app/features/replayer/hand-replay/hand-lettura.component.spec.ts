import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HandView } from '../../../core/models/api.models';
import { HandLetturaComponent } from './hand-lettura.component';

const azione = (seat: number, tipo: string, totaleStrada = 0, importo = totaleStrada) => ({
  seat, tipo, totaleStrada, importo, potDopo: 0,
});
const MANO = {
  bigBlind: 20,
  decimali: 0,
  heroSeat: 1,
  players: [
    { seat: 1, nome: 'Io', posizione: 'BTN', isHero: true, chipsIniziali: 500, carte: ['Ah', 'Kd'] },
    { seat: 2, nome: 'Altro', posizione: 'BB', isHero: false, chipsIniziali: 300 },
  ],
  streets: [
    {
      strada: 'PREFLOP', board: [], pot: 0,
      azioni: [azione(1, 'ANTE', 2), azione(2, 'BB', 20), azione(1, 'RAISE', 40, 40), azione(2, 'ALLIN', 300), azione(1, 'CALL', 300, 260)],
    },
    { strada: 'FLOP', board: ['2c', '7d', 'Ts'], pot: 600, azioni: [] },
    { strada: 'TURN', board: ['2c', '7d', 'Ts', '9h'], pot: 600, azioni: [] },
  ],
  risultati: [{ seat: 1, vinto: 600 }],
} as unknown as HandView;

describe('HandLetturaComponent — la mano da leggere col telefono dritto', () => {
  async function monta() {
    TestBed.configureTestingModule({
      imports: [HandLetturaComponent],
      providers: [provideZonelessChangeDetection()],
    });
    const f = TestBed.createComponent(HandLetturaComponent);
    f.componentRef.setInput('mano', MANO);
    await f.whenStable();
    return f.nativeElement as HTMLElement;
  }
  const testi = (el: HTMLElement, sel: string) =>
    Array.from(el.querySelectorAll(sel)).map((x) => x.textContent!.replace(/\s+/g, ' ').trim());

  it('racconta ogni azione con chi, cosa e quanto, senza le ante', async () => {
    const el = await monta();
    expect(testi(el, '.hl__azioni li')).toEqual([
      'BB Grande buio 1,0 bb',
      'BTN Raise a 2,0 bb',
      'BB All-in a 15 bb',
      'BTN Call 13 bb',
    ]);
    expect(el.querySelectorAll('.hl__azioni .is-eroe').length).toBe(2);
    expect(testi(el, '.hl__esito')).toEqual(['Tu vinci 30 bb']);
  });

  it('⚠️ ogni strada mostra solo le carte nuove, e la nota sull’all-in una volta', async () => {
    const el = await monta();
    const carte = Array.from(el.querySelectorAll('.hl__board')).map(
      (b) => b.querySelectorAll('app-playing-card').length,
    );
    expect(carte).toEqual([3, 1]);
    expect(el.querySelectorAll('.hl__nota').length).toBe(1);
  });
});
