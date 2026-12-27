import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
  type WritableSignal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';
import {
  VarianzaGraphComponent,
  type GraphUnit,
} from './varianza-graph/varianza-graph.component';
import { VarianzaBustChartComponent } from './varianza-bust-chart/varianza-bust-chart.component';
import {
  SubscribeModelComponent,
  type SubscribeModelSpec,
} from '../subscribe/subscribe-model/subscribe-model.component';
import { VarianzaRunner } from './engine/varianza-runner';
import {
  buildCombined,
  chipsPerRitorno,
  effectiveRake,
  fillFinish,
  weightedAvgStack,
  winRateFromChips,
} from './engine/model';
import {
  DEFAULT_FINISH,
  DEFAULT_FORMAT_ID,
  VARIANCE_FORMATS,
  findFormat,
  pickTier,
  type FormatId,
} from './engine/presets';
import { DEFAULT_BANDS, DEFAULT_BANKROLLS } from './engine/sim-engine';
import type { PercentileRow, SimConfig, SimResult, SimMode } from './engine/types';
import { HeroCardsComponent } from '../../shared/ui/hero-cards/hero-cards.component';
import {
  Passo,
  ProssimoPassoComponent,
} from '../../shared/ui/prossimo-passo/prossimo-passo.component';

/** Da dove si parte, per chi non conosce il proprio vantaggio in chip. */
type Livello = 'impara' | 'pari' | 'vincente';

const LIVELLI: readonly { id: Livello; nome: string }[] = [
  { id: 'impara', nome: 'Sto imparando' },
  { id: 'pari', nome: 'In pari' },
  { id: 'vincente', nome: 'Vincente' },
];
/** Il ritorno medio di «Vincente»: circa 40 chip a partita negli Spin & Go. */
const RITORNO_VINCENTE = 0.035;

const MAX_SIMS = 5000;
const MAX_GAMES = 1_000_000;

@Component({
  selector: 'app-varianza',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VarianzaGraphComponent,
    VarianzaBustChartComponent,
    SubscribeModelComponent,
    RouterLink,
    HeroCardsComponent,
    ProssimoPassoComponent,
  ],
  providers: [VarianzaRunner],
  templateUrl: './varianza.component.html',
  styleUrl: './varianza.component.scss',
})
export class VarianzaComponent {
  private readonly runner = inject(VarianzaRunner);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Contenuto evergreen (visibile + sorgente unica del FAQPage JSON-LD): dà alla
   * pagina testo indicizzabile su intent reali (varianza, bankroll, downswing,
   * rischio di rovina) — senza, un crawler che non lancia la simulazione vede
   * solo H1 + lead, perché il resto è dietro @if(result()).
   */
  protected readonly faq: readonly { q: string; a: string }[] = [
    {
      q: 'Cos’è la varianza nel poker?',
      a: 'La varianza misura quanto i risultati di breve periodo si discostano dal tuo valore atteso (EV). Negli Spin & Go e nei Twister, tornei hyper-turbo a montepremi casuale, è molto alta: puoi essere un giocatore vincente e vivere comunque lunghe fasi di perdita dovute solo alla fortuna. Il simulatore lo rende visibile generando migliaia di percorsi possibili con lo stesso edge.',
    },
    {
      q: 'Quanti buy-in servono di bankroll per gli Spin & Go?',
      a: 'Per formati hyper-turbo come Spin & Go e Twister una regola prudente è tenere almeno 100 buy-in, spesso di più ai limiti dove il montepremi può moltiplicarsi molto. Con meno buy-in il rischio di rovina cresce in fretta: imposta il tuo edge e il volume, poi guarda la sezione "Rischio di rovina" per vedere quanti buy-in ti servono davvero.',
    },
    {
      q: 'Cos’è un downswing e quanto può durare?',
      a: 'Un downswing è una fase prolungata in cui il bankroll resta sotto il punto di partenza nonostante un edge positivo. Nei lottery-SNG può durare migliaia di partite e includere lunghi tratti di break-even. Le statistiche "Downswing tipico" e "Break-even più lungo" stimano quanto in profondità e quanto a lungo può realisticamente andare.',
    },
    {
      q: 'Cos’è il rischio di rovina (risk of ruin)?',
      a: 'Il rischio di rovina è la probabilità di perdere l’intero bankroll prima di realizzare il tuo vantaggio a lungo termine. Dipende da edge, varianza del formato e numero di buy-in che tieni. Il grafico "Rischio di rovina" calcola questa probabilità per diversi bankroll, così vedi quanto conta avere qualche buy-in in più.',
    },
    {
      q: 'Come funziona una simulazione Monte Carlo della varianza?',
      a: 'Una simulazione Monte Carlo ripete migliaia di volte un campione casuale di partite usando il tuo edge e la struttura di premi reale del formato, poi raccoglie tutti gli esiti in una distribuzione. Ogni percorso è diverso perché la fortuna cambia, ma insieme mostrano l’intervallo di risultati plausibili. Il calcolo gira interamente nel tuo browser ed è riproducibile grazie al seed nell’URL.',
    },
    {
      q: 'Perché nei lottery la media (EV) è più alta della mediana?',
      a: 'Nei formati a montepremi casuale i rari moltiplicatori molto alti tirano su la media, mentre la maggior parte delle partite si gioca sul moltiplicatore base. Per questo l’EV descrive "quanto vali davvero" sul lunghissimo periodo, mentre la mediana descrive "cosa vivrai di solito". Il simulatore mostra entrambe per non confondere il risultato tipico con quello atteso.',
    },
    {
      q: 'Posso avere un ROI positivo ed essere comunque in perdita?',
      a: 'Sì. Su campioni di poche migliaia di partite la varianza può nascondere del tutto un edge positivo: è normale essere sotto zero pur giocando bene. Per ridurre l’impatto della varianza conta migliorare le decisioni e giocare volume, allenando i range preflop e gli spot ricorrenti.',
    },
    {
      q: 'Quanto incide il rake sulla varianza e sul bankroll?',
      a: 'Il rake non cambia la varianza, cambia il vantaggio: si toglie da ogni torneo giocato, nell’ordine del sette-dieci per cento a seconda del buy-in, quindi assottiglia l’edge e allarga il fondo necessario per sopportare le oscillazioni. È anche la ragione per cui conviene simulare con un edge già al netto del rake: farlo al lordo dà una curva del rischio di rovina più ottimistica di quella vera.',
    },
    {
      q: 'Qual è un buon win rate negli Spin & Go?',
      a: 'Non esiste un numero di riferimento, e le cifre che circolano non sono confrontabili fra loro: dipendono dal buy-in, dalla scala dei moltiplicatori della sala, dal rake e da quanto è duro il campo in quel momento. Quello che si può fare è misurare il proprio su un campione abbastanza grande, e questo simulatore serve a capire quanto grande debba essere prima che il numero voglia dire qualcosa.',
    },
  ];

  protected readonly formats = VARIANCE_FORMATS;
  protected readonly maxSims = MAX_SIMS;
  protected readonly maxGames = MAX_GAMES;
  /** Percentili mostrati nella tabella di distribuzione. */
  protected readonly distPercentiles = [0.99, 0.95, 0.9, 0.7, 0.5, 0.3, 0.1, 0.05, 0.01];
  /** Mascotte 3D (pesce rosso) mostrata nell'empty-state. */
  protected readonly mascotteSpec: SubscribeModelSpec = {
    url: '/models/fish.glb',
    alt: 'Pesce rosso, mascotte del simulatore di varianza',
    accent: 0xff6a1f,
    baseRotation: [-0.12, 1.25, 0], // tre quarti, verso chi guarda
    tint: { match: 'Fish_01', color: 0xff7a1e }, // rosso-arancio in stile BFF
    scale: 0.8, // margine nel riquadro: niente taglio su mobile
  };

  // --- stato del form ---
  protected readonly formatId = signal<FormatId>(DEFAULT_FORMAT_ID);
  protected readonly mode = signal<SimMode>('money');
  protected readonly numSims = signal(1000);
  protected readonly numGames = signal(5000);
  protected readonly passi: readonly Passo[] = [
    { etichetta: 'Allenati sul preflop', percorso: '/allenamento' },
    { etichetta: 'Apri le tabelle', percorso: '/tabelle' },
  ];

  protected readonly livelli = LIVELLI;
  /**
   * Si parte da «In pari»: la pagina è pubblica e chi arriva da Google non
   * conosce il proprio livello. `null` = vantaggio scritto a mano.
   */
  protected readonly livello = signal<Livello | null>('pari');
  private readonly edgeMano = signal(0);
  /** Edge dell'eroe in chip EV per partita (guida la % di vittoria). */
  protected readonly evChips = computed(() => {
    const l = this.livello();
    return l ? this.chipsDi(l) : this.edgeMano();
  });
  protected readonly edgeMostrato = computed(() => +this.evChips().toFixed(1));
  /** Modalità distribuzione piazzamenti: da chip o manuale. */
  protected readonly finishMode = signal<'chips' | 'manual'>('chips');
  protected readonly manualFinish = signal<[number, number, number]>([...DEFAULT_FINISH]);
  protected readonly rakebackPct = signal(0);
  protected readonly buyinEur = signal(10);
  protected readonly showSamples = signal(true);
  // Deviazione standard per la modalità EV Chip (la media è l'edge globale evChips).
  protected readonly chipsStdDev = signal(540);
  /** Bankroll evidenziato nella bust chart (buy-in); dev'essere uno di bankrollOptions. */
  protected readonly bankrollOptions = DEFAULT_BANKROLLS;
  protected readonly selectedBankroll = signal<number>(30);

  // --- stato run ---
  protected readonly running = signal(false);
  protected readonly progress = signal(0);
  protected readonly error = signal<string | null>(null);
  // Ogni modalità ha il suo grafico: risultati separati per soldi ed EV chip, così passando
  // da una modalità all'altra non si vede (o si "storpia") il grafico dell'altra.
  private readonly moneyResult = signal<SimResult | null>(null);
  private readonly chipResult = signal<SimResult | null>(null);
  protected readonly result = computed(() =>
    this.mode() === 'chip' ? this.chipResult() : this.moneyResult(),
  );

  /**
   * La modalità del run IN VOLO, `null` se non ne gira nessuno. Non è un
   * doppione di `running()`: serve a sapere *per quale* modalità si sta
   * simulando. Vedi `mostraScheletro`.
   */
  private readonly runningMode = signal<SimMode | null>(null);

  /**
   * Se mostrare lo scheletro dei risultati.
   *
   * ⚠️ NON è `running()`, e NON è `!result()`. Le due scorciatoie sono
   * entrambe sbagliate, in due modi diversi:
   *
   * 1. Con `!result()` da solo lo scheletro comparirebbe a chi arriva sulla
   *    pagina e non ha mai simulato: ~1.400px di finto contenuto sotto un
   *    riquadro che dice «Pronto a scoprire la tua varianza?», che spingono
   *    giù `.vz__seo`, le FAQ e il footer per sempre.
   *
   * 2. Con `running()` da solo si introdurrebbe un difetto PEGGIORE di quello
   *    che questo scheletro esiste per curare, perché `setMode()` non annulla
   *    il run in volo: clic su Simula in modalità soldi → dopo un secondo
   *    l'utente passa a EV Chip → il worker finisce quattro secondi dopo e
   *    scrive `moneyResult`, che `result()` non guarda più → `running` cade e
   *    lo scheletro CROLLA di ~1.400px a quattro secondi dall'ultimo clic,
   *    cioè fuori dalla finestra di 500ms in cui uno spostamento è scusato.
   *
   * Con la congiunzione, al cambio di modalità `runningMode()` smette di
   * combaciare con `mode()` e lo scheletro sparisce SUBITO, dentro i 500ms del
   * clic che ha cambiato modalità.
   */
  protected readonly mostraScheletro = computed(
    () => !this.result() && this.runningMode() === this.mode(),
  );

  /**
   * Quali delle sei card hanno il `.vz__card-sub`, nell'ordine del template.
   *
   * ⚠️ Non è ridondante: a una colonna (telefono) le righe della griglia sono
   * per-card, quindi una card senza sottotitolo è davvero più bassa e lo
   * scheletro deve riprodurlo. A due o più colonne le righe si pareggiano da
   * sole e questo array non fa danno.
   */
  protected readonly skelSub = computed<readonly boolean[]>(() =>
    this.mode() === 'money'
      ? [!!this.buyinEur(), true, true, true, true, false]
      : [false, true, true, true, true, false],
  );

  /**
   * Le sei etichette del blocco pieno, VERBATIM e nello stesso ordine.
   *
   * ⚠️ Copiate qui apposta: è ciò che fa andare a capo `.vz__card-k` negli
   * stessi punti, e quindi riservare l'altezza giusta invece di indovinarla.
   * Un rinomino nel blocco pieno che non arrivasse qui produrrebbe uno
   * scheletro di altezza diversa, cioè uno spostamento — in silenzio.
   * Sorvegliato da `scripts/lib/varianza-scheletro.test.mjs`.
   */
  protected readonly skelLabel = [
    'Risultato mediano',
    'Nel 90% dei casi',
    'Downswing tipico',
    'Punto più basso',
    'Break-even più lungo',
    'Deviazione std finale',
  ] as const;

  /** I sottotitoli, stessa regola. Il ` ` tiene la riga alle card senza testo. */
  protected readonly skelSubLabel = [
    ' ',
    'tra il 5° e il 95° percentile',
    '1 su 20: fino a  ',
    'nel 5% dei casi peggiori',
    '1 su 20: fino a  ',
    ' ',
  ] as const;

  // --- derivati / anteprima live ---
  protected readonly format = computed(() => findFormat(this.formatId()) ?? this.formats[0]);
  protected readonly tier = computed(() => pickTier(this.format(), this.buyinEur()));
  protected readonly structure = computed(() => this.tier().structure);
  /** Stack medio pesato (chips): base per la conversione chip↔buy-in di QUESTA struttura. */
  protected readonly avgStack = computed(() => weightedAvgStack(this.structure()));

  /** «Sto imparando» = vinci quanto gli altri al tavolo, e la rake si perde. */
  private chipsDi(l: Livello): number {
    if (l === 'impara') return 0;
    const [, b, c] = DEFAULT_FINISH;
    return chipsPerRitorno(
      this.structure(),
      l === 'pari' ? 0 : RITORNO_VINCENTE,
      b,
      c,
    );
  }

  /** [%1°, %2°, %3°] risolti dalla modalità scelta. */
  protected readonly finish = computed<[number, number, number]>(() => {
    if (this.finishMode() === 'manual') {
      const [a, b, c] = this.manualFinish();
      const s = a + b + c;
      return s > 0 ? [(a / s) * 100, (b / s) * 100, (c / s) * 100] : [...DEFAULT_FINISH];
    }
    const [, b0, c0] = DEFAULT_FINISH;
    // Win% dallo stack medio REALE (Spin&Go ~314, non 500). Clamp [1%,95%] anti-degenerazione.
    const wr = Math.min(95, Math.max(1, winRateFromChips(this.evChips(), this.avgStack())));
    return fillFinish(wr, b0, c0);
  });

  protected readonly winRatePct = computed(() => this.finish()[0]);
  protected readonly effectiveRakePct = computed(() => effectiveRake(this.structure()) * 100);

  private readonly combined = computed(() => buildCombined(this.structure(), this.finish()));
  /** ITM = probabilità di andare a premio (somma delle prob degli esiti pagati). */
  protected readonly itmPct = computed(() => {
    const c = this.combined();
    let s = 0;
    for (let i = 0; i < c.places; i++) s += c.probs[i];
    return s * 100;
  });

  /** EV per partita al netto di rakeback (in buy-in), anteprima. */
  protected readonly evPerGamePreview = computed(() => {
    if (this.mode() === 'chip') return this.evChips();
    const rakebackPerGame = effectiveRake(this.structure()) * (this.rakebackPct() / 100);
    return this.combined().evPerGame + rakebackPerGame;
  });
  protected readonly roiPreviewPct = computed(() =>
    this.mode() === 'chip' ? NaN : this.evPerGamePreview() * 100,
  );
  /** Unità dei risultati: buy-in (soldi reali) o chip (EV Chip mode). */
  protected readonly unit = computed(() => (this.mode() === 'chip' ? 'chip' : 'buy-in'));

  /** Curve di rischio di rovina della simulazione corrente (solo modalità soldi). */
  protected readonly bustData = computed(() =>
    this.mode() === 'money' ? (this.result()?.bust ?? null) : null,
  );
  /** % di rischio di rovina del bankroll selezionato, a fine volume. */
  protected readonly bustPct = computed(() => {
    const b = this.bustData();
    if (!b) return NaN;
    const idx = b.bankrolls.indexOf(this.selectedBankroll());
    return (b.final[idx >= 0 ? idx : 0] ?? 0) * 100;
  });
  /** Valore arrotondato mostrato: usato per i colori tier così combaciano col numero a video. */
  protected readonly bustPctRounded = computed(() => {
    const v = this.bustPct();
    return Number.isFinite(v) ? Number(v.toFixed(1)) : v;
  });

  /** Unità del grafico (selezionabile solo in EV Chip mode). */
  protected readonly graphUnit = signal<GraphUnit>('total');
  protected readonly graphUnitOptions = computed<{ v: GraphUnit; l: string }[]>(() =>
    this.mode() === 'chip'
      ? [
          { v: 'perGame', l: 'Chip/partita' },
          { v: 'total', l: 'Chip totali' },
          { v: 'buyin', l: 'Buy-in' },
        ]
      : [],
  );

  /** ROI money pre/post rakeback (%) + guadagno atteso in € sul volume impostato. */
  protected readonly roiPrePct = computed(() => this.combined().evPerGame * 100);
  protected readonly roiPostPct = computed(() => this.evPerGamePreview() * 100);
  protected readonly eurPre = computed(
    () => this.combined().evPerGame * this.numGames() * this.buyinEur(),
  );
  protected readonly eurPost = computed(
    () => this.evPerGamePreview() * this.numGames() * this.buyinEur(),
  );

  /** Opzioni avanzate aperte da subito se il link ricevuto le usa. */
  protected readonly avanzate = signal(false);
  private readonly risultati = viewChild<ElementRef<HTMLElement>>('risultati');

  /** Il messaggio da portarsi via, in una frase. */
  protected readonly fraseEsito = computed(() => {
    const r = this.result();
    if (!r)
      return 'Premi «Simula»: ti diciamo fra quali risultati finisci 9 volte su 10.';
    const [da, a] = [this.buyinsAt(r.roi, 0.05), this.buyinsAt(r.roi, 0.95)];
    const euro =
      this.mode() === 'money' && this.buyinEur()
        ? ` (da ${this.fmtEur(da)} a ${this.fmtEur(a)})`
        : '';
    return `Su ${this.fmtBuyins(r.numGames)} partite, 9 volte su 10 finisci fra ${this.fmtBuyins(da)} e ${this.fmtBuyins(a)} ${this.unit()}${euro}.`;
  });

  /** Seed letto dall'URL: usato una sola volta al primo run per riprodurre un link condiviso. */
  private pendingSeed: number | null = null;

  constructor() {
    this.hydrateFromUrl();
    this.applyStructuredData();
  }

  /**
   * Dati strutturati specifici della pagina: WebApplication (tool gratuito) +
   * FAQPage (dallo stesso `faq` mostrato a schermo). Rimossi su ngOnDestroy
   * così non restano nel <head> quando si naviga verso un’altra pagina.
   * NB: il title/description/OG/canonical li imposta già il listener globale
   * in app.config dai `data` della rotta — qui aggiungiamo solo il JSON-LD.
   */
  private applyStructuredData(): void {
    // Slash finale = coerente col canonical (l'SSG serve la 200 su /…/, vedi
    // SeoService.absUrl): niente URL "alternati" nei dati strutturati.
    const url = 'https://bestfishforever.it/simulatore-varianza/';
    this.seo.setJsonLd('ld-varianza-app', {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Simulatore di Varianza per Spin & Go e Twister',
      url,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web',
      browserRequirements: 'Requires JavaScript',
      inLanguage: 'it',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      description:
        'Simulatore Monte Carlo gratuito della varianza nel poker per Spin & Go e Twister: migliaia di percorsi di bankroll per capire swing, downswing, rischio di rovina e quanti buy-in servono.',
      publisher: {
        '@type': 'Organization',
        name: 'Best Fish Forever',
        url: 'https://bestfishforever.it/',
        logo: {
          '@type': 'ImageObject',
          url: 'https://bestfishforever.it/logo-256.png',
        },
      },
    });
    this.seo.setJsonLd('ld-varianza-faq', {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: this.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
    this.destroyRef.onDestroy(() => {
      this.seo.removeJsonLd('ld-varianza-app');
      this.seo.removeJsonLd('ld-varianza-faq');
    });
  }

  // --- azioni UI ---
  protected setLivello(l: Livello): void {
    this.finishMode.set('chips');
    this.livello.set(l);
  }
  protected setEdge(value: string): void {
    const n = Number(value);
    if (value.trim() === '' || !Number.isFinite(n)) return;
    this.edgeMano.set(Math.min(5000, Math.max(-1000, n)));
    this.livello.set(null);
  }
  /** Le percentuali a mano sostituiscono il livello. */
  protected setPiazzamentiAMano(): void {
    this.finishMode.set('manual');
    this.livello.set(null);
  }
  protected setFormat(id: FormatId): void {
    if (this.formatId() === id) return;
    this.formatId.set(id);
    const f = findFormat(id);
    if (f) this.buyinEur.set(pickTier(f, this.buyinEur()).eur);
  }
  protected setBuyin(eur: string): void {
    const n = Number(eur);
    if (Number.isFinite(n)) this.buyinEur.set(n);
  }
  protected setMode(m: SimMode): void {
    if (m === 'chip') this.finishMode.set('chips'); // le % manuali valgono solo per i soldi
    this.graphUnit.set(m === 'chip' ? 'perGame' : 'total');
    this.error.set(null);
    this.mode.set(m);
  }
  protected setGraphUnit(u: GraphUnit): void {
    this.graphUnit.set(u);
  }
  protected setBankroll(v: string): void {
    const n = Number(v);
    if (Number.isFinite(n)) this.selectedBankroll.set(n);
  }
  protected onNum(sig: WritableSignal<number>, value: string, min: number, max: number): void {
    const n = Number(value);
    if (Number.isFinite(n)) sig.set(Math.min(max, Math.max(min, n)));
  }

  // Slider "Partite" LOGARITMICO: le fasce comuni (1-2k, 10-15k) hanno più corsa,
  // il long-term 200k+ resta compresso in coda.
  private readonly GAMES_MIN = 100;
  /** Partite → posizione slider [0,1000]. */
  protected gamesSliderPos(games: number): number {
    const g = Math.min(MAX_GAMES, Math.max(this.GAMES_MIN, games));
    return Math.round((1000 * Math.log(g / this.GAMES_MIN)) / Math.log(MAX_GAMES / this.GAMES_MIN));
  }
  /** Posizione slider [0,1000] → partite, arrotondate a un valore tondo per la magnitudine. */
  protected onGamesSlider(value: string): void {
    const pos = Math.min(1000, Math.max(0, Number(value)));
    if (!Number.isFinite(pos)) return;
    const raw = this.GAMES_MIN * Math.pow(MAX_GAMES / this.GAMES_MIN, pos / 1000);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = Math.max(1, mag / 10);
    this.numGames.set(Math.min(MAX_GAMES, Math.max(this.GAMES_MIN, Math.round(raw / step) * step)));
  }
  protected setManualFinish(i: number, value: string): void {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const cur = [...this.manualFinish()] as [number, number, number];
    cur[i] = Math.max(0, n);
    this.manualFinish.set(cur);
  }
  protected toggleSamples(): void {
    this.showSamples.update((v) => !v);
  }

  protected async run(): Promise<void> {
    if (this.running()) return;
    this.error.set(null);
    this.running.set(true);
    this.progress.set(0);
    const seed = this.pendingSeed ?? ((Math.floor(Math.random() * 0xffffffff) >>> 0) || 1);
    this.pendingSeed = null;
    const cfg = this.buildConfig(seed);
    // ⚠️ Da `cfg.mode` e non da `mode()`: è la modalità in cui il risultato
    // verrà davvero scritto qui sotto, ed è quella con cui `mostraScheletro`
    // deve confrontarsi. Se l'utente cambia modalità mentre il worker gira, i
    // due smettono di combaciare e lo scheletro sparisce subito.
    this.runningMode.set(cfg.mode);
    this.mostraRisultati();
    this.syncUrl(seed);
    try {
      const res = await this.runner.run(cfg, (f) => this.progress.set(f));
      if (cfg.mode === 'chip') this.chipResult.set(res);
      else this.moneyResult.set(res);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Errore durante la simulazione.');
    } finally {
      this.running.set(false);
      this.runningMode.set(null);
    }
  }

  /**
   * Sul telefono i risultati stanno sotto il modulo: chi preme «Simula» non
   * vedrebbe succedere niente. Subito, non alla fine: è la risposta al tocco.
   */
  private mostraRisultati(): void {
    const el = this.risultati()?.nativeElement;
    if (!el || el.getBoundingClientRect().top < window.innerHeight * 0.6) return;
    const fermo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: fermo ? 'auto' : 'smooth', block: 'start' });
  }

  private buildConfig(seed: number): SimConfig {
    const numGames = Math.min(MAX_GAMES, Math.max(1, this.numGames()));
    const numSims = Math.min(MAX_SIMS, Math.max(1, this.numSims()));
    return {
      mode: this.mode(),
      numSims,
      numGames,
      seed,
      graphColumns: Math.min(1280, numGames),
      sampleTrajectories: this.showSamples() ? Math.min(150, numSims) : 0,
      bands: [...DEFAULT_BANDS],
      bankrolls: [...DEFAULT_BANKROLLS],
      structure: this.structure(),
      finish: this.finish(),
      rakebackPct: this.rakebackPct(),
      rakebackInterval: 1,
      bonusPerInterval: 0,
      bonusInterval: 1,
      chipsPerGame: this.evChips(),
      chipsStdDev: this.chipsStdDev(),
    };
  }

  // --- statistiche (formattazione) ---
  private pick(rows: readonly PercentileRow[], p: number): number {
    let best = rows[0];
    for (const r of rows) if (Math.abs(r.p - p) < Math.abs(best.p - p)) best = r;
    return best?.value ?? 0;
  }

  protected buyinsAt(rows: readonly PercentileRow[] | undefined, p: number): number {
    if (!rows) return 0;
    return this.pick(rows, p);
  }

  protected readonly fmtInt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
  protected fmtBuyins(v: number): string {
    return this.fmtInt.format(Math.round(v)).replace('-', '−');
  }
  protected fmtPct(v: number, dec = 2): string {
    if (!Number.isFinite(v)) return '—';
    return `${v.toFixed(dec).replace('.', ',')}%`;
  }
  protected fmtSignedPct(v: number, dec = 2): string {
    if (!Number.isFinite(v)) return '—';
    const cifra = Math.abs(v).toFixed(dec);
    const s = Number(cifra) === 0 ? '' : v < 0 ? '−' : '+';
    return `${s}${cifra.replace('.', ',')}%`;
  }
  protected fmtEur(buyins: number): string {
    const be = this.buyinEur();
    if (!be) return '';
    return `${this.fmtInt.format(Math.round(buyins * be)).replace('-', '−')} €`;
  }
  protected fmtEurSigned(v: number): string {
    if (!this.buyinEur()) return '';
    const n = Math.round(v);
    return `${n === 0 ? '' : n < 0 ? '−' : '+'}${this.fmtInt.format(Math.abs(n))} €`;
  }

  // --- sincronizzazione URL (link condivisibili + riproducibilità via seed) ---
  private hydrateFromUrl(): void {
    const q = this.route.snapshot.queryParamMap;
    const fmt = q.get('formato');
    if (fmt && findFormat(fmt)) this.formatId.set(fmt as FormatId);
    const buyin = Number(q.get('buyin'));
    if (q.get('buyin') !== null && Number.isFinite(buyin) && buyin > 0) this.buyinEur.set(buyin);
    const f0 = findFormat(this.formatId());
    if (f0) this.buyinEur.set(pickTier(f0, this.buyinEur()).eur);
    const m = q.get('modalita');
    if (m === 'chip' || m === 'money') this.mode.set(m);
    this.graphUnit.set(this.mode() === 'chip' ? 'perGame' : 'total');
    const num = (key: string, sig: WritableSignal<number>, min: number, max: number) => {
      const v = Number(q.get(key));
      if (Number.isFinite(v) && v !== 0) sig.set(Math.min(max, Math.max(min, v)));
    };
    num('sim', this.numSims, 1, MAX_SIMS);
    num('games', this.numGames, 1, MAX_GAMES);
    const livello = LIVELLI.find((l) => l.id === q.get('livello'));
    const edge = q.get('edge');
    if (livello) this.livello.set(livello.id);
    else if (edge !== null) this.setEdge(edge);
    num('rb', this.rakebackPct, 0, 100);
    const chipsSd = q.get('chipsSd');
    if (chipsSd !== null && Number.isFinite(Number(chipsSd))) {
      this.chipsStdDev.set(Math.min(100_000, Math.max(1, Number(chipsSd))));
    }
    const bk = Number(q.get('bankroll'));
    if (Number.isFinite(bk) && (DEFAULT_BANKROLLS as readonly number[]).includes(bk)) {
      this.selectedBankroll.set(bk);
    }
    const seed = q.get('seed');
    if (seed !== null && Number.isFinite(Number(seed)) && Number(seed) > 0) {
      this.pendingSeed = Number(seed) >>> 0;
    }
    this.avanzate.set(
      !this.livello() || this.mode() === 'chip' || this.rakebackPct() > 0,
    );
  }

  private syncUrl(seed: number): void {
    void this.router.navigate([], {
      queryParams: {
        formato: this.formatId(),
        modalita: this.mode(),
        sim: this.numSims(),
        games: this.numGames(),
        livello: this.livello(),
        edge: this.livello() ? null : this.evChips(),
        rb: this.rakebackPct() || null,
        buyin: this.buyinEur(),
        chipsSd: this.mode() === 'chip' ? this.chipsStdDev() : null,
        bankroll: this.mode() === 'money' ? this.selectedBankroll() : null,
        seed,
      },
      replaceUrl: true,
    });
  }
}
