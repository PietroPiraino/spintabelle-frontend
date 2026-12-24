import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { apiErrorMessage } from '../../../core/utils/http-error';
import { CondizioniCheckComponent } from './condizioni-check.component';

/**
 * La richiesta di accettare le condizioni d'uso davanti a un contenuto: la vede
 * chi si è iscritto prima che esistessero, o ha accettato un testo più vecchio.
 * Vive dentro una modale (lezioni, documenti) o nella sala live.
 *
 * ⚠️ Il divieto è scritto QUI per intero e non solo nella pagina collegata: ciò
 * che conta poter dimostrare è che la persona l'ha avuto davanti.
 */
@Component({
  selector: 'app-condizioni-accetta',
  imports: [CondizioniCheckComponent],
  template: `
    @if (aggiornate()) {
      <p>
        Le condizioni d'uso sono cambiate: per continuare devi accettare il testo
        nuovo.
      </p>
    }
    <p>
      Lezioni, documenti e live servono al tuo studio personale.
      <strong
        >È vietato registrarli, copiarli, condividerli o far usare il tuo account
        ad altri.</strong
      >
      Chi lo fa perde l'accesso e risponde dei danni.
    </p>
    <app-condizioni-check [(accettate)]="accettate" />
    @if (errore(); as e) {
      <div class="form-feedback is-error" role="alert">{{ e }}</div>
    }
    <button
      type="button"
      class="btn btn--primary"
      [attr.aria-disabled]="!accettate() || invio() ? 'true' : null"
      (click)="conferma()"
    >
      {{ invio() ? 'Attendi…' : azione() }}
    </button>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.9rem;
      text-align: left;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CondizioniAccettaComponent {
  private readonly auth = inject(AuthService);

  /** Cosa succede dopo: «Accetta e guarda», «Accetta e scarica»… */
  readonly azione = input('Accetta e continua');
  readonly fatto = output<void>();

  protected readonly accettate = signal(false);
  protected readonly invio = signal(false);
  protected readonly errore = signal<string | null>(null);
  protected readonly aggiornate = computed(
    () => !!this.auth.user()?.condizioniUsoVersione,
  );

  protected conferma(): void {
    if (!this.accettate() || this.invio()) return;
    this.invio.set(true);
    this.errore.set(null);
    this.auth.accettaCondizioni().subscribe({
      next: () => this.fatto.emit(),
      error: (err: unknown) => {
        this.invio.set(false);
        this.errore.set(
          apiErrorMessage(err, "L'accettazione non è stata salvata. Riprova."),
        );
      },
    });
  }
}
