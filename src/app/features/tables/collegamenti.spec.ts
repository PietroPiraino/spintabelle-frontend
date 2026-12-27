import { HandView, PreflopAction } from '../../core/models/api.models';
import {
  azioneVicina,
  manoDaCarte,
  parametriTabella,
  situazioneDi,
  tabellaDaMano,
} from './collegamenti';

const az = (code: string, betsize = 0): PreflopAction =>
  ({
    code,
    betsize,
    type: code === 'F' ? 'FOLD' : code === 'C' ? 'CALL' : 'RAISE',
    display: code === 'RAI' ? 'ALLIN' : code === 'F' ? 'FOLD' : 'RAISE',
  }) as PreflopAction;

describe('collegamenti fra tabelle, allenamento e mani', () => {
  it('la situazione si conta dai rilanci', () => {
    expect(situazioneDi('')).toBe('OPEN');
    expect(situazioneDi('F-C')).toBe('OPEN');
    expect(situazioneDi('RAI')).toBe('VS_OPEN');
    expect(situazioneDi('R2-R6.5')).toBe('VS_3BET');
    expect(situazioneDi('R2-R6-RAI')).toBe('VS_4BET_PLUS');
  });

  it('⚠️ la combinazione di stack viaggia solo coi formati asimmetrici', () => {
    const s = { depthLabel: '12', stacks: '12-12-8', preflopActions: 'R2' };
    expect(parametriTabella({ ...s, format: 'spin' }).combo).toBeNull();
    expect(parametriTabella({ ...s, format: 'spin_asymmetric' }).combo).toBe('12-12-8');
  });

  it('un rilancio resta un rilancio, con la taglia più vicina', () => {
    const lista = [az('F'), az('C'), az('R2.5', 2.5), az('R4', 4), az('RAI', 16)];
    expect(azioneVicina('R2', lista)?.code).toBe('R2.5');
    expect(azioneVicina('RAI', lista)?.code).toBe('RAI');
    // ⚠️ solo l'all-in: è un'altra giocata, la sequenza si ferma
    expect(azioneVicina('R2', [az('F'), az('RAI', 8)])).toBeNull();
    expect(azioneVicina('X', lista)).toBeNull();
  });

  it('due carte diventano una casella della griglia', () => {
    expect(manoDaCarte(['Kd', 'Ad'])).toBe('AKs');
    expect(manoDaCarte(['Td', '2c'])).toBe('T2o');
    expect(manoDaCarte(['7d', '7c'])).toBe('77');
    expect(manoDaCarte(undefined)).toBeNull();
  });

  describe('dalla mano giocata alla tabella', () => {
    const azione = (seat: number, tipo: string, totaleStrada = 0, tipoOriginale?: string) => ({
      seat, tipo, totaleStrada, importo: totaleStrada, potDopo: 0, tipoOriginale,
    });
    const mano = (extra: Partial<HandView>, azioni = [
      azione(2, 'SB', 10),
      azione(3, 'BB', 20),
      azione(1, 'RAISE', 40),
      azione(2, 'FOLD'),
      azione(3, 'CALL', 20),
    ]) =>
      ({
        gameType: 'SPIN',
        bigBlind: 20,
        ante: 0,
        heroSeat: 3,
        players: [
          { seat: 1, posizione: 'BTN', chipsIniziali: 500 },
          { seat: 2, posizione: 'SB', chipsIniziali: 700 },
          { seat: 3, posizione: 'BB', chipsIniziali: 300, carte: ['Ah', 'Kh'] },
        ],
        streets: [{ strada: 'PREFLOP', azioni }],
        ...extra,
      }) as unknown as HandView;

    it('usa le azioni prima dell’eroe e lo stack in gioco', () => {
      expect(tabellaDaMano(mano({}))).toEqual({
        stack: 15,
        parametri: { formato: 'spin', stack: '15', azioni: 'R2-F', combo: null, mano: 'AKs' },
      });
    });

    it('⚠️ chi ha già passato non conta nello stack in gioco', () => {
      const m = mano({ heroSeat: 1 }, [azione(1, 'RAISE', 40)]);
      expect(tabellaDaMano(m)?.stack).toBe(25);
    });

    it('un all-in di chiamata è un call, con l’ante si usa la sua tabella', () => {
      const m = mano({ ante: 2 }, [
        azione(1, 'ALLIN', 500),
        azione(2, 'ALLIN', 500, 'CALL'),
        azione(3, 'FOLD'),
      ]);
      expect(tabellaDaMano(m)?.parametri).toEqual(
        jasmine.objectContaining({ formato: 'spin_ante', azioni: 'RAI-C' }),
      );
    });

    it('⚠️ fuori dai giochi delle tabelle non si propone niente', () => {
      expect(tabellaDaMano(mano({ gameType: 'CASH' }))).toBeNull();
      // l'eroe non ha mai deciso: hanno passato tutti
      expect(tabellaDaMano(mano({}, [azione(1, 'FOLD'), azione(2, 'FOLD')]))).toBeNull();
    });
  });
});
