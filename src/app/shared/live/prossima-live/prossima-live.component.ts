import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProssimaLiveService } from './prossima-live';

/**
 * La riga «Prossima lezione dal vivo». Non occupa spazio finché non ha qualcosa
 * da dire: chi la usa le riserva il posto, o la mette dove non spinge niente.
 */
@Component({
  selector: 'app-prossima-live',
  imports: [RouterLink],
  template: `
    @if (live.vista(); as v) {
      <a class="pl" [routerLink]="v.link" [attr.data-stato]="v.stato">
        <span class="pl__punto" aria-hidden="true"></span>
        <span class="pl__testo">
          <strong>{{ v.capo }}</strong>
          <span aria-hidden="true"> · </span>{{ v.resto }}
        </span>
        @if (v.azione) {
          <span class="pl__azione">{{ v.azione }}</span>
        }
      </a>
    } @else if (vuoto() && live.pronta()) {
      <p class="pl-vuoto">{{ vuoto() }}</p>
    }
  `,
  styleUrl: './prossima-live.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProssimaLiveComponent {
  protected readonly live = inject(ProssimaLiveService);

  /** Cosa scrivere quando non c'è nessuna lezione; senza, non si scrive niente. */
  readonly vuoto = input<string | null>(null);

  constructor() {
    this.live.aggiorna();
  }
}
