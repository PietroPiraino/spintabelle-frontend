import { convertToParamMap } from '@angular/router';
import { Lesson } from '../../core/models/api.models';
import { durataVideo, minutaggio } from '../../core/utils/durata';
import {
  conMinuto,
  idLezione,
  leggiFiltri,
  scriviFiltri,
} from './lezioni-indirizzo';
import { LezioniMemoria } from './lezioni-memoria';

const filtri = (p: Record<string, string>) => leggiFiltri(convertToParamMap(p));

describe('/lezioni: indirizzo', () => {
  it('i filtri vanno e tornano uguali', () => {
    const f = filtri({
      q: 'difendere',
      categoria: 'heads-up',
      stakes: 'high',
      argomenti: 'bb,bui contro bui',
    });
    expect(f).toEqual({
      q: 'difendere',
      categoria: 'heads-up',
      stakes: 'HIGH',
      tags: ['bb', 'bui contro bui'],
    });
    const p = scriviFiltri(f) as Record<string, string>;
    expect(filtri(p)).toEqual(f);
  });

  it('un indirizzo pulito resta pulito, e un valore inventato non filtra', () => {
    expect(scriviFiltri(filtri({}))).toEqual({
      q: null,
      categoria: null,
      stakes: null,
      argomenti: null,
    });
    expect(filtri({ categoria: 'postflop', stakes: 'x' })).toEqual(filtri({}));
  });

  it('un id di lezione storto non fa partire una chiamata', () => {
    const id = '6b2ebd8101b55d2bbcb16ae1';
    expect(idLezione(convertToParamMap({ lezione: id }))).toBe(id);
    expect(idLezione(convertToParamMap({ lezione: '../x' }))).toBeNull();
    expect(idLezione(convertToParamMap({}))).toBeNull();
  });

  it('il minuto si aggiunge al link firmato senza toccare la firma', () => {
    const u = new URL(
      conMinuto(
        'https://iframe.mediadelivery.net/embed/1/abc?token=t&expires=9',
        2590.7,
      ),
    );
    expect(u.searchParams.get('token')).toBe('t');
    expect(u.searchParams.get('expires')).toBe('9');
    expect(u.searchParams.get('t')).toBe('2590s');
    // senza, il ricordo del player in quel browser vincerebbe
    expect(u.searchParams.get('rememberPosition')).toBe('false');
  });

  it('durate e minutaggi', () => {
    expect([undefined, 0, 20, 2590, 3600, 4320].map(durataVideo)).toEqual([
      '',
      '',
      '1 min',
      '43 min',
      '1 h',
      '1 h 12 min',
    ]);
    expect([65, 2590, 3723].map(minutaggio)).toEqual([
      '1:05',
      '43:10',
      '1:02:03',
    ]);
  });

  it('l’elenco si ritrova solo per la stessa persona e gli stessi filtri', () => {
    const m = new LezioniMemoria();
    m.salva({
      utente: 'u1',
      filtri: filtri({ q: 'bui' }),
      lezioni: [{ id: 'a' } as Lesson],
      pagina: 3,
      total: 60,
      hasMore: false,
    });
    expect(m.riprendi('u1', filtri({ q: 'bui' }))?.pagina).toBe(3);
    expect(m.riprendi('u1', filtri({}))).toBeNull();
    expect(m.riprendi('u2', filtri({ q: 'bui' }))).toBeNull();
  });
});
