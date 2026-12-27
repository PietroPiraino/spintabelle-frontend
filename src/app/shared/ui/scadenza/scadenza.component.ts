import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  SCADENZA_VICINA_GIORNI,
  giorniResidui,
} from '../../../features/account/account.types';

/**
 * «Il tuo abbonamento finisce il…», negli ultimi 7 giorni. La data è già nel
 * profilo: nessuna chiamata, e la riga nasce insieme alla pagina.
 */
@Component({
  selector: 'app-scadenza',
  imports: [DatePipe, RouterLink],
  template: `
    @if (data(); as d) {
      <p class="scadenza">
        Il tuo abbonamento finisce il
        <strong>{{ d | date: 'd MMMM' }}</strong
        >.
        <a routerLink="/abbonati">Rinnova</a>
      </p>
    }
  `,
  styles: `
    .scadenza {
      margin-bottom: 1.5rem;
      padding: 0.7rem 1rem;
      border-left: 3px solid var(--copper-500);
      border-radius: var(--radius-sm);
      background: var(--surface-1);
      line-height: 1.5;
    }
    a {
      color: var(--copper-testo);
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScadenzaComponent {
  private readonly auth = inject(AuthService);

  protected readonly data = computed(() => {
    const u = this.auth.user();
    // Solo i ruoli che scadono: sugli altri una data rimasta non vuol dire niente.
    if (u?.role !== 'SQUALO' && u?.role !== 'PESCE_ROSSO') return null;
    const giorni = giorniResidui(u.subscriptionExpiresAt, new Date());
    return giorni !== null && giorni >= 0 && giorni <= SCADENZA_VICINA_GIORNI
      ? u.subscriptionExpiresAt!
      : null;
  });
}
