import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  DrillQuestionAction,
  PreflopNode,
} from '../../../core/models/api.models';
import { DrillService } from '../../../core/services/drill.service';
import { PreflopService } from '../../../core/services/preflop.service';
import { parametriTabella } from '../../tables/collegamenti';
import { depthDisplay } from '../../tables/preflop-display';
import {
  SPOT_TYPE_LABELS,
  drillActionLabel,
  drillColorMap,
  formatLabel,
} from '../drill-display';
import { DrillFeedbackComponent } from './drill-feedback/drill-feedback.component';
import { PokerTableComponent } from '../poker-table/poker-table.component';

@Component({
  selector: 'app-drill-runner',
  imports: [PokerTableComponent, DrillFeedbackComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './drill-runner.component.html',
  styleUrl: './drill-runner.component.scss',
})
export class DrillRunnerComponent {
  protected readonly drill = inject(DrillService);
  private readonly preflop = inject(PreflopService);
  private readonly router = inject(Router);

  /** nodo completo rifetchato per il reveal (con la strategia di tutte le mani) */
  protected readonly feedbackNode = signal<PreflopNode | null>(null);
  private feedbackFor = '';

  protected readonly colorMap = computed<Record<string, string>>(() => {
    const q = this.drill.question();
    return q ? drillColorMap(q.actions) : {};
  });

  protected readonly heroStack = computed<number | null>(() => {
    const q = this.drill.question();
    if (!q) return null;
    return q.players.find((p) => p.position === q.activePosition)?.stack ?? null;
  });

  protected readonly spotLabel = computed(() => {
    const q = this.drill.question();
    return q ? SPOT_TYPE_LABELS[q.spotType] : '';
  });

  protected readonly tableLabel = computed(() => {
    const q = this.drill.question();
    return q ? formatLabel(q.format) : '';
  });

  protected readonly depthLabel = computed(() => {
    const q = this.drill.question();
    return q ? depthDisplay(q.depthLabel, q.format) : '';
  });

  /** in feedback: l'azione scelta dall'eroe, mostrata sul suo posto al tavolo */
  protected readonly heroChoice = computed<string | null>(() => {
    if (this.drill.phase() !== 'feedback') return null;
    const r = this.drill.lastResult();
    const q = this.drill.question();
    if (!r || !q) return null;
    const a = q.actions.find((x) => x.code === r.chosenCode);
    return a ? drillActionLabel(a) : r.chosenCode;
  });

  protected readonly tabella = computed(() => {
    const q = this.drill.question();
    return q ? parametriTabella(q) : null;
  });

  /** L'esito, per chi ascolta la pagina invece di guardarla. */
  protected readonly esito = computed(() => {
    const r = this.drill.phase() === 'feedback' ? this.drill.lastResult() : null;
    if (!r) return '';
    if (r.correct) return 'Corretto.';
    const a = this.drill.question()?.actions.find((x) => x.code === r.bestCode);
    return `Sbagliato: la giocata migliore è ${a ? drillActionLabel(a) : r.bestCode}.`;
  });

  private readonly injector = inject(Injector);
  private readonly domanda = viewChild<ElementRef<HTMLElement>>('domanda');
  private readonly avanti = viewChild<ElementRef<HTMLElement>>('avanti');

  constructor() {
    // Il fuoco segue la mano: dopo la risposta «Prossima mano» veniva dopo le
    // 169 caselle della griglia. ⚠️ `preventScroll`: la pagina resta ferma.
    effect(() => {
      const fase = this.drill.phase();
      if (fase !== 'answering' && fase !== 'feedback') return;
      afterNextRender(
        () =>
          (fase === 'feedback' ? this.avanti() : this.domanda())
            ?.nativeElement.focus({ preventScroll: true }),
        { injector: this.injector },
      );
    });

    // niente da giocare (ingresso diretto, o ritorno dopo «Termina») → configurazione
    effect(() => {
      const phase = this.drill.phase();
      if (phase === 'idle' && !this.drill.errorMsg()) {
        untracked(() =>
          this.router.navigate(['/allenamento'], { replaceUrl: true }),
        );
      }
    });

    // sessione conclusa → schermata risultati
    effect(() => {
      if (this.drill.phase() === 'finished') {
        untracked(() => this.router.navigate(['/allenamento/risultati']));
      }
    });

    // reveal: rifetch del nodo completo quando si entra nel feedback
    effect(() => {
      const phase = this.drill.phase();
      const q = this.drill.question();
      if (phase !== 'feedback' || !q) return;
      if (this.feedbackFor === q.questionId) return;
      this.feedbackFor = q.questionId;
      const stacks = q.format.includes('_asymmetric') ? q.stacks : undefined;
      untracked(() => {
        this.feedbackNode.set(null);
        this.preflop
          .getNode(q.format, q.depthLabel, q.preflopActions, stacks)
          .subscribe({
            next: (n) => this.feedbackNode.set(n),
            error: () => this.feedbackNode.set(null),
          });
      });
    });
  }

  /** 1-9 per rispondere, Invio o spazio per andare avanti. */
  @HostListener('document:keydown', ['$event'])
  protected onTasto(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey)
      return;
    const su = e.target instanceof Element ? e.target : null;
    if (su?.closest('input, textarea, select, dialog')) return;
    const fase = this.drill.phase();
    if (fase === 'answering' && /^[1-9]$/.test(e.key)) {
      const azione = this.drill.question()?.actions[Number(e.key) - 1];
      if (azione) this.onAnswer(azione.code);
      return;
    }
    // Su un pulsante o un collegamento Invio fa già il suo mestiere.
    if (
      fase === 'feedback' &&
      (e.key === 'Enter' || e.key === ' ') &&
      !su?.closest('a, button')
    ) {
      e.preventDefault();
      this.onNext();
    }
  }

  protected actionLabel(a: DrillQuestionAction): string {
    return drillActionLabel(a);
  }

  protected onAnswer(code: string): void {
    this.drill.answer(code);
  }

  protected onNext(): void {
    this.feedbackNode.set(null);
    this.drill.advance();
  }

  protected onQuit(): void {
    // Prima si lascia la pagina: azzerando lo stato qui, la guardia sull'ingresso
    // senza sessione porterebbe alla configurazione invece che ai risultati.
    void this.router
      .navigate(['/allenamento/risultati'], { replaceUrl: true })
      .then(() => this.drill.termina());
  }

  protected backToConfig(): void {
    this.drill.reset();
    void this.router.navigate(['/allenamento']);
  }
}
