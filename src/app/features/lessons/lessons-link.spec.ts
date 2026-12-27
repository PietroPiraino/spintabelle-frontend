import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { CONDIZIONI_VERSIONE } from '../../core/condizioni.constants';
import { Lesson, LessonViewSummary } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { LessonsComponent } from './lessons.component';

const API = environment.API_URL;
const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const C = 'c'.repeat(24);

const lezione = (id: string, x: Partial<Lesson> = {}): Lesson => ({
  id,
  title: `Lezione ${id[0]}`,
  description: 'prova',
  tags: [],
  visibility: 'SQUALO',
  locked: false,
  ...x,
});

interface Scena {
  ruolo?: 'USER' | 'SQUALO';
  elenco?: Lesson[];
  partenza?: Lesson[];
  viste?: LessonViewSummary[];
  gratuite?: Lesson[];
}

describe('/lezioni: link, percorso e lezioni gratuite', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  async function apri(url: string, s: Scena = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'lezioni', component: LessonsComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).user.set({
      id: 'u1',
      email: 'a@b.it',
      role: s.ruolo ?? 'SQUALO',
      verified: true,
      condizioniUsoVersione: CONDIZIONI_VERSIONE,
    });
    harness = await RouterTestingHarness.create(url);
    http.match(`${API}/lessons/tags`).forEach((r) => r.flush([]));
    http.expectOne(`${API}/lessons/partenza`).flush(s.partenza ?? []);
    http.expectOne(`${API}/lessons/my-views`).flush(s.viste ?? []);
    http
      .expectOne(`${API}/lessons/sommario`)
      .flush({ categorie: [], senzaCategoria: 0 });
    elenco(s.elenco ?? [lezione(A), lezione(B)], s.gratuite);
    await fermo();
    return harness.routeNativeElement as HTMLElement;
  }

  function elenco(items: Lesson[], gratuite: Lesson[] = []): void {
    for (const r of http.match((x) => x.url === `${API}/lessons`)) {
      const l = r.request.params.get('visibility') === 'USER' ? gratuite : items;
      r.flush({ items: l, total: l.length, page: 1, limit: 24, totalPages: 1 });
    }
  }

  async function fermo(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('la lezione del link sta in cima, una volta sola, e senza player', async () => {
    const el = await apri(`/lezioni?lezione=${C}`);
    expect(el.querySelector('.lessons__aperta [role="status"]')).toBeTruthy();
    http.expectOne(`${API}/lessons/${C}`).flush(lezione(C));
    await fermo();
    expect(el.querySelector('.lessons__aperta h2')?.textContent).toBe('Lezione c');
    expect(el.querySelectorAll('iframe').length).toBe(0);

    // Un'altra, già in elenco: nessuna chiamata, e sparisce dalla griglia.
    await TestBed.inject(Router).navigateByUrl(`/lezioni?lezione=${B}`);
    await fermo();
    expect(el.querySelector('.lessons__aperta h2')?.textContent).toBe('Lezione b');
    expect(el.textContent?.match(/Lezione b/g)?.length).toBe(
      // il titolo e il nome per lettori di schermo dei suoi due bottoni
      el.querySelector('.lessons__aperta')!.textContent!.match(/Lezione b/g)!.length,
    );
    http.verify();
  });

  it('una lezione che non c’è più lo dice, e le altre restano', async () => {
    const el = await apri(`/lezioni?lezione=${C}`);
    http
      .expectOne(`${API}/lessons/${C}`)
      .flush({ message: 'x' }, { status: 404, statusText: 'Not Found' });
    await fermo();
    expect(el.querySelector('.lessons__aperta')?.textContent).toContain('non c\'è più');
    expect(el.textContent).toContain('Lezione a');
    el.querySelector<HTMLButtonElement>('.lessons__aperta-chiudi')!.click();
    await fermo();
    expect(TestBed.inject(Router).url).toBe('/lezioni');
  });

  it('i filtri stanno nell’indirizzo: si aprono da lì e ci si scrivono', async () => {
    const el = await apri('/lezioni?stakes=high&q=bui');
    expect(el.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('bui');
    const chip = [...el.querySelectorAll<HTMLButtonElement>('.lessons__chip')];
    expect(chip.length).toBe(2);
    chip.find((c) => c.textContent?.includes('High'))!.click();
    elenco([lezione(A)]);
    await fermo();
    expect(TestBed.inject(Router).url).toBe('/lezioni?q=bui');
    // «Lezioni» nel menu: indirizzo pulito, filtri spenti.
    await TestBed.inject(Router).navigateByUrl('/lezioni');
    const r = http.expectOne((x) => x.url === `${API}/lessons`);
    expect(r.request.params.has('q')).toBeFalse();
    r.flush({ items: [lezione(A)], total: 1, page: 1, limit: 24, totalPages: 1 });
    http.match(`${API}/lessons/tags`).forEach((t) => t.flush([]));
    await fermo();
    expect(el.querySelector('.lessons__chip')).toBeNull();
  });

  it('«Riprendi da»: il player parte da lì, sempre e solo dopo un clic', async () => {
    const vista = (lessonId: string, percentualeMax: number, secondiVisti: number) => ({
      lessonId,
      aperture: 1,
      percentualeMax,
      secondiVisti,
    });
    const el = await apri('/lezioni', {
      viste: [vista(A, 60, 2590), vista(B, 97, 4000)],
    });
    expect(el.textContent).toContain('Vista per circa il 60%');
    expect(el.textContent).toContain('✓ Vista');
    const riprendi = [...el.querySelectorAll<HTMLButtonElement>('.lesson-card__riprendi')];
    expect(riprendi.length).toBe(1);
    expect(riprendi[0].textContent).toContain('43:10');
    riprendi[0].click();
    http
      .expectOne(`${API}/lessons/${A}/play`)
      .flush({ bunnyEmbedUrl: 'https://iframe.mediadelivery.net/embed/1/x?token=t' });
    await fermo();
    expect(el.querySelector('iframe')!.src).toContain('t=2590s');
  });

  it('«Comincia da qui»: numerata, con la prossima in evidenza; finita non compare', async () => {
    const partenza = [lezione(A, { durataSec: 2590 }), lezione(B), lezione(C)];
    const viste = [{ lessonId: A, aperture: 1 }];
    const el = await apri('/lezioni', { partenza, viste });
    const righe = [...el.querySelectorAll('.lessons__partenza .riga')];
    expect(righe.length).toBe(3);
    expect(righe[0].textContent).toContain('43 min');
    expect(righe[1].classList).toContain('is-prossima');
    expect(righe[1].querySelector('a')!.getAttribute('href')).toContain(`lezione=${B}`);
  });

  it('chi non è abbonato vede prima le lezioni che può guardare', async () => {
    const el = await apri('/lezioni', {
      ruolo: 'USER',
      elenco: [lezione(A, { locked: true }), lezione(B, { visibility: 'USER' })],
      gratuite: [lezione(B, { visibility: 'USER' })],
    });
    const blocco = el.querySelector('.lessons__gratuite')!;
    expect(blocco.textContent).toContain('Lezione b');
    // una card sola per lezione: due vorrebbero dire due player
    expect(el.querySelectorAll('article.lesson-card').length).toBe(2);
    expect(el.querySelector('.lesson-card--hero')).toBeNull();
  });
});
