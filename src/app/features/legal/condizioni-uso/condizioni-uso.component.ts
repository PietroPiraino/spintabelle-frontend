import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONDIZIONI_VERSIONE } from '../../../core/condizioni.constants';

/**
 * `/condizioni-uso` — le regole per usare il sito e i contenuti.
 *
 * Online dal 24/12/2026. I punti che sono scelte dell'owner e non del codice:
 * il recesso (punto 4), che cosa succede ai giorni pagati quando si sospende
 * qualcuno (punto 6) e il rimborso a chi non accetta un testo nuovo (punto 10).
 *
 * ⚠️ Ogni modifica al testo vuole una `CONDIZIONI_VERSIONE`
 * nuova e la sua copia in `docs/condizioni-uso/`: lo pretende
 * `scripts/lib/condizioni-uso.test.mjs`.
 *
 * ⚠️ I numeri del punto 5 sono quelli di `LIMITI_PREDEFINITI` nel backend
 * (`src/protezione/protezione.types.ts`): cambiarli là, o con le env su Render,
 * rende falsa questa pagina.
 */
@Component({
  selector: 'app-condizioni-uso',
  imports: [RouterLink],
  templateUrl: './condizioni-uso.component.html',
  styleUrl: './condizioni-uso.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CondizioniUsoComponent {
  protected readonly aggiornata = new Date(
    `${CONDIZIONI_VERSIONE}T12:00:00Z`,
  ).toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Rome',
  });
}
