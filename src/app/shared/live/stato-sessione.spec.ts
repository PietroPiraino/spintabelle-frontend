import { LiveSession } from '../../core/models/api.models';
import {
  ANTICIPO_APERTURA_MIN,
  isLiveNow,
  quandoEsteso,
  quandoManca,
  sessioneInEvidenza,
  statoSessione,
} from './stato-sessione';

/**
 * ⚠️ Queste funzioni vivevano DENTRO `LiveComponent` come metodi `protected`, e
 * dall'08/09/2026 hanno due consumatori: la pagina pubblica e il pannello
 * admin. La spec esiste per pinnare il comportamento al momento del trasloco:
 * la tentazione di «migliorare» la soglia dei 60 minuti mentre si sposta il
 * codice è il modo con cui le due schermate divergono senza che nessuno se ne
 * accorga.
 */
describe('stato-sessione', () => {
  const T = new Date('2026-09-08T20:00:00.000Z').getTime();
  const fra = (min: number) => new Date(T + min * 60_000).toISOString();

  describe('statoSessione', () => {
    it('«ora» dall’inizio fino alla durata dichiarata', () => {
      expect(statoSessione({ startsAt: fra(0), durationMin: 60 }, T)).toBe('ora');
      expect(statoSessione({ startsAt: fra(-59), durationMin: 60 }, T)).toBe('ora');
    });

    it('«terminata» appena la durata è passata', () => {
      expect(statoSessione({ startsAt: fra(-61), durationMin: 60 }, T)).toBe('terminata');
    });

    it('⚠️ senza durata dichiarata la finestra è di 90 minuti', () => {
      // Il ripiego non è un dettaglio: `durationMin` è opzionale sullo schema, e
      // senza questo ramo una sessione che non la dichiara risulterebbe
      // terminata nell'istante stesso in cui comincia.
      expect(statoSessione({ startsAt: fra(-89) }, T)).toBe('ora');
      expect(statoSessione({ startsAt: fra(-91) }, T)).toBe('terminata');
    });

    it('⚠️ in SALA resta «ora» oltre la durata prevista, finché non si chiude (3 ore al massimo)', () => {
      // Fino al 27/12/2026 «Entra» spariva a 75 minuti esatti, e chi arrivava
      // tardi a una lezione ancora in corso restava fuori.
      const s = { durationMin: 75, mode: 'LIVEKIT' as const };
      expect(statoSessione({ ...s, startsAt: fra(-90) }, T)).toBe('ora');
      expect(statoSessione({ ...s, startsAt: fra(-90), ended: true }, T)).toBe('terminata');
      expect(statoSessione({ ...s, startsAt: fra(-181) }, T)).toBe('terminata');
      // esterna: nessuno dice al sito quando finisce, vale la durata
      expect(statoSessione({ ...s, mode: 'EXTERNAL', startsAt: fra(-90) }, T)).toBe('terminata');
    });

    it('«imminente» entro la soglia, «programmata» oltre', () => {
      expect(statoSessione({ startsAt: fra(ANTICIPO_APERTURA_MIN - 1) }, T)).toBe('imminente');
      expect(statoSessione({ startsAt: fra(ANTICIPO_APERTURA_MIN + 1) }, T)).toBe('programmata');
    });

    it('⚠️ la soglia è 60: è lo stesso numero di LIVE_REMINDER_MINUTES', () => {
      // Due anticipi diversi vorrebbero dire che l'avviso Discord «live in
      // arrivo» parte quando il sito dice ancora di no.
      expect(ANTICIPO_APERTURA_MIN).toBe(60);
    });

    it('`ended` vince su tutto, anche su una sessione in corso', () => {
      expect(statoSessione({ startsAt: fra(0), durationMin: 60, ended: true }, T)).toBe('terminata');
      expect(isLiveNow({ startsAt: fra(0), durationMin: 60, ended: true }, T)).toBe(false);
    });
  });

  describe('quandoManca', () => {
    it('minuti, ore, domani, giorni', () => {
      expect(quandoManca({ startsAt: fra(42) }, T)).toBe('fra 42 minuti');
      expect(quandoManca({ startsAt: fra(1) }, T)).toBe('fra 1 minuto');
      expect(quandoManca({ startsAt: fra(180) }, T)).toBe('fra 3 ore');
      expect(quandoManca({ startsAt: fra(60) }, T)).toBe('fra 1 ora');
      expect(quandoManca({ startsAt: fra(60 * 24) }, T)).toBe('domani');
      expect(quandoManca({ startsAt: fra(60 * 24 * 5) }, T)).toBe('fra 5 giorni');
    });

    it('⚠️ conta i giorni di CALENDARIO, non blocchi di 24 ore', () => {
      // La domenica alle 8 per il lunedì alle 21:45 mancano 37 ore e 45: a
      // blocchi di 24 diventava «fra 2 giorni».
      const domenica = new Date(2027, 0, 10, 8, 0).getTime();
      const manca = (g: number, h: number, m = 0) =>
        quandoManca({ startsAt: new Date(2027, 0, g, h, m).toISOString() }, domenica);
      expect(manca(11, 21, 45)).toBe('domani');
      expect(manca(10, 21, 45)).toBe('fra 14 ore');
      expect(manca(12, 1)).toBe('fra 2 giorni');
      // a cavallo della mezzanotte dicono di più le ore
      const sera = new Date(2027, 0, 10, 23, 0).getTime();
      expect(quandoManca({ startsAt: new Date(2027, 0, 11, 1, 0).toISOString() }, sera)).toBe('fra 2 ore');
    });

    it('per esteso: oggi, domani, poi il giorno con la data', () => {
      const ora = new Date(2027, 0, 4, 10, 0).getTime();
      const il = (g: number) => new Date(2027, 0, g, 21, 45).toISOString();
      expect(quandoEsteso(il(4), ora)).toBe('oggi alle 21:45');
      expect(quandoEsteso(il(5), ora)).toBe('domani alle 21:45');
      expect(quandoEsteso(il(7), ora)).toBe('giovedì 7 gennaio, 21:45');
    });

    it('su una sessione già cominciata non dice niente', () => {
      expect(quandoManca({ startsAt: fra(-1) }, T)).toBe('');
    });
  });

  describe('sessioneInEvidenza', () => {
    const s = (id: string, min: number, over: Partial<LiveSession> = {}) =>
      ({ id, startsAt: fra(min), durationMin: 75, mode: 'LIVEKIT', ...over }) as LiveSession;

    it('quella in corso, altrimenti la prima che comincia', () => {
      expect(sessioneInEvidenza([s('a', -30), s('b', 500)], T)?.id).toBe('a');
      expect(sessioneInEvidenza([s('a', 300), s('b', 500)], T)?.id).toBe('a');
      expect(sessioneInEvidenza([], T)).toBeNull();
    });

    it('⚠️ una sala dimenticata aperta non copre la lezione vera', () => {
      expect(sessioneInEvidenza([s('vecchia', -150), s('vera', -5)], T)?.id).toBe('vera');
    });

    it('salta le finite, chiuse o scadute', () => {
      const elenco = [
        s('chiusa', -30, { ended: true }),
        s('esterna', -120, { mode: 'EXTERNAL' }),
        s('prossima', 60),
      ];
      expect(sessioneInEvidenza(elenco, T)?.id).toBe('prossima');
      expect(sessioneInEvidenza(elenco.slice(0, 2), T)).toBeNull();
    });
  });
});
