import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HandActionView, HandView } from '../../../core/models/api.models';
import { formatBui, formatImporto } from '../../../core/services/hands.service';
import { carteNuove } from '../my-hands/hand-notation';
import { PlayingCardComponent } from './playing-card.component';
import { VERBI_AZIONE, etichettaAzione } from './replay-state';

const STRADE: Record<string, string> = {
  PREFLOP: 'Preflop',
  FLOP: 'Flop',
  TURN: 'Turn',
  RIVER: 'River',
};

/**
 * La mano da LEGGERE, strada per strada: col telefono dritto prende il posto
 * del tavolo, che lì non ci sta. Chi apre un link dalla chat vede subito carte
 * e azioni invece di un invito a girare lo schermo.
 */
@Component({
  selector: 'app-hand-lettura',
  imports: [PlayingCardComponent],
  templateUrl: './hand-lettura.component.html',
  styleUrl: './hand-lettura.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HandLetturaComponent {
  readonly mano = input.required<HandView>();

  protected readonly giocatori = computed(() => {
    const m = this.mano();
    return m.players.map((p) => ({ ...p, stack: this.importo(p.chipsIniziali) }));
  });

  protected readonly strade = computed(() => {
    const m = this.mano();
    // la spiegazione serve una volta sola, non su ogni strada
    const muta = m.streets.findIndex((s) => !s.azioni.length);
    return m.streets.map((s, i) => ({
      spiega: i === muta,
      nome: STRADE[s.strada] ?? s.strada,
      carte: carteNuove(s),
      piatto: s.strada === 'PREFLOP' ? '' : this.importo(s.pot),
      azioni: s.azioni
        .filter((a) => a.tipo !== 'ANTE')
        .map((a) => ({
          eroe: a.seat === m.heroSeat,
          chi: this.posizione(a.seat),
          cosa: this.cosa(a),
        })),
    }));
  });

  protected readonly esito = computed(() =>
    this.mano().risultati.map((r) => ({
      chi: r.seat === this.mano().heroSeat ? 'Tu' : this.posizione(r.seat),
      eroe: r.seat === this.mano().heroSeat,
      vinto: this.importo(r.vinto),
    })),
  );

  private posizione(seat: number): string {
    return this.mano().players.find((p) => p.seat === seat)?.posizione ?? `posto ${seat}`;
  }

  private cosa(a: HandActionView): string {
    const { verbo, importo } = etichettaAzione(a);
    const quanto = importo ? this.importo(importo) : '';
    return a.tipo === 'ALLIN' && verbo === VERBI_AZIONE.ALLIN && quanto
      ? `${verbo} a ${quanto}`
      : `${verbo} ${quanto}`.trim();
  }

  private importo(v: number): string {
    const m = this.mano();
    return formatBui(v, m.bigBlind) ?? formatImporto(v, m.decimali);
  }
}
