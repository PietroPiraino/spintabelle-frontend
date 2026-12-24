import {
  ChangeDetectionStrategy,
  Component,
  inject,
  model,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

/**
 * La casella «accetto le condizioni d'uso» prima di un acquisto. Compare solo a
 * chi non ha ancora accettato la versione corrente: di solito gli iscritti di
 * prima che le condizioni esistessero.
 *
 * ⚠️ Nasce SEMPRE non spuntata. La registrazione vera la fa chi compra, con
 * `auth.accettaCondizioni()` prima dell'acquisto: qui si raccoglie la scelta.
 */
@Component({
  selector: 'app-condizioni-check',
  imports: [RouterLink],
  template: `
    @if (auth.condizioniDaAccettare()) {
      <label class="check condizioni-check">
        <input
          type="checkbox"
          [checked]="accettate()"
          (change)="accettate.set($any($event.target).checked)"
        />
        <span>
          Ho letto e accetto le
          <a routerLink="/condizioni-uso" target="_blank" rel="noopener"
            >Condizioni d'uso</a
          >.
        </span>
      </label>
    }
  `,
  styles: `
    .condizioni-check {
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
      min-height: 44px;
      cursor: pointer;

      input {
        flex: none;
        width: 17px;
        height: 17px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CondizioniCheckComponent {
  protected readonly auth = inject(AuthService);
  readonly accettate = model(false);
}
