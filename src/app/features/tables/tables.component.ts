import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import {
  PreflopAction,
  PreflopFormat,
  PreflopMeta,
  PreflopNode,
} from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ritornoQui } from '../../core/utils/ritorno';
import { PreflopService } from '../../core/services/preflop.service';
import { SeoService } from '../../core/services/seo.service';
import {
  BASE_LABELS,
  MATRIX_HANDS,
  PreflopBase,
  ShortSeat,
  actionColorMap,
  actionLabel,
  anteOffset,
  composeFormat,
  depthDisplay,
  displayActions,
  formatBb,
  formatEv,
  formatFreq,
  parseCombo,
  parseFormat,
} from './preflop-display';
import { HeroCardsComponent } from '../../shared/ui/hero-cards/hero-cards.component';
import { azioneVicina, situazioneDi } from './collegamenti';
import { RangeGridComponent } from './range-grid/range-grid.component';
import { SITUAZIONI } from './situazioni/situazioni.catalogo';

/**
 * Una casella della timeline della mano: chi decideva, con che stack
 * (al netto di blind e puntate già versate), cosa ha scelto.
 * L'ultima casella è quella attiva: il giocatore che decide ora.
 */
interface TimelineStep {
  index: number;
  position: string;
  /** stack rimasto al momento di decidere, in bb */
  stack: number;
  /** azione scelta (null per la casella attiva, che deve ancora decidere) */
  label: string | null;
  colorVar: string | null;
  current: boolean;
}

/** blind forzati: contributi al piatto prima di qualsiasi decisione */
const BLINDS: Record<string, number> = { BTN: 0, SB: 0.5, BB: 1 };

interface DetailRow {
  label: string;
  colorVar: string;
  freq: string;
  ev: string;
  evSign: -1 | 0 | 1;
}

interface ShortValueOption {
  raw: string;
  value: number;
  label: string;
}

const DEFAULT_DEPTH = 25; // stack di partenza di uno Spin & Go

@Component({
  selector: 'app-tables',
  imports: [RouterLink, RangeGridComponent, HeroCardsComponent],
  templateUrl: './tables.component.html',
  styleUrl: './tables.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TablesComponent {
  protected readonly auth = inject(AuthService);
  /** Dove tornare dopo l'accesso: la tabella del link, se ce n'era una. */
  protected readonly ritorno = ritornoQui('/tabelle');
  private readonly preflop = inject(PreflopService);
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * FAQ del blocco evergreen: UNICA sorgente per il testo a schermo e per il
   * JSON-LD FAQPage (vedi `applyStructuredData`). Il visualizzatore vero è
   * dietro login, quindi questo è quasi tutto ciò che Google può leggere di
   * /tabelle: risposte reali, non riempitivo. Testo e dati strutturati che
   * divergono sono una segnalazione di spam.
   */
  /** Le 24 pagine chart pubbliche, per l'hub del teaser (solo il catalogo). */
  protected readonly situazioni = SITUAZIONI;

  protected readonly faq: readonly { q: string; a: string }[] = [
    {
      q: 'Cosa sono le tabelle GTO preflop negli Spin & Go?',
      a: "Sono la strategia di equilibrio calcolata per ogni situazione preflop del formato: per ognuna delle 169 mani di partenza dicono con che frequenza aprire, rilanciare, chiamare o passare, dato il formato, la profondità di stack, la posizione e le azioni già avvenute. Non sono una lista di mani buone: nella maggior parte degli spot la risposta è una miscela di azioni.",
    },
    {
      q: 'Perché nel preflop degli Spin & Go la stessa mano a volte si apre e a volte si passa?',
      a: "Perché la strategia di equilibrio è mista: se una mano fosse sempre giocata allo stesso modo, un avversario attento potrebbe sfruttarla. Una frequenza del 33% significa che quella mano va aperta circa una volta su tre, e che le due opzioni hanno un valore atteso molto simile — è uno spot marginale, non un errore.",
    },
    {
      q: 'Cosa significa push/fold e a che stack comincia?',
      a: "Push/fold è la semplificazione che nasce quando lo stack è così corto che le uniche azioni sensate sono andare all-in o passare: qualunque rilancio più piccolo impegnerebbe comunque quasi tutte le fiches. Negli Spin & Go, che partono da 25 big blind e salgono di livello in fretta, si arriva a spot di push/fold in pochissime mani — è il motivo per cui in questo formato il preflop pesa tanto.",
    },
    {
      q: 'Come si legge l’EV di una mano nelle tabelle?',
      a: "L'EV è espresso in big blind ed è un confronto, non una promessa di vincita: dice quanto vale quella scelta rispetto alle alternative nella stessa identica situazione. Un valore appena sopra lo zero indica una decisione marginale, che un cambio di ante, di profondità o di avversario può ribaltare. Sulle mani che a quel punto della mano non arrivano mai, l'EV non ha significato e la casella è spenta.",
    },
    {
      q: 'Le tabelle valgono anche per i Twister?',
      a: "Sì. Twister è il nome che il formato ha su alcune sale, ma la struttura è la stessa: tre giocatori, stack iniziali corti, livelli hyper turbo e un moltiplicatore estratto a inizio torneo. Cambiano il moltiplicatore, il rake e in qualche caso lo split del montepremi — non le decisioni preflop a una data profondità di stack.",
    },
    {
      q: 'Cosa cambia nei formati con ante e in quelli asimmetrici?',
      a: "L'ante aumenta il piatto morto, quindi rende profittevole giocare più mani: i range si allargano, soprattutto in attacco. I formati asimmetrici sono quelli in cui uno dei due bui parte con uno stack diverso dagli altri: cambiano contemporaneamente il rischio e la ricompensa di ogni giocatore al tavolo, e vanno studiati per combinazione di stack, non per profondità media.",
    },
    {
      q: 'Servono a qualcosa se gioco micro stake?',
      a: "Sì, ma non come regole da eseguire alla lettera. Ai limiti bassi gli avversari sbagliano in modo sistematico, e la strategia più redditizia si discosta dall'equilibrio per sfruttarli. Le tabelle restano il riferimento da cui misurare quello scostamento: senza sapere qual è la linea di equilibrio non si può sapere se ci si sta allontanando per un motivo o per abitudine.",
    },
    {
      q: 'Serve un abbonamento per consultare le tabelle?',
      a: 'No: la consultazione è aperta a tutti gli iscritti e la registrazione è gratuita. L’abbonamento serve per le lezioni video, i materiali di studio e le sessioni dal vivo con i coach.',
    },
    {
      q: 'Posso usare i range preflop di un cash game o di un MTT negli Spin & Go?',
      a: 'No, e non è una questione di sfumature. In un tavolo a sei paghi un buio due mani su sei e puoi aspettare; qui sei in un buio due mani su tre, parti da venticinque big blind e i livelli salgono ogni pochi minuti. Un range costruito per aspettare apre troppo poco e regala bui, e il conto si vede solo dopo centinaia di tornei perché nessuna singola mano sembra un errore. Vale anche fra un formato con ante e uno senza.',
    },
    {
      q: 'Che differenza c’è fra una tabella Nash push/fold e una soluzione GTO completa?',
      a: 'Una tabella Nash risolve un gioco semplificato in cui le uniche azioni ammesse sono entrare per tutto o passare: è un ottimo strumento quando gli stack sono così corti da rendere quella semplificazione quasi vera, e diventa fuorviante appena c’è spazio per un rilancio parziale o per una risposta al rilancio. Una soluzione completa risolve l’albero intero — aperture, taglie, chiamate, rilanci sopra il rilancio — per ogni profondità e posizione, ed è quello che trovi qui.',
    },
  ];

  // Query param legati dal router (withComponentInputBinding):
  // /tabelle?formato=spin&stack=25&azioni=R2-RAI&combo=25-25-12
  readonly formato = input<string>();
  readonly stack = input<string>();
  readonly azioni = input<string>();
  /** combinazione di stack BTN-SB-BB, solo per i formati asimmetrici */
  readonly combo = input<string>();
  /** la mano da mettere in evidenza, da un errore o da una mano giocata */
  readonly mano = input<string>();

  private readonly injector = inject(Injector);
  private readonly passi = viewChild<ElementRef<HTMLElement>>('passi');
  /** Sul telefono le varianti stanno dietro un comando: la griglia sale. */
  protected readonly variantiAperte = signal(false);
  protected readonly variantiAttive = computed(() => {
    const p = this.parts();
    return [
      p.ante ? 'ante' : '',
      p.raiseSize ? `raise ${p.raiseSize}` : '',
      p.asymmetric ? 'asimmetrico' : '',
    ].filter(Boolean);
  });

  /** Cosa è cambiato quando la sequenza non esiste identica a questo stack. */
  private readonly ripiego = signal<{ per: string; testo: string } | null>(null);
  protected readonly avviso = computed(() => {
    const n = this.node();
    const r = this.ripiego();
    return n && r?.per === chiave(n.format, n.depth_label, n.preflop_actions)
      ? r.testo
      : null;
  });

  /** «Allenati qui»: la stessa situazione, pronta in /allenamento. */
  protected readonly allenamento = computed(() => {
    const n = this.node();
    return n
      ? {
          formato: n.format,
          stack: n.depth_label,
          posizione: n.active_position,
          situazione: situazioneDi(n.preflop_actions),
        }
      : null;
  });

  protected readonly meta = signal<PreflopMeta | null>(null);
  protected readonly metaError = signal(false);
  protected readonly node = signal<PreflopNode | null>(null);
  protected readonly pathNodes = signal<PreflopNode[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  /** mano fissata con un click (resta selezionata navigando l'albero) */
  protected readonly selectedHand = signal<string | null>(null);
  protected readonly hoverHand = signal<string | null>(null);

  protected readonly baseLabels = BASE_LABELS;
  protected readonly formats = computed(() => this.meta()?.formats ?? []);

  protected readonly resolvedFormat = computed<PreflopFormat>(() => {
    const requested = this.formato();
    return (
      this.formats().find((f) => f.format === requested)?.format ?? 'spin'
    );
  });

  /** gioco base + varianti attive, derivati dal formato corrente */
  protected readonly parts = computed(() => parseFormat(this.resolvedFormat()));
  protected readonly isAsymmetric = computed(() => this.parts().asymmetric);

  /** giochi base disponibili nella meta (pill della toolbar) */
  protected readonly bases = computed<PreflopBase[]>(() => {
    const available = new Set(this.formats().map((f) => f.format));
    return (['spin', 'husng'] as PreflopBase[]).filter((b) =>
      available.has(b),
    );
  });

  // uno switch di variante esiste solo se quel gioco la prevede nei dati:
  // su Heads-Up Raise only e Asimmetrico non compaiono proprio (mai possibili)
  protected readonly showRaiseOnly = computed(() =>
    this.formats().some((f) => {
      const p = parseFormat(f.format);
      return p.base === this.parts().base && p.raiseSize !== null;
    }),
  );
  protected readonly showAsym = computed(() =>
    this.formats().some((f) => {
      const p = parseFormat(f.format);
      return p.base === this.parts().base && p.asymmetric;
    }),
  );

  // un interruttore è attivabile solo se la variante esiste nei dati
  protected readonly canToggleAnte = computed(() => {
    const p = this.parts();
    return (
      this.findFormat(p.base, p.asymmetric, !p.ante, p.raiseSize) !== null ||
      this.findFormat(p.base, p.asymmetric, !p.ante, null) !== null
    );
  });
  // gli stack asimmetrici non esistono in combinazione col raise-only:
  // attivando l'uno si spegne l'altro (gestito in toggle)
  protected readonly canToggleAsym = computed(() => {
    const p = this.parts();
    return (
      this.findFormat(p.base, !p.asymmetric, p.ante, null) !== null ||
      this.findFormat(p.base, !p.asymmetric, false, null) !== null
    );
  });
  protected readonly canToggleRaiseOnly = computed(() => {
    const p = this.parts();
    if (p.asymmetric) return false; // nessun asimmetrico raise-only nei dati
    return p.raiseSize
      ? this.hasFormat(composeFormat({ ...p, raiseSize: null }))
      : this.sizesFor(p.base, false, p.ante).length > 0;
  });

  /** taglie raise-only disponibili per il gioco/ante correnti (es. ["2x","2.5x"]) */
  protected readonly raiseSizes = computed(() => {
    const p = this.parts();
    return this.sizesFor(p.base, p.asymmetric, p.ante);
  });

  protected readonly depths = computed(() => {
    const list =
      this.formats().find((f) => f.format === this.resolvedFormat())?.depths ??
      [];
    // ordinamento numerico esplicito: lo stepper +/− assume la lista crescente
    return [...list].sort((a, b) => parseFloat(a) - parseFloat(b));
  });

  protected readonly resolvedDepth = computed<string | null>(() => {
    const list = this.depths();
    if (!list.length) return null;
    const requested = this.stack();
    if (requested && list.includes(requested)) return requested;
    return nearestDepth(list, requested ? parseFloat(requested) : DEFAULT_DEPTH);
  });

  protected readonly canPrevDepth = computed(() => this.depthIndex() > 0);
  protected readonly canNextDepth = computed(
    () => this.depthIndex() < this.depths().length - 1,
  );

  // ---- stato degli stack asimmetrici ----

  /** combinazione "BTN-SB-BB" risolta (undefined per i formati simmetrici) */
  protected readonly resolvedCombo = computed<string | undefined>(() => {
    const format = this.resolvedFormat();
    const depth = this.resolvedDepth();
    if (!parseFormat(format).asymmetric || !depth) return undefined;
    const list = this.combosAt(format, depth);
    if (!list.length) return undefined;
    const requested = this.combo();
    if (requested && list.includes(requested)) return requested;
    if (requested) {
      const pc = parseCombo(requested, format);
      return pickCombo(list, format, pc.short, pc.shortValue);
    }
    return pickCombo(list, format);
  });

  /** giocatore corto della combinazione corrente */
  protected readonly currentShort = computed<ShortSeat | null>(() => {
    const combo = this.resolvedCombo();
    return combo ? parseCombo(combo, this.resolvedFormat()).short : null;
  });

  /**
   * Asimmetria del nodo EFFETTIVAMENTE caricato (non del formato richiesto):
   * il badge la usa per non annunciare "BB corto 12" mentre a schermo c'è
   * ancora il vecchio nodo simmetrico, nella breve finestra di caricamento.
   */
  protected readonly loadedAsym = computed(() => {
    const n = this.node();
    return n && parseFormat(n.format).asymmetric
      ? parseCombo(n.stacks, n.format)
      : null;
  });

  /** posizioni che possono essere corte a questa profondità (pill SB/BB) */
  protected readonly shortSeats = computed<ShortSeat[]>(() => {
    const format = this.resolvedFormat();
    const depth = this.resolvedDepth();
    if (!depth) return [];
    const seats = new Set<ShortSeat>();
    for (const raw of this.combosAt(format, depth)) {
      seats.add(parseCombo(raw, format).short);
    }
    return (['SB', 'BB'] as ShortSeat[]).filter((s) => seats.has(s));
  });

  /** valori del corto disponibili per la posizione corrente (per il select) */
  protected readonly shortValues = computed<ShortValueOption[]>(() => {
    const format = this.resolvedFormat();
    const depth = this.resolvedDepth();
    const seat = this.currentShort();
    if (!depth || !seat) return [];
    return this.combosAt(format, depth)
      .map((raw) => parseCombo(raw, format))
      .filter((c) => c.short === seat)
      .sort((a, b) => a.shortValue - b.shortValue)
      .map((c) => ({
        raw: c.raw,
        value: c.shortValue,
        label: formatBb(c.shortValue),
      }));
  });

  private shortIndex(): number {
    const combo = this.resolvedCombo();
    return combo ? this.shortValues().findIndex((o) => o.raw === combo) : -1;
  }
  protected readonly canPrevShort = computed(() => this.shortIndex() > 0);
  protected readonly canNextShort = computed(
    () => this.shortIndex() < this.shortValues().length - 1,
  );

  protected readonly colorMap = computed(() =>
    actionColorMap(this.node()?.actions ?? []),
  );

  /** Azioni del nodo in ordine di visualizzazione (all-in → fold). */
  protected readonly nodeActions = computed(() =>
    displayActions(this.node()?.actions ?? []),
  );

  protected readonly timeline = computed<TimelineStep[]>(() => {
    const current = this.node();
    const nodes = this.pathNodes();
    if (!current) return [];
    // gli stack nei dati sono quelli iniziali (per posizione: negli
    // asimmetrici differiscono); il residuo si ricava dai versamenti di
    // ciascuno — l'ante (dedotta dal piatto alla radice), il blind, poi il
    // betsize dell'ultima azione (importo TOTALE portato nel piatto)
    const root = nodes[0];
    const ante = root
      ? Math.max(0, (root.pot - 1.5) / root.players.length)
      : 0;
    const bets: Record<string, number> = { ...BLINDS };
    const initialStack = (pos: string) =>
      current.players.find((p) => p.position === pos)?.stack ?? current.depth;
    const remaining = (pos: string) =>
      initialStack(pos) - ante - (bets[pos] ?? 0);

    const steps: TimelineStep[] = current.history.map((code, i) => {
      const at = nodes[i];
      const pos = at?.active_position ?? '';
      const stack = remaining(pos);
      const action = at?.actions.find((a) => a.code === code);
      if (action && pos) {
        bets[pos] = Math.max(bets[pos] ?? 0, action.betsize);
      }
      return {
        index: i,
        position: pos,
        stack,
        label: action ? actionLabel(action) : code,
        colorVar: at && action ? actionColorMap(at.actions)[code] : null,
        current: false,
      };
    });

    // la casella attiva: chi decide nel nodo corrente
    const pos = current.active_position;
    steps.push({
      index: current.history.length,
      position: pos,
      stack: remaining(pos),
      label: null,
      colorVar: null,
      current: true,
    });
    return steps;
  });

  /** Mano mostrata nel pannello di dettaglio: hover momentaneo o selezione fissata. */
  protected readonly detailHand = computed(
    () => this.hoverHand() ?? this.selectedHand(),
  );

  protected readonly detail = computed(() => {
    const node = this.node();
    const hand = this.detailHand();
    const data = node && hand ? node.hands[hand] : null;
    if (!node || !hand || !data) return null;
    const colors = this.colorMap();
    const rows: DetailRow[] = displayActions(node.actions).map((a) => {
      const ev = data.ev[a.code] ?? 0;
      return {
        label: actionLabel(a),
        colorVar: colors[a.code],
        freq: formatFreq(data.freq[a.code] ?? 0),
        ev: formatEv(ev),
        evSign: ev > 0.005 ? 1 : ev < -0.005 ? -1 : 0,
      };
    });
    const reached = Object.values(data.freq).some((f) => f > 0.0005);
    return {
      hand,
      rows,
      reached,
      handEv: formatEv(data.hand_ev),
      handEvSign: data.hand_ev > 0.005 ? 1 : data.hand_ev < -0.005 ? -1 : 0,
    };
  });

  /** Pulsanti azione (e legenda): colore, etichetta e frequenza di range. */
  protected readonly actionButtons = computed(() => {
    const colors = this.colorMap();
    return this.nodeActions().map((a) => ({
      action: a,
      label: actionLabel(a),
      colorVar: colors[a.code],
      freq: formatFreq(a.total_freq),
    }));
  });

  /** celle segnaposto per lo scheletro di caricamento */
  protected readonly skeletonCells = Array.from({ length: 169 }, (_, i) => i);

  private loadSeq = 0;

  constructor() {
    this.applyStructuredData();

    // La meta serve a popolare i selettori: parte appena l'utente è loggato
    effect(() => {
      if (!this.auth.user() || this.meta() || this.metaError()) return;
      untracked(() =>
        this.preflop.getMeta().subscribe({
          next: (m) => this.meta.set(m),
          error: () => this.metaError.set(true),
        }),
      );
    });

    // Ricarica il nodo a ogni cambio di formato / stack / combo / azioni
    effect(() => {
      const meta = this.meta();
      const user = this.auth.user();
      const format = this.resolvedFormat();
      const depth = this.resolvedDepth();
      const combo = this.resolvedCombo();
      const path = this.azioni() ?? '';
      if (!meta || !user || !depth) return;
      if (parseFormat(format).asymmetric) {
        if (!combo) return; // attende che resolvedCombo sia disponibile
        // URL con combo assente o non valida: la si allinea senza ricaricare due volte
        if (this.combo() !== combo) {
          untracked(() => this.navigate(format, depth, path, combo, true));
          return;
        }
      }
      untracked(() => this.load(format, depth, path, combo));
    });

    effect(() => {
      const mano = this.mano();
      if (mano && MATRIX_HANDS.includes(mano)) this.selectedHand.set(mano);
    });

    // Dalla terza decisione chi deve agire usciva a destra dello schermo.
    effect(() => {
      this.timeline();
      afterNextRender(
        () => {
          const el = this.passi()?.nativeElement;
          if (el) el.scrollLeft = el.scrollWidth;
        },
        { injector: this.injector },
      );
    });
  }

  /**
   * Dati strutturati della pagina: FAQPage dallo stesso `faq` mostrato a
   * schermo. Rimosso su destroy, altrimenti resta nel <head> navigando altrove.
   * NB: title/description/OG/canonical li imposta già il listener globale in
   * app.config dai `data` della rotta — qui si aggiunge SOLO il JSON-LD.
   * Stesso schema di varianza.component.ts.
   */
  private applyStructuredData(): void {
    this.seo.setJsonLd('ld-tabelle-faq', {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: this.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
    this.destroyRef.onDestroy(() => this.seo.removeJsonLd('ld-tabelle-faq'));
  }

  private load(
    format: PreflopFormat,
    depth: string,
    path: string,
    combo?: string,
  ): void {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set(false);
    // nodo corrente + tutti i prefissi del percorso (etichette del breadcrumb);
    // in navigazione normale sono già tutti in cache
    const prefixes = pathPrefixes(path);
    forkJoin(
      prefixes.map((p) => this.preflop.getNode(format, depth, p, combo)),
    ).subscribe({
      next: (nodes) => {
        if (seq !== this.loadSeq) return;
        const current = nodes[nodes.length - 1];
        this.pathNodes.set(nodes);
        this.node.set(current);
        this.loading.set(false);
        this.preflop.prefetchChildren(current);
      },
      error: (err: unknown) => {
        if (seq !== this.loadSeq) return;
        const status = (err as { status?: number })?.status;
        if (status === 404 && path) {
          void this.percorsoVicino(format, depth, path, combo, seq);
          return;
        }
        this.loading.set(false);
        this.error.set(true);
      },
    });
  }

  /**
   * La sequenza non esiste identica a questa profondità, perché le taglie
   * cambiano con lo stack: si rifà con quelle più vicine, fin dove si può, e si
   * dice. Prima si tornava all'inizio della mano senza una parola.
   */
  private async percorsoVicino(
    format: PreflopFormat,
    depth: string,
    path: string,
    combo: string | undefined,
    seq: number,
  ): Promise<void> {
    const codici = path.split('-');
    let fatto = '';
    let trovati = 0;
    try {
      let nodo = await firstValueFrom(
        this.preflop.getNode(format, depth, '', combo),
      );
      for (const codice of codici) {
        const azione = azioneVicina(codice, nodo.actions);
        if (!azione || azione.is_terminal) break;
        const prossimo = fatto ? `${fatto}-${azione.code}` : azione.code;
        nodo = await firstValueFrom(
          this.preflop.getNode(format, depth, prossimo, combo),
        );
        fatto = prossimo;
        trovati++;
      }
    } catch {
      // si resta all'ultimo punto raggiunto
    }
    if (seq !== this.loadSeq) return;
    const bb = `A ${depthDisplay(depth, format)} bb`;
    this.ripiego.set({
      per: chiave(format, depth, fatto),
      testo:
        trovati === codici.length
          ? `${bb} le puntate cambiano: questa è la stessa sequenza, con le taglie più vicine.`
          : trovati
            ? `${bb} questa sequenza si ferma prima: sei all'ultimo punto che esiste.`
            : `${bb} questa sequenza non c'è: sei all'inizio della mano.`,
    });
    this.navigate(format, depth, fatto, combo, true);
  }

  private navigate(
    format: PreflopFormat,
    depth: string,
    path: string,
    combo?: string,
    replaceUrl = false,
  ): void {
    void this.router.navigate([], {
      queryParams: {
        formato: format,
        stack: depth,
        azioni: path || null,
        combo: combo ?? null,
      },
      replaceUrl,
    });
  }

  // ---- toolbar ----

  protected setBase(base: PreflopBase): void {
    const p = this.parts();
    if (base === p.base) return;
    // mantiene le varianti compatibili col nuovo gioco, scartando quelle
    // che lì non esistono (es. raise only / asimmetrico passando a Heads-Up)
    const target =
      this.findFormat(base, p.asymmetric, p.ante, p.raiseSize) ??
      this.findFormat(base, false, p.ante, p.raiseSize) ??
      this.findFormat(base, false, false, null);
    if (!target) return;
    // gioco diverso: percorso azzerato, stack equivalente mantenuto
    const depth = this.mappedDepth(target);
    this.navigate(target, depth, '', this.comboFor(target, depth));
  }

  protected toggleAnte(): void {
    const p = this.parts();
    const target =
      this.findFormat(p.base, p.asymmetric, !p.ante, p.raiseSize) ??
      this.findFormat(p.base, p.asymmetric, !p.ante, null);
    if (target) this.switchVariant(target);
  }

  protected toggleAsymmetric(): void {
    const p = this.parts();
    // gli asimmetrici non hanno raise-only: attivandoli la taglia si azzera
    const target =
      this.findFormat(p.base, !p.asymmetric, p.ante, null) ??
      this.findFormat(p.base, !p.asymmetric, false, null);
    if (!target) return;
    // l'albero cambia (stack diversi): il percorso si azzera
    const depth = this.mappedDepth(target);
    this.navigate(target, depth, '', this.comboFor(target, depth));
  }

  protected toggleRaiseOnly(): void {
    const p = this.parts();
    if (p.raiseSize) {
      this.switchVariant(composeFormat({ ...p, raiseSize: null }));
      return;
    }
    const sizes = this.sizesFor(p.base, p.asymmetric, p.ante);
    const size = sizes.includes('2x') ? '2x' : sizes[0];
    if (size) this.switchVariant(composeFormat({ ...p, raiseSize: size }));
  }

  protected setRaiseSize(size: string): void {
    const p = this.parts();
    if (size === p.raiseSize) return;
    this.switchVariant(composeFormat({ ...p, raiseSize: size }));
  }

  /** Cambio di variante (stessa famiglia): stack/combo equivalenti e percorso mantenuti. */
  private switchVariant(target: PreflopFormat): void {
    if (!this.hasFormat(target)) return;
    const depth = this.mappedDepth(target);
    const combo = this.comboFor(
      target,
      depth,
      this.currentShort() ?? undefined,
      this.currentShortValue(),
    );
    this.navigate(target, depth, this.azioni() ?? '', combo);
  }

  // ---- selettore degli stack asimmetrici ----

  protected setShortSeat(seat: ShortSeat): void {
    if (seat === this.currentShort()) return;
    const format = this.resolvedFormat();
    const depth = this.resolvedDepth();
    if (!depth) return;
    const combo = this.comboFor(format, depth, seat, this.currentShortValue());
    // cambia la situazione: il percorso si azzera
    this.navigate(format, depth, '', combo);
  }

  protected onShortChange(event: Event): void {
    this.setShortCombo((event.target as HTMLSelectElement).value);
  }

  protected stepShort(dir: -1 | 1): void {
    const next = this.shortValues()[this.shortIndex() + dir];
    if (next) this.setShortCombo(next.raw);
  }

  private setShortCombo(raw: string): void {
    if (raw === this.resolvedCombo()) return;
    // diverso stack del corto = diversa soluzione: percorso azzerato
    this.navigate(this.resolvedFormat(), this.resolvedDepth()!, '', raw);
  }

  protected currentShortValue(): number {
    const combo = this.resolvedCombo();
    return combo ? parseCombo(combo, this.resolvedFormat()).shortValue : 0;
  }

  // ---- profondità ----

  protected depthLabel(depth: string): string {
    return depthDisplay(depth, this.resolvedFormat());
  }

  protected setDepth(depth: string): void {
    if (!depth || depth === this.resolvedDepth()) return;
    const format = this.resolvedFormat();
    const combo = this.comboFor(
      format,
      depth,
      this.currentShort() ?? undefined,
      this.currentShortValue(),
    );
    // il percorso si tenta di mantenere: se a questa profondità non esiste,
    // load() ripiega sulla radice
    this.navigate(format, depth, this.azioni() ?? '', combo);
  }

  protected onDepthChange(event: Event): void {
    this.setDepth((event.target as HTMLSelectElement).value);
  }

  protected stepDepth(dir: -1 | 1): void {
    const next = this.depths()[this.depthIndex() + dir];
    if (next) this.setDepth(next);
  }

  // ---- navigazione dell'albero ----

  protected onAction(action: PreflopAction): void {
    const node = this.node();
    if (!node || action.is_terminal) return;
    const path = node.preflop_actions
      ? `${node.preflop_actions}-${action.code}`
      : action.code;
    this.navigate(
      node.format,
      node.depth_label,
      path,
      this.resolvedCombo(),
    );
  }

  /** Torna allo stato dopo le prime `count` azioni (0 = inizio mano). */
  protected crumbTo(count: number): void {
    const node = this.node();
    if (!node || count >= node.history.length) return;
    this.navigate(
      this.resolvedFormat(),
      this.resolvedDepth() ?? node.depth_label,
      node.history.slice(0, count).join('-'),
      this.resolvedCombo(),
    );
  }

  protected onHandPick(hand: string): void {
    // click sulla mano già selezionata = deseleziona
    this.selectedHand.update((curr) => (curr === hand ? null : hand));
  }

  protected retry(): void {
    const depth = this.resolvedDepth();
    if (this.metaError()) {
      this.metaError.set(false); // l'effect della meta riparte
      return;
    }
    if (depth) {
      this.load(
        this.resolvedFormat(),
        depth,
        this.azioni() ?? '',
        this.resolvedCombo(),
      );
    }
  }

  protected formatBbLabel(value: number | string): string {
    return formatBb(value);
  }

  // ---- helper privati ----

  private hasFormat(format: PreflopFormat): boolean {
    return this.formats().some((f) => f.format === format);
  }

  /** combinazioni "BTN-SB-BB" disponibili per (formato, profondità) */
  private combosAt(format: PreflopFormat, depth: string): string[] {
    return (
      this.formats().find((f) => f.format === format)?.stacksByDepth?.[depth] ??
      []
    );
  }

  /**
   * La combinazione di stack da usare per (formato, profondità): preserva
   * posizione e valore del corto quando possibile. undefined per i simmetrici.
   */
  private comboFor(
    format: PreflopFormat,
    depth: string,
    preferShort?: ShortSeat,
    preferValue?: number,
  ): string | undefined {
    if (!parseFormat(format).asymmetric) return undefined;
    const list = this.combosAt(format, depth);
    if (!list.length) return undefined;
    return pickCombo(list, format, preferShort, preferValue);
  }

  /** taglie raise-only esistenti nella meta per (gioco, asimmetrico, ante) */
  private sizesFor(
    base: PreflopBase,
    asymmetric: boolean,
    ante: boolean,
  ): string[] {
    const sizes = new Set<string>();
    for (const f of this.formats()) {
      const p = parseFormat(f.format);
      if (
        p.base === base &&
        p.asymmetric === asymmetric &&
        p.ante === ante &&
        p.raiseSize
      ) {
        sizes.add(p.raiseSize);
      }
    }
    return [...sizes].sort((a, b) => parseFloat(a) - parseFloat(b));
  }

  /**
   * Il miglior formato esistente con le varianti richieste: stessa taglia di
   * raise-only se c'è, altrimenti un'altra taglia, altrimenti albero completo.
   */
  private findFormat(
    base: PreflopBase,
    asymmetric: boolean,
    ante: boolean,
    preferredSize: string | null,
  ): PreflopFormat | null {
    const sizes = preferredSize
      ? [
          preferredSize,
          ...this.sizesFor(base, asymmetric, ante).filter(
            (s) => s !== preferredSize,
          ),
        ]
      : [];
    const candidates = [
      ...sizes.map((s) => composeFormat({ base, asymmetric, ante, raiseSize: s })),
      composeFormat({ base, asymmetric, ante, raiseSize: null }),
    ];
    return candidates.find((f) => this.hasFormat(f)) ?? null;
  }

  /**
   * La profondità del formato di destinazione equivalente a quella corrente,
   * al netto degli offset ante (es. spin 10 → spin_ante "10.17").
   */
  private mappedDepth(target: PreflopFormat): string {
    const list = this.formats().find((f) => f.format === target)?.depths ?? [];
    const current = this.resolvedDepth();
    if (!list.length) return current ?? String(DEFAULT_DEPTH);
    const baseValue = current
      ? parseFloat(current) - anteOffset(this.resolvedFormat())
      : DEFAULT_DEPTH;
    return nearestDepth(list, baseValue + anteOffset(target));
  }

  private depthIndex(): number {
    const depth = this.resolvedDepth();
    return depth ? this.depths().indexOf(depth) : -1;
  }
}

function chiave(format: string, depth: string, path: string): string {
  return `${format}|${depth}|${path}`;
}

/** ['', 'R2', 'R2-RAI'] per "R2-RAI": tutti i nodi dalla radice inclusa. */
function pathPrefixes(path: string): string[] {
  if (!path) return [''];
  const codes = path.split('-');
  return ['', ...codes.map((_, i) => codes.slice(0, i + 1).join('-'))];
}

/** La profondità della lista più vicina al valore richiesto. */
function nearestDepth(list: string[], target: number): string {
  let best = list[0];
  let bestDist = Math.abs(parseFloat(best) - target);
  for (const d of list) {
    const dist = Math.abs(parseFloat(d) - target);
    if (dist < bestDist) {
      best = d;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Sceglie una combinazione di stack dalla lista, preservando posizione e
 * valore del corto quando indicati. Default: BB corto, valore più alto
 * (combinazione più vicina al simmetrico, ingresso più morbido).
 */
function pickCombo(
  list: string[],
  format: PreflopFormat,
  preferShort?: ShortSeat,
  preferValue?: number,
): string {
  const parsed = list.map((raw) => parseCombo(raw, format));
  const choose = (pool: typeof parsed): string => {
    if (preferValue != null) {
      return pool.reduce((best, c) =>
        Math.abs(c.shortValue - preferValue) <
        Math.abs(best.shortValue - preferValue)
          ? c
          : best,
      ).raw;
    }
    // default: valore mediano del corto — uno spot rappresentativo,
    // né quasi-simmetrico (corto vicino al deep) né l'estremo cortissimo
    const sorted = [...pool].sort((a, b) => a.shortValue - b.shortValue);
    return sorted[Math.floor((sorted.length - 1) / 2)].raw;
  };
  if (preferShort) {
    const pool = parsed.filter((c) => c.short === preferShort);
    if (pool.length) return choose(pool);
  }
  const bb = parsed.filter((c) => c.short === 'BB');
  return choose(bb.length ? bb : parsed);
}
