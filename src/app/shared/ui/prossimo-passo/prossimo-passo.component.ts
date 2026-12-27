import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

export interface Passo {
  etichetta: string;
  percorso: string;
  params?: Record<string, string>;
}

/**
 * Cosa fare dopo aver letto una pagina pubblica: chi non ha un account passa
 * dalla registrazione e poi atterra lì, chi ce l'ha ci va diretto.
 *
 * ⚠️ Stesso testo e stesso ingombro nei due casi: la pagina è prerenderizzata
 * nella versione anonima, e all'arrivo della sessione niente deve spostarsi.
 * ⚠️ Stili GLOBALI (`styles/_prossimo-passo.scss`): lo stesso blocco lo compone
 * anche il server di bordo per le news, che gli attributi di Angular non li ha.
 */
@Component({
  selector: 'app-prossimo-passo',
  imports: [RouterLink],
  template: `
    <aside class="passo">
      <p class="passo__titolo">{{ titolo() }}</p>
      <p class="passo__testo">{{ testo() }}</p>
      <div class="passo__azioni">
        @for (p of passi(); track p.etichetta; let primo = $first) {
          @if (auth.isAuthenticated()) {
            <a
              [routerLink]="p.percorso"
              [queryParams]="p.params ?? null"
              class="btn btn--sm"
              [class.btn--primary]="primo"
              [class.btn--ghost]="!primo"
              >{{ p.etichetta }}</a
            >
          } @else {
            <a
              routerLink="/registrazione"
              [queryParams]="{ redirect: dove(p) }"
              rel="nofollow"
              class="btn btn--sm"
              [class.btn--primary]="primo"
              [class.btn--ghost]="!primo"
              >{{ p.etichetta }}</a
            >
          }
        }
        <span class="passo__nota">{{ auth.isAuthenticated() ? '' : nota() }}</span>
      </div>
    </aside>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProssimoPassoComponent {
  protected readonly auth = inject(AuthService);

  readonly titolo = input.required<string>();
  readonly testo = input.required<string>();
  readonly passi = input.required<readonly Passo[]>();
  readonly nota = input('Basta un account gratuito.');

  protected dove(p: Passo): string {
    return p.params
      ? `${p.percorso}?${new URLSearchParams(p.params).toString()}`
      : p.percorso;
  }
}
