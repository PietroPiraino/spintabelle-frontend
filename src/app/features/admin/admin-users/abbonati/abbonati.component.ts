import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AbbonatoView, ElencoAbbonati } from '../../../../core/models/api.models';
import { AdminUsersService } from '../../../../core/services/admin-users.service';
import { apiErrorMessage } from '../../../../core/utils/http-error';
import {
  FiltroComponent,
  VoceFiltro,
} from '../../../../shared/ui/filtro/filtro.component';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';

const GIORNO_MS = 86_400_000;

type Entro = 'tutti' | '7' | '30';
type Ordine = 'scadenza' | 'accesso';

/**
 * Scheda «Abbonati»: chi è abbonato adesso e chi ha smesso da poco.
 *
 * ⚠️ Solo FATTI: date e numeri. Niente punteggi, niente colori che giudicano,
 * niente «a rischio». È il perimetro scritto nel registro dei trattamenti (note
 * ad A11 e A12 del 27/12/2026), non una scelta di grafica.
 *
 * ⚠️ Nessuna paginazione: sono le persone che pagano, e un elenco letto a metà
 * nasconderebbe proprio chi sta per scadere.
 */
@Component({
  selector: 'app-admin-abbonati',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    ReactiveFormsModule,
    FiltroComponent,
    IconComponent,
    ModalComponent,
  ],
  templateUrl: './abbonati.component.html',
  styleUrls: [
    '../../admin-shared.scss',
    '../../admin-table.scss',
    '../../admin-modale.scss',
    './abbonati.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AbbonatiComponent {
  private readonly api = inject(AdminUsersService);
  private readonly fb = inject(FormBuilder);

  /** `?entro=7`: ci arriva la tessera «In scadenza» della Panoramica. */
  readonly entroIniziale = input<string | undefined>(undefined);
  /** Apre la scheda completa dell'iscritto, che vive nel componente padre. */
  readonly apri = output<AbbonatoView>();

  protected readonly elenco = signal<ElencoAbbonati | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly feedback = signal<string | null>(null);
  private seq = 0;

  protected readonly entro = signal<Entro>('tutti');
  protected readonly ordine = signal<Ordine>('scadenza');
  protected readonly ricerca = signal('');

  constructor() {
    this.carica();
    effect(() => {
      const v = this.entroIniziale();
      this.entro.set(v === '7' || v === '30' ? v : 'tutti');
    });
  }

  carica(): void {
    const seq = ++this.seq;
    this.loading.set(true);
    this.error.set(null);
    this.api.abbonati().subscribe({
      next: (e) => {
        if (seq !== this.seq) return;
        this.elenco.set(e);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (seq !== this.seq) return;
        this.loading.set(false);
        this.error.set(
          apiErrorMessage(err, 'Caricamento abbonati non riuscito.'),
        );
      },
    });
  }

  // ── Elenco ───────────────────────────────────────────────────────────────

  private corrisponde(r: AbbonatoView): boolean {
    const q = this.ricerca().trim().toLowerCase();
    return !q || `${r.email} ${r.nickname ?? ''}`.toLowerCase().includes(q);
  }

  private scadeEntro(r: AbbonatoView, giorni: number): boolean {
    return (
      !!r.scadeIl &&
      new Date(r.scadeIl).getTime() <= Date.now() + giorni * GIORNO_MS
    );
  }

  protected readonly vociEntro = computed<readonly VoceFiltro<Entro>[]>(() => {
    const a = this.elenco()?.attivi ?? [];
    return [
      { valore: 'tutti', etichetta: 'Tutti', conteggio: a.length },
      {
        valore: '7',
        etichetta: 'Scadono entro 7 giorni',
        conteggio: a.filter((r) => this.scadeEntro(r, 7)).length,
      },
      {
        valore: '30',
        etichetta: 'Entro 30',
        conteggio: a.filter((r) => this.scadeEntro(r, 30)).length,
      },
    ];
  });

  /**
   * ⚠️ Chi non ha una data va in FONDO in entrambi gli ordini: «senza scadenza»
   * non è una scadenza vicina, e «mai entrato» non si confronta con una data.
   */
  private ordinate(righe: AbbonatoView[]): AbbonatoView[] {
    const chiave = (r: AbbonatoView) =>
      this.ordine() === 'scadenza' ? r.scadeIl : r.ultimoAccesso;
    const ms = (v: string | null) => (v ? new Date(v).getTime() : Infinity);
    return [...righe].sort((a, b) => ms(chiave(a)) - ms(chiave(b)));
  }

  protected readonly attivi = computed(() => {
    const giorni = this.entro() === 'tutti' ? null : Number(this.entro());
    return this.ordinate(
      (this.elenco()?.attivi ?? []).filter(
        (r) =>
          this.corrisponde(r) && (giorni === null || this.scadeEntro(r, giorni)),
      ),
    );
  });

  /** ⚠️ Fuori dal filtro «scadono entro»: sono già scaduti. */
  protected readonly scaduti = computed(() =>
    this.entro() === 'tutti'
      ? (this.elenco()?.scaduti ?? []).filter((r) => this.corrisponde(r))
      : [],
  );

  protected nome(r: AbbonatoView): string {
    return r.nickname || r.email;
  }

  // ── Giorni in più a tutti ────────────────────────────────────────────────

  protected readonly giorniAperto = signal(false);
  protected readonly confermaGiorni = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erroreGiorni = signal<string | null>(null);
  /** L'elenco com'era all'apertura: è quello che si conferma. */
  protected readonly destinatari = signal<AbbonatoView[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    giorni: [
      15 as number | null,
      [Validators.required, Validators.min(1), Validators.max(60)],
    ],
    motivo: [
      '',
      [Validators.required, Validators.minLength(3), Validators.maxLength(200)],
    ],
    avvisa: [true],
  });
  private readonly valori = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue() as Record<string, unknown>,
  });
  protected readonly sporco = computed(
    () => !!(this.valori()['motivo'] as string | undefined)?.trim(),
  );
  /** I giorni digitati, se sono un numero ammesso. */
  protected readonly giorni = computed(() => {
    const g = this.valori()['giorni'] as number | null;
    return g !== null && Number.isInteger(g) && g >= 1 && g <= 60 ? g : null;
  });

  protected apriGiorni(): void {
    this.form.reset({ giorni: 15, motivo: '', avvisa: true });
    this.destinatari.set(
      (this.elenco()?.attivi ?? []).filter((r) => r.scadeIl),
    );
    this.erroreGiorni.set(null);
    this.confermaGiorni.set(false);
    this.feedback.set(null);
    this.giorniAperto.set(true);
  }

  protected chiudiGiorni(): void {
    this.giorniAperto.set(false);
    this.confermaGiorni.set(false);
  }

  /** La stessa somma del server: millisecondi, non giorni di calendario. */
  protected nuovaScadenza(r: AbbonatoView, giorni: number): Date {
    return new Date(new Date(r.scadeIl!).getTime() + giorni * GIORNO_MS);
  }

  protected chiediConferma(): void {
    if (this.form.invalid || this.giorni() === null) {
      this.form.markAllAsTouched();
      this.erroreGiorni.set(
        'Servono da 1 a 60 giorni e un motivo di almeno 3 lettere.',
      );
      return;
    }
    this.erroreGiorni.set(null);
    this.confermaGiorni.set(true);
  }

  protected aggiungi(): void {
    const giorni = this.giorni();
    if (giorni === null || this.salvando()) return;
    const { motivo, avvisa } = this.form.getRawValue();
    this.salvando.set(true);
    this.erroreGiorni.set(null);
    this.api
      .giorniExtra({
        giorni,
        motivo: motivo.trim(),
        avvisa,
        iscritti: this.destinatari().map((r) => ({
          id: r.id,
          scadeIl: r.scadeIl!,
        })),
      })
      .subscribe({
        next: (e) => {
          this.salvando.set(false);
          this.chiudiGiorni();
          const n = e.aggiornati.length;
          this.feedback.set(
            [
              n === 1
                ? `${giorni} giorni in più a 1 abbonato.`
                : `${giorni} giorni in più a ${n} abbonati.`,
              avvisa ? 'Le email sono in partenza.' : '',
              e.saltati
                ? `${e.saltati} con la data cambiata nel frattempo: non toccati.`
                : '',
            ]
              .filter(Boolean)
              .join(' '),
          );
          this.carica();
        },
        error: (err: unknown) => {
          this.salvando.set(false);
          // La conferma si disarma: se le date sono cambiate, riprovare
          // uguale non può riuscire.
          this.confermaGiorni.set(false);
          this.erroreGiorni.set(
            apiErrorMessage(err, 'Non riesco ad aggiungere i giorni.'),
          );
        },
      });
  }
}
