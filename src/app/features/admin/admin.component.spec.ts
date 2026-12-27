import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AdminComponent } from './admin.component';

const API = environment.API_URL;

@Component({ template: '' })
class DummyComponent {}

describe('AdminComponent (shell dashboard)', () => {
  let fixture: ComponentFixture<AdminComponent>;
  let http: HttpTestingController;

  const isRichieste = (r: { url: string }) =>
    r.url === `${API}/admin/subscription-requests`;
  const isAffiliazioni = (r: { url: string }) =>
    r.url === `${API}/admin/affiliations/pending-count`;
  const isRedazione = (r: { url: string }) =>
    r.url === `${API}/admin/news/pending-count`;
  const isSegnalazioni = (r: { url: string }) =>
    r.url === `${API}/admin/hands/reports/pending-count`;
  const isCanale = (r: { url: string }) =>
    r.url === `${API}/admin/canale/pending-count`;
  const isRegistrazioni = (r: { url: string }) =>
    r.url === `${API}/live/pending-count`;
  const isOrdini = (r: { url: string }) => r.url === `${API}/admin/shop/orders`;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';

  /** Risponde ai SETTE conteggi del costruttore (`AdminPendingService`). */
  const flushPending = async (
    richieste: number | null,
    inVerifica: number | null,
    inCoda: number | null = 0,
    segnalazioni: number | null = 0,
    canale: number | null = 0,
    registrazioni = 0,
    ordini = 0,
  ) => {
    const reqRichieste = http.expectOne(isRichieste);
    if (richieste === null) {
      reqRichieste.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      reqRichieste.flush({
        items: [],
        total: richieste,
        page: 1,
        limit: 1,
        totalPages: richieste,
      });
    }
    const reqAff = http.expectOne(isAffiliazioni);
    if (inVerifica === null) {
      reqAff.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      reqAff.flush({ inVerifica });
    }
    const reqRedazione = http.expectOne(isRedazione);
    if (inCoda === null) {
      reqRedazione.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      reqRedazione.flush({ inCoda });
    }
    const reqSegn = http.expectOne(isSegnalazioni);
    if (segnalazioni === null) {
      reqSegn.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      reqSegn.flush({ count: segnalazioni });
    }
    const reqCanale = http.expectOne(isCanale);
    if (canale === null) {
      reqCanale.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      reqCanale.flush({ inAttesa: canale });
    }
    http
      .expectOne(isRegistrazioni)
      .flush({ registrazioniFallite: registrazioni });
    http
      .expectOne(isOrdini)
      .flush({ items: [], total: ordini, page: 1, limit: 1, totalPages: 1 });
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        // rotte fittizie: bastano a far risolvere routerLink e le navigazioni
        provideRouter([{ path: '**', component: DummyComponent }]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  /** Il badge dentro la voce il cui testo contiene `label` (null = assente). */
  const badgeOf = (label: string): string | null => {
    const link = Array.from(el().querySelectorAll('.admin-shell__link')).find(
      (a) => a.textContent?.includes(label),
    );
    return link?.querySelector('.admin-shell__badge')?.textContent?.trim() ?? null;
  };

  it('rende le 20 voci raggruppate, col chip "Presto" sul solo placeholder rimasto', async () => {
    await flushPending(0, 0);

    expect(el().querySelectorAll('.admin-shell__link').length).toBe(20);
    // ⚠️ L'ordine è quello d'USO: le voci di ogni giorno stanno in cima, o su
    // uno schermo da 900px finiscono fuori vista.
    expect(
      Array.from(el().querySelectorAll('.admin-shell__group-label')).map((g) =>
        g.textContent?.trim(),
      ),
    ).toEqual([
      'Abbonati',
      'Didattica',
      'Soldi',
      'Negozio e affiliazioni',
      'Redazione',
      'Altro',
    ]);
    // Il chip sta SULLA voce placeholder, non altrove.
    // ⚠️ «Stakings» non è più un segnaposto: la sezione esiste. Il chip lasciato
    // su una voce che funziona è peggio di un chip mancante — dice all'owner di
    // non aprirla.
    const soon = Array.from(el().querySelectorAll('.admin-shell__soon')).map(
      (chip) => chip.closest('.admin-shell__link')?.textContent ?? '',
    );
    // ⚠️ Aggiornato il 10/09/2026: «Conteggi mensili» non è più un segnaposto.
    // Non resta NESSUNA voce col chip, e il test lo asserisce invece di essere
    // stato cancellato — è la guardia contro un chip lasciato addosso a una
    // sezione viva, che dice all'owner di non aprirla.
    expect(soon.length).toBe(0);
  });

  it('mostra i badge coi conteggi, ognuno sulla SUA voce', async () => {
    await flushPending(5, 3, 4);

    expect(badgeOf('Richieste')).toBe('5');
    expect(badgeOf('Affiliazioni')).toBe('3');
    // ⚠️ la terza fonte: con un ternario a due rami la Redazione mostrerebbe
    // in silenzio il conteggio delle affiliazioni
    expect(badgeOf('Redazione')).toBe('4');
  });

  it('una registrazione non riuscita accende il numero sulla voce «Live»', async () => {
    await flushPending(0, 0, 0, 0, 0, 1);
    expect(badgeOf('Live')).toBe('1');
  });

  it('gli ordini da spedire stanno sulla voce «Negozio»', async () => {
    await flushPending(0, 0, 0, 0, 0, 0, 2);
    expect(badgeOf('Negozio')).toBe('2');
  });

  it('il puntino su «Sezioni» c’è solo se una coda aspetta', async () => {
    const puntino = () => el().querySelector('.admin-shell__puntino');
    await flushPending(0, 0);
    expect(puntino()).toBeNull();
  });

  it('una coda qualsiasi accende il puntino, che si legge anche senza vederlo', async () => {
    await flushPending(0, 1);
    const p = el().querySelector('.admin-shell__toggle .admin-shell__puntino');
    expect(p?.textContent).toContain('qualcosa aspetta una decisione');
  });

  it('NASCONDE il badge su errore o zero: mai un errore, mai uno "0"', async () => {
    // convenzione del badge affiliazioni: il conteggio è un accessorio,
    // degrada in silenzio senza rubare la banda errore delle liste
    await flushPending(0, null);

    expect(el().querySelectorAll('.admin-shell__badge').length).toBe(0);
    expect(text()).not.toContain('Server Error');
  });

  it('uno zero su una fonte non nasconde il badge dell\'altra', async () => {
    await flushPending(0, 3, null);

    expect(badgeOf('Richieste')).toBeNull();
    expect(badgeOf('Affiliazioni')).toBe('3');
    expect(badgeOf('Redazione')).toBeNull();
  });

  it('drawer mobile: si apre col toggle, si chiude con Escape e navigando', async () => {
    await flushPending(0, 0);
    const aside = () => el().querySelector('.admin-shell__sidebar')!;
    const toggle = el().querySelector<HTMLButtonElement>('.admin-shell__toggle')!;

    // il click sul toggle NON deve essere richiuso dal listener document:click
    toggle.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(aside().classList.contains('is-open')).toBeTrue();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(aside().classList.contains('is-open')).toBeFalse();

    // click fuori da sidebar e toggle → chiude
    toggle.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(aside().classList.contains('is-open')).toBeTrue();
    document.body.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(aside().classList.contains('is-open')).toBeFalse();

    toggle.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(aside().classList.contains('is-open')).toBeTrue();

    // la navigazione chiude il pannello e aggiorna il titolo della topbar;
    // il refresh dei conteggi NON riparte (min-interval del service): nessuna
    // nuova richiesta da rispondere qui, altrimenti http.verify() fallirebbe
    await TestBed.inject(Router).navigateByUrl('/admin/lezioni');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(aside().classList.contains('is-open')).toBeFalse();
    expect(el().querySelector('.admin-shell__title')?.textContent).toContain(
      'Lezioni',
    );
  });

  it('⚠️ Panoramica punta a /admin, NON a /admin/ (la barra finale la manda in 404)', async () => {
    await flushPending(0, 0);

    const link = Array.from(
      el().querySelectorAll<HTMLAnchorElement>('a.admin-shell__link'),
    ).find((a) => a.textContent?.includes('Panoramica'))!;

    // ⚠️ `['/admin', '']` serializza in `/admin/`: il router ci trova un segmento
    // vuoto in più da agganciare, nessuna rotta lo prende e si finisce sulla
    // jolly, cioè sulla pagina 404 dell'app. È successo davvero (19/08/2026), e
    // non si vedeva perché l'header punta a `/admin` come stringa.
    expect(link.getAttribute('href')).toBe('/admin');

    // Le altre voci restano annidate: qui la barra finale non c'è per costruzione.
    const lezioni = Array.from(
      el().querySelectorAll<HTMLAnchorElement>('a.admin-shell__link'),
    ).find((a) => a.textContent?.includes('Lezioni'))!;
    expect(lezioni.getAttribute('href')).toBe('/admin/lezioni');
  });

  it('il titolo della topbar parte da "Panoramica" e segue la sezione', async () => {
    await flushPending(0, 0);
    expect(el().querySelector('.admin-shell__title')?.textContent).toContain(
      'Panoramica',
    );

    await TestBed.inject(Router).navigateByUrl('/admin/conteggi-mensili');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el().querySelector('.admin-shell__title')?.textContent).toContain(
      'Conteggi mensili',
    );
  });
});
