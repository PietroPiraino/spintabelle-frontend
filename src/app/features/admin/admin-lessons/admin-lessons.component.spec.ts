import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { Lesson, Paginated } from '../../../core/models/api.models';
import { AdminLessonsComponent } from './admin-lessons.component';

const API = environment.API_URL;

const lessonOf = (id: string): Lesson => ({
  id,
  title: `Lezione ${id}`,
  description: 'descrizione di prova',
  tags: [],
  visibility: 'USER',
  locked: false,
  videoDate: '2026-06-01T00:00:00.000Z',
});

const pageOf = (
  items: Lesson[],
  page: number,
  total: number,
  limit = 25,
): Paginated<Lesson> => ({
  items,
  total,
  page,
  limit,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

describe('AdminLessonsComponent (pager + errori espliciti)', () => {
  let fixture: ComponentFixture<AdminLessonsComponent>;
  let http: HttpTestingController;

  const isList = (r: { url: string }) => r.url === `${API}/lessons`;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminLessonsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminLessonsComponent);
    http = TestBed.inject(HttpTestingController);
    consumaReload();
  });

  /**
   * Le chiamate accessorie di ogni `reload()`: i tag del picker e il sommario
   * delle categorie.
   *
   * ⚠️ Esiste perché `afterEach(http.verify())` fa fallire OGNI spec del file su
   * una richiesta non consumata, con un messaggio che nomina l'URL ma non la
   * spec — cioè manda a cercare il difetto nel posto sbagliato. Aggiungendo una
   * chiamata al `reload()` del componente, va aggiunta anche qui.
   */
  const consumaReload = () => {
    http.expectOne(`${API}/lessons/tags`).flush([]);
    http.expectOne(`${API}/lessons/sommario`).flush({
      categorie: [],
      senzaCategoria: 0,
    });
  };

  afterEach(() => http.verify());

  it('carica pagina 1 con limit 25 e mostra il pager se serve', async () => {
    const req = http.expectOne(isList);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('limit')).toBe('25');
    req.flush(
      pageOf(
        Array.from({ length: 25 }, (_, i) => lessonOf(`l${i}`)),
        1,
        26,
      ),
    );
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Pagina 1 di 2');
    expect(el.textContent).toContain('26 lezioni');
  });

  it('il pager chiede la pagina successiva', async () => {
    http
      .expectOne(isList)
      .flush(
        pageOf(
          Array.from({ length: 25 }, (_, i) => lessonOf(`l${i}`)),
          1,
          26,
        ),
      );
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const next = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Successive'),
    );
    next!.click();

    const req = http.expectOne(isList);
    expect(req.request.params.get('page')).toBe('2');
    req.flush(pageOf([lessonOf('ultima')], 2, 26));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Pagina 2 di 2');
  });

  describe('«Avvisa gli iscritti»', () => {
    const el = () => fixture.nativeElement as HTMLElement;
    const spunta = () =>
      el().querySelector<HTMLInputElement>('[formControlName="avvisaIscritti"]');
    const stabilizza = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const salva = async () => {
      el()
        .querySelector<HTMLButtonElement>('.mo__piede button[type="submit"]')!
        .click();
      await stabilizza();
    };

    it('accesa su un video nuovo, e parte con la lezione', async () => {
      http.expectOne(isList).flush(pageOf([], 1, 0));
      await stabilizza();
      el().querySelector<HTMLButtonElement>('.admin-barra__crea')!.click();
      await stabilizza();
      expect(spunta()!.checked).toBeTrue();
      const c = fixture.componentInstance as unknown as {
        form: { patchValue: (v: object) => void };
      };
      c.form.patchValue({
        title: 'Video nuovo',
        description: 'Una prova',
        bunnyEmbedUrl: 'https://iframe.mediadelivery.net/embed/1/abc',
        categoria: '3-max',
        videoDate: '2026-12-27',
      });
      await stabilizza();
      await salva();
      const req = http.expectOne(
        (r) => r.method === 'POST' && r.url === `${API}/lessons`,
      );
      expect(req.request.body.avvisaIscritti).toBeTrue();
      req.flush(lessonOf('nuova'));
      await stabilizza();
      expect(el().textContent).toContain('email agli abbonati in partenza');
      http.expectOne((r) => r.method === 'GET' && isList(r)).flush(pageOf([], 1, 0));
      consumaReload();
    });

    it('⚠️ in modifica non c’è e non si manda: il server la rifiuta', async () => {
      http
        .expectOne(isList)
        .flush(
          pageOf(
            [
              {
                ...lessonOf('l1'),
                categoria: '3-max',
                stakes: 'LOW',
                bunnyEmbedUrl: 'https://iframe.mediadelivery.net/embed/1/abc',
              },
            ],
            1,
            1,
          ),
        );
      await stabilizza();
      el().querySelector<HTMLButtonElement>('[aria-label^="Modifica"]')!.click();
      await stabilizza();
      expect(spunta()).toBeNull();
      await salva();
      const req = http.expectOne(`${API}/lessons/l1`);
      expect('avvisaIscritti' in req.request.body).toBeFalse();
      req.flush(lessonOf('l1'));
      await stabilizza();
      http.expectOne(isList).flush(pageOf([], 1, 0));
      consumaReload();
    });
  });

  it("eliminata l'ultima lezione di una pagina, arretra alla precedente", async () => {
    http
      .expectOne(isList)
      .flush(
        pageOf(
          Array.from({ length: 25 }, (_, i) => lessonOf(`l${i}`)),
          1,
          26,
        ),
      );
    await fixture.whenStable();
    fixture.detectChanges();

    // vai a pagina 2 (un solo elemento)
    (fixture.componentInstance as unknown as { goToPage(n: number): void }).goToPage(2);
    http.expectOne(isList).flush(pageOf([lessonOf('ultima')], 2, 26));
    await fixture.whenStable();
    fixture.detectChanges();

    // ⚠️ Dall'08/09/2026 la cancellazione vive nella scheda, dietro una
    // conferma IN LINEA: niente più `confirm()` nativo da stubbare — quello è
    // un riquadro di sistema che su alcune configurazioni il browser sopprime,
    // e in quel caso il ramo «annulla» non era raggiungibile.
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>(
      '[aria-label^="Modifica "]',
    )!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const testo = (t: string) =>
      Array.from(el.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === t,
      );
    testo('Elimina')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    testo('Confermo, elimina')!.click();

    http
      .expectOne((r) => r.url === `${API}/lessons/ultima`)
      .flush({ ok: true });
    await fixture.whenStable();

    // il reload riparte dalla pagina 1 (la 2 non esiste più) + refresh dei tag
    const reload = http.expectOne(isList);
    expect(reload.request.params.get('page')).toBe('1');
    reload.flush(
      pageOf(
        Array.from({ length: 25 }, (_, i) => lessonOf(`l${i}`)),
        1,
        25,
      ),
    );
    consumaReload();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Pagina 2');
  });

  it('dopo un errore del pager il clic successivo ritenta la stessa pagina', async () => {
    http
      .expectOne(isList)
      .flush(
        pageOf(
          Array.from({ length: 25 }, (_, i) => lessonOf(`l${i}`)),
          1,
          26,
        ),
      );
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const next = () =>
      Array.from(el.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Successive'),
      );

    next()!.click();
    http
      .expectOne(isList)
      .flush('boom', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Caricamento lezioni non riuscito');

    // currentPage è stata riallineata alla pagina realmente caricata (1):
    // il clic NON è un no-op e ritenta pagina 2
    next()!.click();
    const retry = http.expectOne(isList);
    expect(retry.request.params.get('page')).toBe('2');
    retry.flush(pageOf([lessonOf('ultima')], 2, 26));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Pagina 2 di 2');
  });

  it('la ricerca la fa il server e riparte da pagina 1', async () => {
    http.expectOne(isList).flush(pageOf([lessonOf('a')], 1, 1));
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const campo = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    campo.value = '  river ';
    campo.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    const req = http.expectOne(isList);
    expect(req.request.params.get('q')).toBe('river');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(pageOf([], 1, 0));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Nessuna lezione con questa ricerca');
  });

  it('un errore di caricamento è mostrato, non mascherato da "Nessuna lezione"', async () => {
    http
      .expectOne(isList)
      .flush('boom', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Caricamento lezioni non riuscito');
    expect(el.textContent).not.toContain('Nessuna lezione ancora');
  });
});
