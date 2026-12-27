import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { DrillService } from '../../../core/services/drill.service';
import { DrillResultsComponent } from './drill-results.component';

const API = environment.API_URL;

describe('DrillResultsComponent', () => {
  let http: HttpTestingController;
  let drill: DrillService;
  let fixture: ComponentFixture<DrillResultsComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const storico = () => http.expectOne((r) => r.url === `${API}/drills/history`);

  const mano = (id: string, correct = false) => ({
    id,
    sessionId: 's',
    format: 'spin',
    depthLabel: '10',
    stacks: '10-10-10',
    preflopActions: '',
    activePosition: 'BTN',
    spotType: 'OPEN',
    hand: 'A5s',
    chosenCode: 'F',
    bestCode: 'RAI',
    evLoss: correct ? 0 : 0.4,
    chosenFreq: 0,
    correct,
  });
  const pagina = (items: unknown[], total: number) => ({
    items,
    page: 1,
    limit: 20,
    total,
  });

  async function apri(sessioneDel = '2026-12-28T10:00:00.000Z') {
    fixture = TestBed.createComponent(DrillResultsComponent);
    http.expectOne(`${API}/drills/stats`).flush({
      totalAnswered: 40,
      totalCorrect: 20,
      accuracyPct: 50,
      avgEvLoss: 0.2,
      sessionsCompleted: 2,
      buckets: [],
      worstBuckets: [],
      debolezze: [
        {
          gioco: 'spin',
          formats: ['spin', 'spin_ante'],
          posizione: 'BB',
          spotType: 'VS_OPEN',
          da: 11,
          a: 15,
          risposte: 30,
          corrette: 12,
          avgEvLoss: 0.3,
        },
      ],
      minimoDebolezza: 20,
    });
    http
      .expectOne((r) => r.url === `${API}/drills/sessions`)
      .flush({
        items: [
          {
            id: 's',
            status: 'completed',
            answered: 20,
            correct: 10,
            accuracyPct: 50,
            avgEvLoss: 0.2,
            createdAt: sessioneDel,
            config: {
              formats: ['spin'],
              depths: [],
              positions: [],
              spotTypes: [],
              stacks: [],
              difficulty: 'STANDARD',
              questionsPerSession: 20,
            },
          },
        ],
        page: 1,
        limit: 50,
        total: 1,
      });
    storico().flush(pagina([mano('a', true), mano('b')], 40));
    await fixture.whenStable();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DrillResultsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    drill = TestBed.inject(DrillService);
  });
  afterEach(() => http.verify());

  const toggle = () => el().querySelector<HTMLButtonElement>('.dres__toggle')!;
  const altre = () =>
    Array.from(el().querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Carica altre'),
    );

  it('dall’errore si apre la tabella giusta, con la mano già scelta', async () => {
    await apri();
    const link = Array.from(el().querySelectorAll<HTMLAnchorElement>('a')).filter(
      (a) => a.textContent?.trim() === 'Apri la tabella',
    );
    expect(link.length).toBe(2);
    expect(link[1].getAttribute('href')).toBe('/tabelle?formato=spin&stack=10&mano=A5s');
    expect(el().textContent).toContain('· meglio');
  });

  it('«Dove perdi di più» porta all’allenamento già impostato', async () => {
    await apri();
    const a = Array.from(el().querySelectorAll<HTMLAnchorElement>('a')).find(
      (x) => x.textContent?.trim() === 'Allenala',
    )!;
    expect(decodeURIComponent(a.getAttribute('href')!)).toBe(
      '/allenamento?formato=spin,spin_ante&da=11&a=15&posizione=BB&situazione=VS_OPEN',
    );
  });

  it('⚠️ «Solo errori» lo filtra il server, e «Carica altre» resta', async () => {
    await apri();
    toggle().click();
    const req = storico();
    expect(req.request.params.get('soloErrori')).toBe('true');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(pagina(Array.from({ length: 20 }, (_, i) => mano(`e${i}`)), 31));
    await fixture.whenStable();
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect(el().querySelectorAll('.dres__attempt').length).toBe(20);

    altre()!.click();
    const due = storico();
    expect(due.request.params.get('soloErrori')).toBe('true');
    expect(due.request.params.get('page')).toBe('2');
    due.flush(pagina(Array.from({ length: 11 }, (_, i) => mano(`f${i}`)), 31));
    await fixture.whenStable();
    expect(el().querySelectorAll('.dres__attempt').length).toBe(31);
    expect(altre()).toBeUndefined();
  });

  it('cambiando filtro in fretta vince l’ultima richiesta', async () => {
    await apri();
    toggle().click();
    const lenta = storico();
    toggle().click();
    const buona = storico();
    expect(buona.request.params.has('soloErrori')).toBeFalse();
    buona.flush(pagina([mano('a', true)], 1));
    lenta.flush(pagina([mano('x'), mano('y')], 2));
    await fixture.whenStable();
    expect(el().querySelectorAll('.dres__attempt').length).toBe(1);
  });

  it('avvisa che le medie non si confrontano solo chi si allenava già prima', async () => {
    await apri('2026-12-01T10:00:00.000Z');
    expect(el().querySelector('.dres__nota')?.textContent).toContain(
      'Dal 27 dicembre 2026',
    );
    fixture.destroy();
    await apri();
    expect(el().querySelector('.dres__nota')).toBeNull();
  });

  it('⚠️ dopo «Termina» la mano non è più al tavolo e il titolo lo dice', async () => {
    drill.sessionId.set('s1');
    drill.total.set(20);
    drill.phase.set('answering');
    drill.question.set({ actions: [], hand: 'A5s' } as never);
    drill.answers.set([
      {
        question: { actions: [], hand: 'A5s', format: 'spin', depthLabel: '10' },
        result: { correct: true, evLoss: 0 },
      },
    ] as never);
    drill.termina();
    http.expectOne(`${API}/drills/sessions/s1/end`).flush({});
    expect(drill.phase()).toBe('idle');
    expect(drill.question()).toBeNull();
    expect(drill.sessionId()).toBeNull();
    expect(drill.answers().length).toBe(1);
    await apri();
    expect(el().querySelector('h1')!.textContent).toContain(
      'Sessione interrotta',
    );
    drill.total.set(1);
    await fixture.whenStable();
    expect(el().querySelector('h1')!.textContent).toContain(
      'Sessione completata',
    );
  });
});
