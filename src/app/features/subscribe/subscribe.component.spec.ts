import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  computed,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReplaySubject, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DiscountsValidation,
  MySubscription,
  PaymentInfo,
  SubscriptionPlans,
  User,
} from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { SubscribeComponent } from './subscribe.component';

const API = environment.API_URL;

const TIERS = [
  { tier: 'SQUALO' as const, label: 'Squalo', priceEur: 79 },
];

const userOf = (over: Partial<User> = {}): User => ({
  id: 'u1',
  email: 'tizio@example.com',
  nickname: 'Tizio',
  role: 'USER',
  verified: true,
  points: 100_000,
  ...over,
});

/**
 * ⚠️ `plans()` è la risposta PUBBLICA, e non porta i parametri dei punti: è la
 * stessa asimmetria che tiene il tasso di conversione fuori dall'HTML
 * prerenderizzato di /abbonati (art. 9 DL 87/2018). Se un giorno comparisse
 * qui, il test del ramo anonimo più sotto diventerebbe rosso.
 */
const plans = (): SubscriptionPlans => ({ tiers: TIERS, durationDays: 30 });

const paymentInfo = (): PaymentInfo => ({
  tiers: TIERS,
  receivers: { paypal: 'pay@bff.it', skrill: 'skr@bff.it' },
  durationDays: 30,
  punti: { tasso: 1000, passo: 1000 },
});

const mySub = (over: Partial<MySubscription> = {}): MySubscription => ({
  role: 'USER',
  tier: null,
  subscriptionExpiresAt: null,
  pendingRequest: null,
  ...over,
});

const validazione = (
  over: Partial<DiscountsValidation> = {},
): DiscountsValidation => ({
  valid: true,
  codes: [],
  listPriceEur: 79,
  discountedPriceEur: 79,
  message: 'Buoni applicati.',
  punti: {
    saldo: 100_000,
    tasso: 1000,
    passo: 1000,
    prezzoInPunti: 79_000,
    massimo: 79_000,
  },
  ...over,
});

const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
const text = (f: ComponentFixture<unknown>): string =>
  (el(f).textContent ?? '').replace(/\s+/g, ' ').trim();
const label = (n: Element | null | undefined): string =>
  (n?.textContent ?? '').replace(/\s+/g, ' ').trim();
const button = (
  f: ComponentFixture<unknown>,
  needle: string,
): HTMLButtonElement | undefined =>
  Array.from(el(f).querySelectorAll('button')).find((b) =>
    label(b).includes(needle),
  );

interface Ctx {
  fixture: ComponentFixture<SubscribeComponent>;
  http: HttpTestingController;
}

describe('SubscribeComponent', () => {
  let http: HttpTestingController | null = null;
  let accettazioni = 0;
  beforeEach(() => (accettazioni = 0));

  /**
   * Monta la pagina. Il costruttore chiama SEMPRE `plans()` (le card devono
   * comparire senza aspettare la sessione) e, solo a sessione pronta e attiva,
   * il `forkJoin` con payment-info / me / my-vouchers.
   */
  async function setup(
    opts: {
      user?: User | null;
      ready?: boolean;
      me?: Partial<MySubscription>;
      daAccettare?: boolean;
      /** `payment-info` non risponde: niente indirizzo a cui pagare. */
      senzaDati?: boolean;
      /** Le prossime date in sala. */
      date?: string[];
    } = {},
  ): Promise<Ctx> {
    const user = signal<User | null>(opts.user ?? null);
    const ready$ = new ReplaySubject<void>(1);
    const daAccettare = signal(opts.daAccettare ?? false);
    const auth = {
      condizioniDaAccettare: daAccettare.asReadonly(),
      accettaCondizioni: () => {
        accettazioni += 1;
        daAccettare.set(false);
        return of(undefined);
      },
      user,
      ready: signal(true),
      ready$,
      isAuthenticated: computed(() => user() !== null),
      points: computed(() => user()?.points ?? 0),
      loadMe: () => new ReplaySubject<User>(1),
    };

    await TestBed.configureTestingModule({
      imports: [SubscribeComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SubscribeComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await fixture.whenStable();

    http
      .expectOne(`${API}/subscriptions/plans`)
      .flush({ ...plans(), lezioni: 110 });
    http
      .expectOne(`${API}/live/prossima`)
      .flush({ prossima: null, date: opts.date ?? [] });
    if (opts.ready !== false) ready$.next();
    await fixture.whenStable();

    if (opts.senzaDati) {
      http
        .expectOne(`${API}/subscriptions/payment-info`)
        .flush(null, { status: 503, statusText: 'x' });
      // `forkJoin` annulla le altre due.
      http.match(() => true);
      await fixture.whenStable();
    } else if (user() !== null && opts.ready !== false) {
      http.expectOne(`${API}/subscriptions/payment-info`).flush(paymentInfo());
      http.expectOne(`${API}/subscriptions/me`).flush(mySub(opts.me));
      http.expectOne(`${API}/shop/my-vouchers`).flush([]);
      await fixture.whenStable();
    }
    return { fixture, http };
  }

  /** Apre il pannello e serve l'anteprima prezzo che ne consegue. */
  async function scegli(
    ctx: Ctx,
    over: Partial<DiscountsValidation> = {},
  ): Promise<void> {
    button(ctx.fixture, 'Abbonati')!.click();
    await ctx.fixture.whenStable();
    ctx.http
      .expectOne(`${API}/subscriptions/validate-discounts`)
      .flush(validazione(over));
    await ctx.fixture.whenStable();
  }

  afterEach(() => {
    http?.verify();
    http = null;
  });

  // ── Il vincolo legale ─────────────────────────────────────────────────────

  /**
   * ⚠️ Vincolo **legale**, non estetico (art. 9 DL 87/2018). /abbonati è
   * pubblica e PRERENDERIZZATA: tutto ciò che sta fuori dal ramo autenticato
   * finisce nell'HTML indicizzabile, e un tasso di conversione punti↔euro lì
   * dentro è un incentivo — la stessa regola per cui /negozio tiene i prezzi in
   * punti dietro il login e /affiliazioni non promette numeri.
   *
   * La seconda guardia è in `scripts/check-prerender-content.mjs`, che apre
   * l'artefatto vero. Questa qui è la prima: se il blocco dei punti risalisse
   * fuori dal pannello, questo test è rosso prima del build.
   */
  it('anonimo: nessun punto, nessun tasso, nessuna cifra in punti', async () => {
    const ctx = await setup({ user: null });
    const testo = text(ctx.fixture);
    expect(testo).not.toContain('punti');
    expect(testo).not.toContain('Punti');
    expect(el(ctx.fixture).querySelector('.subscribe__points')).toBeNull();
    // I prezzi in euro invece ci sono e ci devono essere: sono pubblici.
    expect(testo).toContain('79');
  });

  it('risponde ai dubbi: confronto col numero vero, date, recesso e limite', async () => {
    const { fixture } = await setup({ date: ['2030-01-10T20:45:00.000Z'] });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.confronto')!.textContent).toContain('oltre 110');
    expect(el.querySelectorAll('.subscribe__date .riga').length).toBe(1);
    expect(el.querySelector('.subscribe__date')!.textContent).toContain('10 gennaio');
    const testo = el.textContent!;
    for (const t of ['14 giorni', '10 in 24 ore', 'nessun addebito automatico'])
      expect(testo).toContain(t);
  });

  it("loggato: il selettore dei punti vive solo dentro il pannello", async () => {
    const ctx = await setup({ user: userOf() });
    // Prima di scegliere un piano il pannello non esiste, e i punti nemmeno.
    expect(el(ctx.fixture).querySelector('.subscribe__points')).toBeNull();

    await scegli(ctx);
    expect(el(ctx.fixture).querySelector('.subscribe__points')).not.toBeNull();
  });

  // ── Un abbonamento solo ───────────────────────────────────────────────────

  it('si vende un piano solo, anche se il server ne elencasse ancora due', async () => {
    const ctx = await setup({ user: null });
    expect(el(ctx.fixture).querySelectorAll('.subscribe__tier').length).toBe(1);
    expect(text(ctx.fixture)).not.toContain('Pesce Rosso');
  });

  it('chi è ancora Pesce Rosso legge il nome del suo piano e cosa cambia', async () => {
    const ctx = await setup({
      user: userOf({ role: 'PESCE_ROSSO' }),
      me: { role: 'PESCE_ROSSO', tier: 'PESCE_ROSSO' },
    });
    expect(text(ctx.fixture)).toContain('Sei abbonato Pesce Rosso');
    expect(text(ctx.fixture)).toContain('Dal rinnovo hai anche');
  });

  it('⚠️ senza le condizioni accettate la richiesta non parte; accettandole sì', async () => {
    const ctx = await setup({ user: userOf(), daAccettare: true });
    await scegli(ctx);
    const casella = el(ctx.fixture).querySelector<HTMLInputElement>(
      'app-condizioni-check input',
    )!;
    // Mai spuntata in partenza: dev'essere una scelta.
    expect(casella.checked).toBe(false);
    expect(button(ctx.fixture, 'Blocca il prezzo')!.disabled).toBe(true);

    casella.click();
    await ctx.fixture.whenStable();
    button(ctx.fixture, 'Blocca il prezzo')!.click();
    await ctx.fixture.whenStable();
    expect(accettazioni).toBe(1);
    ctx.http
      .expectOne(`${API}/subscriptions/request`)
      .flush({ id: 'r1', status: 'pending', tierLabel: 'Squalo' });
    await ctx.fixture.whenStable();
    ctx.http.expectOne(`${API}/shop/my-vouchers`).flush([]);
    await ctx.fixture.whenStable();
  });

  it('chi le ha già accettate non vede la casella', async () => {
    const ctx = await setup({ user: userOf() });
    await scegli(ctx);
    expect(el(ctx.fixture).querySelector('app-condizioni-check input')).toBeNull();
  });

  // ── Il conto ──────────────────────────────────────────────────────────────

  it('lo scatto vale 1 € e il dovuto scende di conseguenza', async () => {
    const ctx = await setup({ user: userOf() });
    await scegli(ctx);

    const piu = el(ctx.fixture).querySelector<HTMLButtonElement>(
      'button[aria-label="Usa più punti"]',
    )!;
    piu.click();
    piu.click();
    await ctx.fixture.whenStable();

    const valore = label(el(ctx.fixture).querySelector('.subscribe__points-value'));
    // ⚠️ "2000" senza punto: `Intl.NumberFormat('it-IT')` non raggruppa i numeri
    // di quattro cifre. È lo stesso formattatore del gettone in header, e va
    // lasciato tale — la coerenza vale più di un separatore in più.
    expect(valore).toContain('2.000 pt');
    // Euro nella grammatica di denaro.ts: «−2 €», «77 €» (NBSP prima di «€»)
    expect(valore).toMatch(/−2\s€/);
    expect(text(ctx.fixture)).toMatch(/77\s€/);
  });

  it('«usa il massimo» si ferma al saldo, non al prezzo', async () => {
    const ctx = await setup({ user: userOf({ points: 40_000 }) });
    await scegli(ctx, {
      punti: {
        saldo: 40_000,
        tasso: 1000,
        passo: 1000,
        prezzoInPunti: 79_000,
        massimo: 40_000,
      },
    });
    button(ctx.fixture, 'Usa il massimo')!.click();
    await ctx.fixture.whenStable();
    expect(text(ctx.fixture)).toMatch(/39\s€/);
  });

  it('⚠️ con un saldo non tondo propone una cifra che il server accetta', async () => {
    const ctx = await setup({ user: userOf({ points: 20_500 }) });
    const punti = {
      saldo: 20_500,
      tasso: 1000,
      passo: 1000,
      prezzoInPunti: 79_000,
      massimo: 20_000,
    };
    await scegli(ctx, { punti });
    button(ctx.fixture, 'Usa il massimo')!.click();
    await ctx.fixture.whenStable();
    expect(text(ctx.fixture)).toMatch(/59\s€/);
    button(ctx.fixture, 'Blocca il prezzo')!.click();
    const req = ctx.http.expectOne(`${API}/subscriptions/request`);
    expect(req.request.body.pointsSpent).toBe(20_000);
    req.flush({}, { status: 500, statusText: 'x' });
  });

  it('sotto i 1.000 punti il selettore non compare', async () => {
    const ctx = await setup({ user: userOf({ points: 999 }) });
    await scegli(ctx, {
      punti: {
        saldo: 999,
        tasso: 1000,
        passo: 1000,
        prezzoInPunti: 79_000,
        massimo: 0,
      },
    });
    expect(el(ctx.fixture).querySelector('.subscribe__points')).toBeNull();
  });

  it('⚠️ senza sconto il prezzo non è barrato', async () => {
    const ctx = await setup({ user: userOf() });
    await scegli(ctx);
    expect(el(ctx.fixture).querySelector('.subscribe__steps s')).toBeNull();
  });

  it('⚠️ se lo stato non arriva lo dice, e si può riprovare', async () => {
    const ctx = await setup({ user: userOf(), senzaDati: true });
    expect(text(ctx.fixture)).toContain('Non riusciamo a leggere');
    button(ctx.fixture, 'Riprova')!.click();
    ctx.http.expectOne(`${API}/subscriptions/payment-info`).flush(paymentInfo());
    ctx.http.expectOne(`${API}/subscriptions/me`).flush(mySub());
    ctx.http.expectOne(`${API}/shop/my-vouchers`).flush([]);
    await ctx.fixture.whenStable();
    expect(text(ctx.fixture)).not.toContain('Non riusciamo a leggere');
  });

  /**
   * ⚠️ Il ramo omaggio del template si apre su `effectivePrice() === 0`: senza
   * i punti dentro quel conto, un abbonamento coperto interamente dai punti
   * continuerebbe a dire «Invia 79 € via PayPal» e a chiedere un riferimento di
   * pagamento che non esiste.
   */
  it('punti che coprono tutto: niente da pagare e niente campi di pagamento', async () => {
    const ctx = await setup({ user: userOf({ points: 200_000 }) });
    await scegli(ctx, {
      punti: {
        saldo: 200_000,
        tasso: 1000,
        passo: 1000,
        prezzoInPunti: 79_000,
        massimo: 79_000,
      },
    });
    button(ctx.fixture, 'Usa il massimo')!.click();
    await ctx.fixture.whenStable();

    expect(text(ctx.fixture)).toContain('niente da pagare');
    expect(
      el(ctx.fixture).querySelector('input[value="paypal"]'),
    ).toBeNull();
  });

  /**
   * ⚠️ Togliendo un buono il prezzo SALE, quindi il tetto dei punti scende: un
   * valore rimasto sopra passerebbe il client e prenderebbe un 400 all'invio,
   * cioè DOPO che l'utente ha già pagato fuori sito.
   */
  it('il valore dei punti si ri-clampa quando il prezzo cambia', async () => {
    const ctx = await setup({ user: userOf({ points: 200_000 }) });
    await scegli(ctx, {
      punti: {
        saldo: 200_000,
        tasso: 1000,
        passo: 1000,
        prezzoInPunti: 79_000,
        massimo: 79_000,
      },
    });
    button(ctx.fixture, 'Usa il massimo')!.click();
    await ctx.fixture.whenStable();
    expect(label(el(ctx.fixture).querySelector('.subscribe__points-value'))).toContain(
      '79.000',
    );

    // Arriva un buono che dimezza il prezzo: il tetto scende a 39.500.
    ctx.fixture.componentInstance['addCode']('MENO50');
    await ctx.fixture.whenStable();
    ctx.http.expectOne(`${API}/subscriptions/validate-discounts`).flush(
      validazione({
        codes: [{ code: 'MENO50', kind: 'PERCENT', value: 50 }],
        discountedPriceEur: 39.5,
        punti: {
          saldo: 200_000,
          tasso: 1000,
          passo: 1000,
          prezzoInPunti: 39_500,
          massimo: 39_500,
        },
      }),
    );
    await ctx.fixture.whenStable();

    const valore = label(el(ctx.fixture).querySelector('.subscribe__points-value'));
    expect(valore).toContain('39.500');
    expect(text(ctx.fixture)).toContain('niente da pagare');
  });

  // ── L'invio ───────────────────────────────────────────────────────────────

  it('invia i punti scelti e ricarica il saldo', async () => {
    const ctx = await setup({ user: userOf() });
    await scegli(ctx);
    button(ctx.fixture, 'Usa il massimo')!.click();
    await ctx.fixture.whenStable();

    button(ctx.fixture, 'Invia la richiesta')!.click();
    await ctx.fixture.whenStable();

    const req = ctx.http.expectOne(`${API}/subscriptions/request`);
    expect(req.request.body.pointsSpent).toBe(79_000);
    req.flush({
      id: 'r1',
      status: 'pending',
      tierLabel: 'Squalo',
      pointsSpent: 79_000,
    });
    await ctx.fixture.whenStable();
    // I buoni applicati sono ora riservati: la pagina li ricarica.
    ctx.http.expectOne(`${API}/shop/my-vouchers`).flush([]);
    await ctx.fixture.whenStable();
  });

  /**
   * ⚠️ Un `pointsSpent: 0` inviato SEMPRE farebbe fallire l'intera chiamata
   * (400 da `forbidNonWhitelisted`) contro un backend più vecchio, portandosi
   * dietro anche il flusso dei buoni che con i punti non c'entra.
   */
  it('senza punti il campo non viene inviato affatto', async () => {
    const ctx = await setup({ user: userOf() });
    await scegli(ctx);

    button(ctx.fixture, 'Blocca il prezzo')!.click();
    await ctx.fixture.whenStable();

    const req = ctx.http.expectOne(`${API}/subscriptions/request`);
    expect('pointsSpent' in req.request.body).toBe(false);
    req.flush({
      id: 'r1',
      status: 'pending',
      tierLabel: 'Squalo',
      pointsSpent: 0,
    });
    await ctx.fixture.whenStable();
    ctx.http.expectOne(`${API}/shop/my-vouchers`).flush([]);
    await ctx.fixture.whenStable();
  });

  it('la richiesta in attesa dice che i punti tornano indietro', async () => {
    const ctx = await setup({ user: userOf() });
    ctx.fixture.componentInstance['me'].set(
      mySub({
        pendingRequest: {
          id: 'r1',
          userId: 'u1',
          userEmail: 'tizio@example.com',
          tier: 'SQUALO',
          tierLabel: 'Squalo',
          paymentMethod: 'paypal',
          status: 'pending',
          pointsSpent: 25_000,
          pointsDiscountEur: 25,
        },
      }),
    );
    await ctx.fixture.whenStable();
    const testo = text(ctx.fixture);
    expect(testo).toContain('25.000 punti');
    expect(testo).toContain('tornano nel saldo');
  });

  // ── Prima la richiesta, poi il pagamento ──────────────────────────────────

  const DA_PAGARE = {
    id: 'r1',
    userId: 'u1',
    userEmail: 'tizio@example.com',
    tier: 'SQUALO' as const,
    tierLabel: 'Squalo',
    paymentMethod: 'skrill' as const,
    status: 'pending' as const,
    pointsSpent: 0,
    discountedPriceEur: 59.25,
    codice: 'ABB-7K2MQP',
    attesaPagamento: true,
    pagamento: {
      importoEur: 59.25,
      metodo: 'skrill' as const,
      destinatario: 'scuola@example.com',
      causale: 'ABB-7K2MQP',
      entroIl: '2030-01-10T10:00:00.000Z',
    },
  };

  it('bloccato il prezzo, la pagina mostra importo, indirizzo e causale da copiare', async () => {
    const ctx = await setup({ user: userOf() });
    await scegli(ctx);
    button(ctx.fixture, 'Blocca il prezzo')!.click();
    await ctx.fixture.whenStable();
    const req = ctx.http.expectOne(`${API}/subscriptions/request`);
    expect(req.request.body.bloccaPrezzo).toBe(true);
    req.flush(DA_PAGARE);
    await ctx.fixture.whenStable();
    ctx.http.expectOne(`${API}/shop/my-vouchers`).flush([]);
    await ctx.fixture.whenStable();

    const scheda = el(ctx.fixture).querySelector('app-pagamento')!;
    expect(scheda.textContent).toMatch(/59,25\s€/);
    expect(scheda.textContent).toContain('scuola@example.com');
    expect(scheda.textContent).toContain('ABB-7K2MQP');
    expect(scheda.querySelectorAll('.pagamento__riga button').length).toBe(3);

    button(ctx.fixture, 'Ho pagato')!.click();
    ctx.http.expectOne(`${API}/subscriptions/pagato`).flush({
      ...DA_PAGARE,
      attesaPagamento: false,
      pagamento: null,
      pagamentoDichiaratoAt: '2030-01-04T10:00:00.000Z',
    });
    await ctx.fixture.whenStable();
    expect(text(ctx.fixture)).toContain('Richiesta ricevuta');
    expect(el(ctx.fixture).querySelector('app-pagamento')).toBeNull();
    expect(text(ctx.fixture)).toContain('Skrill');
  });

  it('⚠️ il ritiro chiede conferma e ferma chi ha già pagato', async () => {
    const ctx = await setup({ user: userOf(), me: { pendingRequest: DA_PAGARE } });
    button(ctx.fixture, 'Ritira la richiesta')!.click();
    await ctx.fixture.whenStable();
    ctx.http.expectNone(`${API}/subscriptions/withdraw`);
    expect(text(ctx.fixture)).toContain('Hai già pagato?');
    button(ctx.fixture, 'Tienila')!.click();
    await ctx.fixture.whenStable();
    expect(button(ctx.fixture, 'Ritira lo stesso')).toBeFalsy();
  });

  it('chi è abbonato legge fin dove arriva rinnovando', async () => {
    const ctx = await setup({
      user: userOf({ role: 'SQUALO' }),
      me: {
        role: 'SQUALO',
        tier: 'SQUALO',
        subscriptionExpiresAt: '2099-12-31T12:00:00.000Z',
      },
    });
    // Nelle prove il DatePipe segue la lingua predefinita (inglese).
    expect(text(ctx.fixture)).toMatch(/30 (gennaio|January)/);
    expect(button(ctx.fixture, 'Rinnova')).toBeTruthy();
  });
});
