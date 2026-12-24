import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Il divieto di copia accanto ai contenuti: sotto il video aperto, nei documenti,
 * in sala. Una sorgente sola, o le tre frasi finirebbero per dire cose diverse.
 */
@Component({
  selector: 'app-divieto-copia',
  template: `Solo per il tuo studio: vietato registrare, copiare o condividere.`,
  styles: `
    :host {
      display: block;
      font-size: 0.85rem;
      line-height: 1.45;
      color: var(--text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DivietoCopiaComponent {}
