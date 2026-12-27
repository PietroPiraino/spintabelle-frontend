import { formattaEur } from '../admin/denaro';
import { metodoPagamentoLabel } from '../admin/metodo-pagamento';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { forkJoin, switchMap, take } from 'rxjs';
import {
  DiscountsValidation,
  MySubscription,
  MyVoucher,
  PaymentInfo,
  PaymentMethod,
  SubscriptionRequest,
  SubscriptionTier,
} from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { LiveService } from '../../core/services/live.service';
import { SeoService } from '../../core/services/seo.service';
import { ShopService } from '../../core/services/shop.service';
import { SubscriptionsService } from '../../core/services/subscriptions.service';
import { SOCIAL_LINKS } from '../../core/social-links';
import { apiErrorMessage } from '../../core/utils/http-error';
import { quandoEsteso } from '../../shared/live/stato-sessione';
import { CondizioniCheckComponent } from '../../shared/ui/condizioni/condizioni-check.component';
import { PagamentoComponent } from '../../shared/ui/pagamento/pagamento.component';
import {
  SubscribeModelComponent,
  SubscribeModelSpec,
} from './subscribe-model/subscribe-model.component';

/** Cosa comprende l'abbonamento. */
const VANTAGGI: readonly string[] = [
  '2 lezioni dal vivo a settimana: una di teoria e una di review',
  'Tutto l’archivio video, low e high stakes',
  'I materiali della sezione Docs riservati agli abbonati',
  'I canali Discord riservati agli abbonati',
];

/**
 * ⚠️ Una sorgente sola per il testo a schermo e per i dati strutturati. Limiti e
 * recesso ripetono i punti 4 e 5 delle condizioni d'uso: se cambiano là, vanno
 * cambiati qui.
 */
const FAQ: readonly { q: string; a: string }[] = [
  {
    q: 'Posso provare prima di pagare?',
    a: 'Sì. Con l’account gratuito hai le tabelle preflop, l’allenamento e il Replayer, e guardi alcune lezioni dei coach. Non serve inserire alcun metodo di pagamento.',
  },
  {
    q: 'Si rinnova da solo?',
    a: 'No. L’abbonamento dura 30 giorni e alla scadenza si ferma: nessun addebito automatico. Se rinnovi prima, i giorni nuovi si sommano a quelli che ti restano.',
  },
  {
    q: 'Posso ripensarci?',
    a: 'Sì, entro 14 giorni dalla richiesta e senza spiegare il motivo: basta scriverci. Se nel frattempo l’hai usato, tratteniamo la parte dei giorni goduti e ti restituiamo il resto, con lo stesso mezzo con cui hai pagato.',
  },
  {
    q: 'C’è un limite alle lezioni che posso guardare?',
    a: 'L’archivio è tutto aperto, ma le lezioni nuove si aprono fino a 10 in 24 ore e 40 in 30 giorni: serve a proteggerlo da chi lo copia. Rivedere una lezione già aperta non conta.',
  },
  {
    q: 'Da dove comincio?',
    a: 'Dalle lezioni della categoria «Fondamentali» e dalla prima lezione dal vivo in calendario. Le tabelle e l’allenamento servono a fissare quello che hai visto.',
  },
  {
    q: 'Cosa succede quando scade?',
    a: 'Si chiudono le lezioni, le live e i materiali per gli abbonati. L’account resta, con le tabelle, l’allenamento e tutti i tuoi risultati, e puoi tornare quando vuoi.',
  },
];

@Component({
  selector: 'app-subscribe',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    DatePipe,
    SubscribeModelComponent,
    CondizioniCheckComponent,
    PagamentoComponent,
  ],
  templateUrl: './subscribe.component.html',
  styleUrl: './subscribe.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscribeComponent {
  private readonly subs = inject(SubscriptionsService);
  private readonly shop = inject(ShopService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly live = inject(LiveService);
  private readonly seo = inject(SeoService);

  private readonly lezioni = signal<number | null>(null);

  /** Sessione attiva: guida la UI (form d'acquisto vs CTA login). */
  protected readonly isAuth = this.auth.isAuthenticated;

  protected readonly vantaggi = VANTAGGI;

  /** L'unico abbonamento in vendita (`TIER_IN_VENDITA` nel backend). */
  protected readonly piano: SubscriptionTier = 'SQUALO';

  /** Mascotte 3D (modello statico CC-BY da public/models). */
  protected readonly modello: SubscribeModelSpec = {
    url: '/models/shark.glb',
    alt: 'Squalo, la mascotte dell’abbonamento',
    accent: 0x39a0c8,
    baseRotation: [-0.12, -1.25, 0],
  };

  /** Casella delle condizioni d'uso, per chi non le ha ancora accettate. */
  protected readonly condizioni = signal(false);
  protected readonly mancanoCondizioni = computed(
    () => this.auth.condizioniDaAccettare() && !this.condizioni(),
  );

  protected readonly info = signal<PaymentInfo | null>(null);
  protected readonly me = signal<MySubscription | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  private readonly injector = inject(Injector);

  /** L'h2 del pannello di pagamento: è il bersaglio del focus (vedi `vaiAlPagamento`). */
  private readonly testaPagamento = viewChild<ElementRef<HTMLElement>>('testaPagamento');

  protected readonly selectedTier = signal<SubscriptionTier | null>(null);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly withdrawing = signal(false);

  // ── Buoni sconto cumulabili ──
  /** Codici attualmente applicati (normalizzati MAIUSCOLO). */
  protected readonly appliedCodes = signal<string[]>([]);
  /** Ultima validazione cumulata andata a buon fine (prezzo + buoni validati). */
  protected readonly discounts = signal<DiscountsValidation | null>(null);
  /** Buoni posseduti dall'utente (per il selettore "Aggiungi"). */
  protected readonly ownedVouchers = signal<MyVoucher[]>([]);
  protected readonly applying = signal(false);
  protected readonly discountError = signal<string | null>(null);
  /** Contatore delle validazioni in volo: vince solo l'ultima partita. */
  private discountSeq = 0;
  /** Input libero per digitare un codice promo. */
  protected readonly discountControl = new FormControl<string>('', {
    nonNullable: true,
  });

  /** Buoni disponibili non ancora applicati: chips "Aggiungi". */
  protected readonly pickableVouchers = computed(() => {
    const applied = this.appliedCodes();
    return this.ownedVouchers().filter(
      (v) => v.status === 'available' && !applied.includes(v.code),
    );
  });

  // ── Punti BFF ──
  /**
   * Punti che l'utente ha deciso di usare. ⚠️ Cambiando piano o togliendo un
   * buono il prezzo si alza e questo valore può finire fuori regola: viene
   * ri-clampato a ogni cambio (`clampPunti`), altrimenti l'invio prenderebbe un
   * 400 DOPO che l'utente ha già pagato fuori sito.
   */
  protected readonly pointsToSpend = signal(0);

  /** Saldo punti dell'utente: il server lo riconferma sull'anteprima. */
  protected readonly pointsBalance = computed(
    () => this.discounts()?.punti?.saldo ?? this.auth.points(),
  );

  /** Taglio dello scatto (arriva dal server, default prudente). */
  protected readonly pointsStep = computed(
    () => this.discounts()?.punti?.passo ?? this.info()?.punti?.passo ?? 1000,
  );

  private readonly pointsRate = computed(
    () => this.discounts()?.punti?.tasso ?? this.info()?.punti?.tasso ?? 1000,
  );

  /**
   * Il prezzo dopo i buoni, espresso in punti. Tutto il conto locale sta su
   * INTERI: sottrarre euro da euro rimetterebbe in gioco l'errore in virgola
   * mobile proprio sul caso che i punti servono a chiudere (un buono del 41%
   * su 55 € dà 32,45 €, e `32.45 * 1000` non fa 32450).
   */
  private readonly priceInPoints = computed(() => {
    const d = this.discounts();
    if (d?.punti) return d.punti.prezzoInPunti;
    const eur = this.selectedPrice();
    return eur == null ? 0 : Math.round(eur * this.pointsRate());
  });

  /**
   * Tetto del selettore e valore di «usa il massimo»: il prezzo intero se il
   * saldo lo copre, altrimenti il saldo arrotondato in giù allo scatto.
   * ⚠️ Gemello di `puntiMassimi` nel backend, che rifiuta ogni altro valore.
   */
  protected readonly maxPoints = computed(() => {
    const prezzo = this.priceInPoints();
    const saldo = this.pointsBalance();
    if (saldo >= prezzo) return Math.max(0, prezzo);
    const passo = this.pointsStep();
    return Math.max(0, Math.floor(saldo / passo) * passo);
  });

  /** Euro coperti dai punti scelti. */
  protected readonly pointsDiscountEur = computed(
    () => Math.round((this.pointsToSpend() / this.pointsRate()) * 100) / 100,
  );

  protected readonly canUsePoints = computed(() => this.maxPoints() > 0);

  protected readonly method = new FormControl<PaymentMethod>('paypal', {
    nonNullable: true,
  });
  private readonly methodSig = toSignal(this.method.valueChanges, {
    initialValue: this.method.value,
  });
  protected readonly methodLabel = computed(() =>
    this.methodSig() === 'skrill' ? 'Skrill' : 'PayPal',
  );

  protected readonly pending = computed(
    () => this.me()?.pendingRequest ?? null,
  );

  protected readonly selectedPrice = computed(() => {
    const tier = this.selectedTier();
    const info = this.info();
    if (!tier || !info) return null;
    return info.tiers.find((t) => t.tier === tier)?.priceEur ?? null;
  });

  /** Prezzo dopo i soli buoni (i punti non sono uno sconto: sono un pagamento). */
  protected readonly priceAfterVouchers = computed(() => {
    const d = this.discounts();
    return d?.discountedPriceEur ?? this.selectedPrice();
  });

  /**
   * Quanto c'è davvero da pagare: dopo i buoni E dopo i punti.
   * ⚠️ I punti DEVONO entrare qui: il ramo «omaggio» del template si apre su
   * `=== 0`, e senza questa sottrazione un abbonamento coperto interamente dai
   * punti continuerebbe a dire «Invia 79 € via PayPal».
   */
  protected readonly effectivePrice = computed(() => {
    const dopoBuoni = this.priceAfterVouchers();
    if (dopoBuoni == null) return null;
    const punti = this.pointsToSpend();
    if (punti <= 0) return dopoBuoni;
    // Sottrazione su interi, poi ritorno in euro: vedi `priceInPoints`.
    const resto = Math.max(0, this.priceInPoints() - punti);
    return Math.round((resto / this.pointsRate()) * 100) / 100;
  });

  /** Il prezzo pieno si barra solo se quello da pagare è davvero un altro. */
  protected readonly scontato = computed(
    () => this.effectivePrice() !== this.selectedPrice(),
  );

  /** Lo stato dell'abbonamento non è arrivato. */
  protected readonly erroreDati = signal(false);

  /** Fin dove si arriva rinnovando adesso; `null` per chi non è abbonato. */
  protected readonly rinnovo = computed(() => {
    const m = this.me();
    const fine = m?.tier ? m.subscriptionExpiresAt : null;
    if (!fine || new Date(fine) <= new Date()) return null;
    const d = new Date(fine);
    d.setDate(d.getDate() + (this.info()?.durationDays ?? 30));
    return d;
  });

  /** «Ritira la richiesta» chiede conferma: qualcuno ha già pagato. */
  protected readonly confermaRitiro = signal(false);
  protected readonly metodo = (r: SubscriptionRequest) =>
    metodoPagamentoLabel(r.paymentMethod);

  private readonly schedaPagamento = viewChild(PagamentoComponent);
  private readonly testaRicevuta =
    viewChild<ElementRef<HTMLElement>>('testaRicevuta');

  protected readonly faq = FAQ;
  protected readonly discord = SOCIAL_LINKS.discord;

  protected readonly confronto = computed(() => {
    const n = this.lezioni();
    return [
      { cosa: 'Tabelle preflop', gratis: 'Tutte', abbonato: 'Tutte' },
      { cosa: 'Allenamento preflop', gratis: 'Sì', abbonato: 'Sì' },
      { cosa: 'Replayer delle tue mani', gratis: 'Sì', abbonato: 'Sì, con più spazio' },
      {
        cosa: 'Lezioni video',
        gratis: 'Alcune',
        abbonato: n ? `Tutte, oltre ${n}` : 'Tutte',
      },
      { cosa: 'Lezioni dal vivo', gratis: '', abbonato: '2 a settimana' },
      { cosa: 'Materiali da scaricare', gratis: 'Solo i gratuiti', abbonato: 'Tutti' },
      { cosa: 'Canali Discord riservati', gratis: '', abbonato: 'Sì' },
    ];
  });

  /** Le prossime tre date in sala; `null` finché non si sa. */
  protected readonly date = signal<string[] | null>(null);
  protected readonly quando = (iso: string) => {
    const t = quandoEsteso(iso, Date.now());
    return t.charAt(0).toUpperCase() + t.slice(1);
  };

  constructor() {
    this.load();
    afterNextRender(() =>
      this.live.prossima().subscribe({
        next: (r) => this.date.set(r.date ?? []),
        error: () => this.date.set([]),
      }),
    );
    this.seo.setJsonLd('ld-abbonati-faq', {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
    inject(DestroyRef).onDestroy(() => this.seo.removeJsonLd('ld-abbonati-faq'));
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);

    // Card pubbliche SUBITO: i prezzi non aspettano la sessione (niente attesa
    // cold-start). `info` viene popolato con receivers vuoti finché non si è
    // loggati — il pannello di pagamento (che li usa) è raggiungibile solo da
    // utenti autenticati.
    this.subs.plans().subscribe({
      next: (plans) => {
        this.lezioni.set(plans.lezioni ?? null);
        if (!this.me()) {
          this.info.set({ ...plans, receivers: { paypal: '', skrill: '' } });
        }
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.loadError.set(
          apiErrorMessage(err, 'Caricamento della pagina non riuscito.'),
        );
      },
    });

    // Stato account + receivers reali + buoni posseduti solo quando la sessione
    // è pronta e attiva.
    this.auth.ready$.pipe(take(1)).subscribe(() => this.caricaDatiPersonali());
  }

  /**
   * Stato dell'abbonamento, tasso dei punti e buoni. ⚠️ Un errore si dice:
   * ignorandolo, chi ha una richiesta aperta vede «Abbonati».
   */
  protected caricaDatiPersonali(): void {
    if (!this.auth.isAuthenticated()) return;
    this.erroreDati.set(false);
    forkJoin({
      info: this.subs.paymentInfo(),
      me: this.subs.mySubscription(),
      vouchers: this.shop.myVouchers(),
    }).subscribe({
      next: ({ info, me, vouchers }) => {
        this.info.set(info);
        this.me.set(me);
        this.ownedVouchers.set(vouchers);
      },
      error: () => this.erroreDati.set(true),
    });
  }

  /** Gli euro nella grammatica di tutto il sito (`denaro.ts`): «125 €». */
  protected eur(n: number | null | undefined): string {
    return n == null ? '' : formattaEur(n);
  }

  protected priceFor(tier: SubscriptionTier): number | null {
    return this.info()?.tiers.find((t) => t.tier === tier)?.priceEur ?? null;
  }

  /**
   * Perché questo utente non può abbonarsi, o null se può.
   *
   * ⚠️ Il server rifiuta con un 409 chi ha già accesso pieno senza aver
   * comprato niente (admin, coach, giocatori in staking). Senza questa riga la
   * pagina offriva loro «Scegli Squalo», il pannello di pagamento e le
   * istruzioni PayPal: il rifiuto sarebbe arrivato DOPO che l'utente ha pagato
   * fuori sito, che è l'unico momento in cui non si può più rimediare.
   * ⚠️ Vive nel ramo autenticato (`me()` è null per un anonimo), quindi non
   * raggiunge mai l'HTML prerenderizzato di questa pagina, che è pubblica.
   */
  protected readonly bloccoAbbonamento = computed(() => {
    const role = this.me()?.role;
    if (role === 'ADMIN')
      return 'Come amministratore hai già accesso a tutto: non serve un abbonamento.';
    if (role === 'COACH')
      return 'Come coach hai già accesso completo ai contenuti: non serve un abbonamento.';
    if (role === 'STAKATO')
      return 'Sei in staking con la scuola: hai già accesso completo e senza scadenza, non serve un abbonamento.';
    return null;
  });

  /** ⚠️ Non dal listino: chi ha ancora Pesce Rosso lì non lo troverebbe. */
  protected labelFor(tier: SubscriptionTier): string {
    return tier === 'SQUALO' ? 'Squalo' : 'Pesce Rosso';
  }

  protected choose(tier: SubscriptionTier): void {
    // Si va al pannello, che nasce sotto la card.
    if (this.auth.isAuthenticated()) this.vaiAlPagamento();

    // Anonimo: per abbonarsi serve un account → al login, poi ritorno qui.
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], {
        queryParams: { redirect: '/abbonati' },
      });
      return;
    }
    this.selectedTier.set(tier);
    this.submitError.set(null);
    // i buoni sono validati per uno specifico tier: cambiando piano si azzerano
    this.clearDiscounts();
    // Cambiando piano cambia il prezzo, quindi cambia il tetto dei punti: il
    // valore scelto sul piano precedente sarebbe fuori regola e prenderebbe un
    // 400 all'invio, cioè dopo il pagamento off-site.
    this.pointsToSpend.set(0);
    // Il prezzo del piano nuovo va chiesto al server anche senza buoni: è da lì
    // che arrivano saldo e tetto dei punti.
    this.revalidate();
  }

  /**
   * Porta al pannello di pagamento, che nasce SOTTO la card.
   *
   * ⚠️ Non è una comodità: sul telefono il pannello nasce sotto la card, fuori
   * dallo schermo. Nessuno sposta scroll o focus da solo (lo scroll custom di `app.config.ts` scatta
   * solo al cambio di percorso), e l'unico segnale che qualcosa è successo
   * usciva dal campo visivo.
   *
   * ⚠️ Si sposta il FOCUS e non solo lo scroll: porta con sé lo scorrimento ed
   * è anche la cosa giusta per chi naviga da tastiera o con uno screen reader,
   * che altrimenti resterebbe sul bottone mentre la pagina cambia sotto.
   *
   * ⚠️ `afterNextRender` e non una chiamata sincrona: in zoneless il pannello
   * è dentro un `@if` che monta nello stesso ciclo, quindi un
   * `querySelector` immediato trova `null` e il difetto diventa «a volte
   * funziona». Il `viewChild` è `signal`-based e lo stesso vale per lui.
   */
  protected vaiAlPagamento(): void {
    afterNextRender(
      () => {
        const h = this.testaPagamento();
        h?.nativeElement.focus({ preventScroll: false });
      },
      { injector: this.injector },
    );
  }

  /**
   * Chiude l'avviso su un buono rifiutato.
   *
   * ⚠️ Serve perché il rollback di `revalidate()` toglie il codice appena
   * aggiunto: spariscono i badge e con essi le «✕» di `removeCode()`, che era
   * l'unico punto che azzerava `discountError`. Restava un messaggio d'errore
   * su un codice non più applicato, e il bottone d'acquisto spento.
   */
  protected chiudiErroreSconto(): void {
    this.discountError.set(null);
  }

  protected cancelChoice(): void {
    this.selectedTier.set(null);
    this.submitError.set(null);
    this.clearDiscounts();
  }

  /** Aggiunge un buono (dal selettore o dall'input) e rivalida il cumulo. */
  protected addCode(code: string): void {
    const normalized = code.trim().toUpperCase();
    if (!normalized || this.applying()) return;
    if (this.appliedCodes().includes(normalized)) return;
    this.appliedCodes.update((codes) => [...codes, normalized]);
    this.discountControl.reset('');
    this.revalidate(normalized);
  }

  /** Aggiunge il codice digitato a mano. */
  protected addTyped(): void {
    this.addCode(this.discountControl.value);
  }

  /** Rimuove un buono applicato e rivalida (o azzera se non ne resta nessuno). */
  protected removeCode(code: string): void {
    this.appliedCodes.update((codes) => codes.filter((c) => c !== code));
    this.discountError.set(null);
    // ⚠️ Anche senza più codici si richiama il server: togliendo un buono il
    // prezzo SALE, quindi cambia il tetto dei punti — e la vecchia uscita
    // anticipata lasciava il selettore tarato sul prezzo scontato.
    this.revalidate();
  }

  /**
   * Rivalida l'intero cumulo di buoni per il tier selezionato. In caso di
   * errore (codice non valido o regola €-vs-% violata) mostra il messaggio del
   * server e fa il rollback del codice appena aggiunto (`justAdded`) così da
   * non lasciarne uno incompatibile bloccato.
   */
  private revalidate(justAdded?: string): void {
    const tier = this.selectedTier();
    const codes = this.appliedCodes();
    if (!tier) return;
    // ⚠️ Si chiama SEMPRE, anche senza buoni: è questa risposta a portare saldo,
    // tetto e prezzo-in-punti del selettore. Uscendo prima (com'era) il caso
    // «solo punti, nessun buono» — quello maggioritario — non avrebbe mai
    // parlato col server.
    if (!this.auth.isAuthenticated()) return;
    // Guardia anti-risposte fuori ordine: due input (buoni e piano) pilotano la
    // stessa chiamata e i bottoni dei piani non sono disabilitati mentre una
    // validazione viaggia. Senza, una risposta in ritardo riscrive un prezzo
    // già corretto. (Idioma di shop.component.ts.)
    const seq = ++this.discountSeq;
    this.applying.set(true);
    this.discountError.set(null);
    this.subs.validateDiscounts(codes, tier).subscribe({
      next: (res) => {
        if (seq !== this.discountSeq) return;
        this.applying.set(false);
        this.discounts.set(res);
        this.clampPunti();
      },
      error: (err: unknown) => {
        if (seq !== this.discountSeq) return;
        this.applying.set(false);
        // niente prezzo scontato valido: azzera il cumulo per non mostrare un
        // prezzo incoerente con i codici applicati.
        this.discounts.set(null);
        // Senza codici in gioco un errore non parla di buoni: è il prezzo che
        // non è arrivato. Accusare il buono sbagliato manda a cercare il guasto
        // dove non è (ed è ciò che farebbe un 429 sullo stepper).
        this.discountError.set(
          this.appliedCodes().length
            ? apiErrorMessage(err, 'Buono non valido.')
            : apiErrorMessage(err, 'Non riesco a calcolare il prezzo.'),
        );
        // rollback del codice appena aggiunto: non resta bloccato
        if (justAdded) {
          this.appliedCodes.update((c) => c.filter((x) => x !== justAdded));
        }
      },
    });
  }

  // ── Punti BFF ──

  /**
   * Riporta i punti scelti dentro le regole correnti: multiplo dello scatto,
   * mai oltre il tetto. ⚠️ Va chiamata a ogni cambio di prezzo (buono tolto o
   * aggiunto, piano cambiato, anteprima ricevuta): il tetto scende quando il
   * prezzo scende, e un valore rimasto sopra fallisce solo all'invio.
   */
  private clampPunti(): void {
    const max = this.maxPoints();
    const passo = this.pointsStep();
    const scelti = this.pointsToSpend();
    if (scelti <= 0) return;
    if (scelti <= max && (scelti % passo === 0 || scelti === max)) return;
    // Il valore che azzera il dovuto è ammesso anche se non è un multiplo:
    // con un buono percentuale il prezzo ha i centesimi e «tutto» è l'unico
    // modo di non lasciare fuori qualche spicciolo.
    const clamped = Math.min(scelti, max);
    this.pointsToSpend.set(
      clamped === max ? max : Math.floor(clamped / passo) * passo,
    );
  }

  /** Aumenta/diminuisce di uno scatto, restando dentro il tetto. */
  protected stepPunti(delta: number): void {
    const passo = this.pointsStep();
    const max = this.maxPoints();
    const attuali = this.pointsToSpend();
    // Dall'ultimo scatto pieno si sale al tetto esatto (che può avere i
    // centesimi), non oltre; e scendendo si torna sul multiplo.
    const grezzo =
      delta > 0
        ? Math.min(max, Math.floor(attuali / passo) * passo + passo)
        : Math.max(0, Math.floor((attuali - 1) / passo) * passo);
    this.pointsToSpend.set(grezzo);
  }

  protected usaMassimoPunti(): void {
    this.pointsToSpend.set(this.maxPoints());
  }

  protected azzeraPunti(): void {
    this.pointsToSpend.set(0);
  }

  protected fmtPunti(n: number): string {
    return new Intl.NumberFormat('it-IT', { useGrouping: true }).format(n);
  }

  protected clearDiscounts(): void {
    // ⚠️ Il contatore si alza anche qui: azzerare lo stato senza invalidare le
    // risposte in volo lascerebbe che la prossima ad arrivare lo ripopoli.
    this.discountSeq++;
    this.appliedCodes.set([]);
    this.discounts.set(null);
    this.discountError.set(null);
    this.applying.set(false);
    this.discountControl.reset('');
  }

  protected submit(): void {
    const tier = this.selectedTier();
    if (!tier || this.submitting()) return;
    this.submitting.set(true);
    this.submitError.set(null);

    const codes = this.appliedCodes();
    const punti = this.pointsToSpend();
    this.auth
      .accettaCondizioni()
      .pipe(
        switchMap(() =>
          this.subs.createRequest({
            tier,
            paymentMethod: this.method.value,
            bloccaPrezzo: true,
            discountCodes: codes.length ? codes : undefined,
            // Solo se > 0: un `pointsSpent: 0` inviato sempre farebbe fallire
            // l'INTERA chiamata (400 da `forbidNonWhitelisted`) contro un
            // backend più vecchio, portandosi dietro anche il flusso dei buoni.
            ...(punti > 0 ? { pointsSpent: punti } : {}),
          }),
        ),
      )
      .subscribe({
        next: (request) => {
          this.submitting.set(false);
          this.selectedTier.set(null);
          this.clearDiscounts();
          this.pointsToSpend.set(0);
          // I punti sono già stati scalati: senza questa riga il gettone in
          // header resterebbe al valore vecchio finché non si ricarica.
          this.auth.loadMe().subscribe({ error: () => undefined });
          // riflette subito la richiesta pending senza un altro giro di rete
          const base = this.me();
          this.me.set({
            role: base?.role ?? 'USER',
            tier: base?.tier ?? null,
            subscriptionExpiresAt: base?.subscriptionExpiresAt ?? null,
            pendingRequest: request,
          });
          this.vaiAllaRichiesta();
          // i buoni applicati sono ora riservati: ricarica la lista posseduti
          this.refreshVouchers();
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.submitError.set(
            apiErrorMessage(err, 'Invio della richiesta non riuscito.'),
          );
        },
      });
  }

  /** «Ho pagato» è andato: la scheda di pagamento diventa la ricevuta. */
  protected ricevuta(r: SubscriptionRequest): void {
    const base = this.me();
    if (base) this.me.set({ ...base, pendingRequest: r });
    this.vaiAllaRichiesta();
  }

  /** Il pannello è sparito e la scheda è in cima: ci si porta il fuoco. */
  private vaiAllaRichiesta(): void {
    this.confermaRitiro.set(false);
    afterNextRender(
      () => {
        this.schedaPagamento()?.mettiFuoco();
        this.testaRicevuta()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * Ritira la richiesta in attesa: libera l'utente a inviarne una nuova e
   * rilascia i buoni riservati. Ricarica lo stato abbonamento e i buoni.
   */
  protected withdraw(): void {
    if (this.withdrawing() || !this.pending()) return;
    this.withdrawing.set(true);
    this.submitError.set(null);
    this.subs.withdraw().subscribe({
      next: () => {
        this.withdrawing.set(false);
        this.confermaRitiro.set(false);
        this.selectedTier.set(null);
        this.clearDiscounts();
        this.pointsToSpend.set(0);
        // Ritirando, i punti impegnati tornano nel saldo: il gettone deve
        // rifletterlo subito.
        this.auth.loadMe().subscribe({ error: () => undefined });
        this.subs.mySubscription().subscribe({
          next: (me) => this.me.set(me),
          error: () => undefined,
        });
        this.refreshVouchers();
      },
      error: (err: unknown) => {
        this.withdrawing.set(false);
        this.submitError.set(
          apiErrorMessage(err, 'Ritiro della richiesta non riuscito.'),
        );
      },
    });
  }

  /** Ricarica i buoni posseduti (best-effort: stato riservato/disponibile). */
  private refreshVouchers(): void {
    if (!this.auth.isAuthenticated()) return;
    this.shop.myVouchers().subscribe({
      next: (vouchers) => this.ownedVouchers.set(vouchers),
      error: () => undefined,
    });
  }
}
