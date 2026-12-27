import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  DatiPagamento,
  SubscriptionRequest,
} from '../../../core/models/api.models';
import { SubscriptionsService } from '../../../core/services/subscriptions.service';
import { copiaTesto } from '../../../core/utils/copia-testo';
import { apiErrorMessage } from '../../../core/utils/http-error';
import { formattaEur } from '../../../features/admin/denaro';
import { metodoPagamentoLabel } from '../../../features/admin/metodo-pagamento';

/**
 * I dati per pagare, uguali in /abbonati, in /account e nell'email. «Ho pagato»
 * è ciò che avvisa la scuola: finché non si preme, la richiesta resta *da
 * pagare* e dopo 7 giorni si chiude.
 */
@Component({
  selector: 'app-pagamento',
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: './pagamento.component.html',
  styleUrl: './pagamento.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagamentoComponent {
  private readonly subs = inject(SubscriptionsService);

  readonly dati = input.required<DatiPagamento>();
  /** La richiesta aggiornata, dopo «Ho pagato». */
  readonly pagato = output<SubscriptionRequest>();
  /** Il server dice che la richiesta non c'è più: chi ospita la scheda rilegge. */
  readonly sparita = output<void>();

  private readonly titolo = viewChild.required<ElementRef<HTMLElement>>('titolo');

  protected readonly riferimento = new FormControl('', { nonNullable: true });
  protected readonly invio = signal(false);
  protected readonly errore = signal<string | null>(null);
  protected readonly copiato = signal<string | null>(null);

  protected readonly metodo = computed(() =>
    metodoPagamentoLabel(this.dati().metodo),
  );

  /** ⚠️ `copia` è ciò che si incolla: l'importo va senza simbolo dell'euro. */
  protected readonly righe = computed(() => {
    const d = this.dati();
    return [
      {
        nome: 'Importo',
        valore: formattaEur(d.importoEur),
        copia: d.importoEur.toFixed(2).replace('.', ','),
      },
      { nome: `A (${this.metodo()})`, valore: d.destinatario, copia: d.destinatario },
      { nome: 'Causale', valore: d.causale, copia: d.causale },
    ];
  });

  /** Porta il fuoco sulla scheda appena nata. */
  mettiFuoco(): void {
    this.titolo().nativeElement.focus();
  }

  protected async copia(nome: string, testo: string): Promise<void> {
    this.copiato.set((await copiaTesto(testo)) ? nome : null);
  }

  protected hoPagato(): void {
    if (this.invio()) return;
    this.invio.set(true);
    this.errore.set(null);
    this.subs.dichiaraPagamento(this.riferimento.value.trim()).subscribe({
      next: (r) => {
        this.invio.set(false);
        this.pagato.emit(r);
      },
      error: (err: { status?: number }) => {
        this.invio.set(false);
        this.errore.set(apiErrorMessage(err, 'Non siamo riusciti ad avvisare la scuola. Riprova.'));
        if (err?.status === 409) this.sparita.emit();
      },
    });
  }
}
