import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { AbbonatoView } from '../../../../core/models/api.models';
import { AbbonatiComponent } from './abbonati.component';

const API = environment.API_URL;
const GIORNO = 86_400_000;
const fra = (giorni: number) =>
  new Date(Date.now() + giorni * GIORNO).toISOString();

const persona = (over: Partial<AbbonatoView> = {}): AbbonatoView => ({
  id: 'a1',
  email: 'anna@bff.it',
  nickname: 'Anna',
  scadeIl: fra(3),
  abbonatoDal: '2026-06-01T10:00:00.000Z',
  ultimoAccesso: fra(-1),
  ultimaLive: null,
  lezioni30: 4,
  ...over,
});

describe('AbbonatiComponent', () => {
  let fixture: ComponentFixture<AbbonatiComponent>;
  let http: HttpTestingController;

  const el = () => fixture.nativeElement as HTMLElement;
  const testo = () => (el().textContent ?? '').replace(/\s+/g, ' ').trim();
  const stabilizza = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const nomi = (tabella = 0) =>
    [...(el().querySelectorAll('table')[tabella]?.querySelectorAll('tbody strong') ?? [])].map(
      (s) => s.textContent?.trim(),
    );
  const bottone = (t: string) =>
    [...el().querySelectorAll('button')].find((b) =>
      b.textContent?.includes(t),
    ) as HTMLButtonElement;
  const rispondi = async (attivi: AbbonatoView[], scaduti: AbbonatoView[] = []) => {
    http.expectOne(`${API}/admin/users/abbonati`).flush({ attivi, scaduti });
    await stabilizza();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AbbonatiComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AbbonatiComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    document.documentElement.classList.remove('is-modale');
  });

  it('per scadenza: prima chi scade, chi non scade in fondo', async () => {
    await rispondi([
      persona({ id: '1', nickname: 'Senza', scadeIl: null }),
      persona({ id: '2', nickname: 'Dopo', scadeIl: fra(20) }),
      persona({ id: '3', nickname: 'Presto', scadeIl: fra(2) }),
    ]);
    expect(nomi()).toEqual(['Presto', 'Dopo', 'Senza']);
  });

  it('per ultimo accesso: prima chi manca da più tempo', async () => {
    await rispondi([
      persona({ id: '1', nickname: 'Ieri', ultimoAccesso: fra(-1) }),
      persona({ id: '2', nickname: 'UnMese', ultimoAccesso: fra(-30) }),
    ]);
    const sel = el().querySelector<HTMLSelectElement>(
      'select[aria-label="Ordina gli abbonati"]',
    )!;
    sel.value = 'accesso';
    sel.dispatchEvent(new Event('change'));
    await stabilizza();
    expect(nomi()).toEqual(['UnMese', 'Ieri']);
  });

  it('il filtro per scadenza conta e restringe, e nasconde gli scaduti', async () => {
    await rispondi(
      [
        persona({ id: '1', nickname: 'Presto', scadeIl: fra(2) }),
        persona({ id: '2', nickname: 'Dopo', scadeIl: fra(20) }),
      ],
      [persona({ id: '3', nickname: 'Finito', scadeIl: fra(-5) })],
    );
    expect(nomi(1)).toEqual(['Finito']);
    bottone('Scadono entro 7 giorni').click();
    await stabilizza();
    expect(nomi()).toEqual(['Presto']);
    expect(el().querySelectorAll('table').length).toBe(1);
  });

  it('⚠️ solo fatti: niente giudizi sulle persone', async () => {
    // Il perimetro scritto nel registro dei trattamenti (A11 e A12): un'etichetta
    // «a rischio» o un punteggio sarebbero un altro trattamento.
    await rispondi([persona({ ultimoAccesso: fra(-60), lezioni30: 0 })]);
    expect(testo()).not.toMatch(/rischio|punteggio|inattiv|priorit/i);
    expect(el().querySelector('tbody .admin-stato')).toBeNull();
  });

  it('se non si carica lo dice e offre di riprovare', async () => {
    http
      .expectOne(`${API}/admin/users/abbonati`)
      .flush('boom', { status: 500, statusText: 'Server Error' });
    await stabilizza();
    expect(testo()).toContain('Caricamento abbonati non riuscito');
    bottone('Riprova').click();
    await rispondi([persona()]);
    expect(nomi()).toEqual(['Anna']);
  });

  describe('aggiungere giorni a tutti', () => {
    const scade = '2026-12-31T22:59:59.000Z';
    const scrivi = async (sel: string, v: string) => {
      const c = el().querySelector<HTMLInputElement>(sel)!;
      c.value = v;
      c.dispatchEvent(new Event('input'));
      await stabilizza();
    };

    beforeEach(async () => {
      await rispondi([
        persona({ scadeIl: scade }),
        persona({ id: 'a2', nickname: 'Eterno', scadeIl: null }),
      ]);
      bottone('Aggiungi giorni a tutti').click();
      await stabilizza();
    });

    it('mostra la data di oggi e quella nuova, e salta chi non scade', async () => {
      const righe = [...el().querySelectorAll('.ab__anteprima li')].map((l) =>
        l.textContent!.replace(/\s+/g, ' ').trim(),
      );
      expect(righe.length).toBe(1);
      expect(righe[0]).toMatch(/^Anna \d+ \S+ 202\d → \d+ \S+ 2027$/);
    });

    it('⚠️ senza motivo non va avanti: lo legge l’abbonato', async () => {
      bottone('Continua').click();
      await stabilizza();
      expect(testo()).toContain('un motivo di almeno 3 lettere');
      expect(bottone('Sì, aggiungi')).toBeUndefined();
    });

    it('manda le scadenze VISTE, dopo una conferma', async () => {
      await scrivi('#gx-giorni', '10');
      await scrivi('#gx-motivo', 'Pausa delle feste');
      bottone('Continua').click();
      await stabilizza();
      http.expectNone(`${API}/admin/users/giorni-extra`);
      bottone('Sì, aggiungi').click();
      const req = http.expectOne(`${API}/admin/users/giorni-extra`);
      expect(req.request.body).toEqual({
        giorni: 10,
        motivo: 'Pausa delle feste',
        avvisa: true,
        iscritti: [{ id: 'a1', scadeIl: scade }],
      });
      req.flush({ aggiornati: [{ id: 'a1', scadeIl: fra(20) }], saltati: 0 });
      await stabilizza();
      await rispondi([persona()]);
      expect(el().querySelector('dialog')).toBeNull();
      expect(testo()).toContain('10 giorni in più a 1 abbonato.');
    });

    it('⚠️ un rifiuto resta dentro la scheda e disarma la conferma', async () => {
      await scrivi('#gx-motivo', 'Pausa');
      bottone('Continua').click();
      await stabilizza();
      bottone('Sì, aggiungi').click();
      http.expectOne(`${API}/admin/users/giorni-extra`).flush(
        { message: 'Le scadenze sono cambiate: ricarica l’elenco.' },
        { status: 409, statusText: 'Conflict' },
      );
      await stabilizza();
      expect(
        el().querySelector('dialog [role="alert"]')?.textContent,
      ).toContain('Le scadenze sono cambiate');
      expect(bottone('Sì, aggiungi')).toBeUndefined();
    });
  });
});
