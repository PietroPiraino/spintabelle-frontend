import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { LiveSession } from '../../../core/models/api.models';
import { scaricaBlob } from '../../../core/utils/scarica-blob';
import { IconComponent } from '../../ui/icon/icon.component';
import { ModalComponent } from '../../ui/modal/modal.component';
import { fileCalendario, linkGoogleCalendar } from '../calendario';

/** «Aggiungi al calendario», per una lezione o per tutte quelle in programma. */
@Component({
  selector: 'app-calendario-live',
  imports: [IconComponent, ModalComponent],
  template: `
    <app-modal titolo="Aggiungi al calendario" taglia="stretta" (chiusa)="chiuso.emit()">
      <div class="cal">
        @if (sola(); as s) {
          <p class="cal__cosa">{{ s.title }}</p>
        } @else {
          <p class="cal__cosa">
            Le {{ sessioni().length }} lezioni in programma, tutte insieme.
          </p>
        }
        <button type="button" class="btn btn--primary" (click)="scarica()">
          <app-icon name="calendar-days" [size]="18" />
          Apri nel calendario
        </button>
        @if (google(); as url) {
          <a class="btn btn--ghost" [href]="url" target="_blank" rel="noopener">
            Usa Google Calendar
          </a>
        }
        <p class="cal__nota">
          Il file va bene per iPhone, Mac, Outlook e quasi tutti i calendari:
          aprilo e conferma. Il telefono ti avvisa 30 minuti prima.
        </p>
        <p class="cal__nota">
          <strong>Se spostiamo una lezione il tuo calendario non cambia da solo</strong>:
          fa fede questa pagina.
        </p>
      </div>
    </app-modal>
  `,
  styles: `
    .cal {
      display: grid;
      gap: 0.9rem;
    }
    .cal__cosa {
      font-weight: 600;
    }
    .cal__nota {
      font-size: 0.9rem;
      color: var(--text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarioLiveComponent {
  readonly sessioni = input.required<readonly LiveSession[]>();
  readonly chiuso = output<void>();

  protected readonly sola = computed(() =>
    this.sessioni().length === 1 ? this.sessioni()[0] : null,
  );
  /** Google Calendar accetta un evento alla volta. */
  protected readonly google = computed(() => {
    const s = this.sola();
    return s ? linkGoogleCalendar(s) : null;
  });

  protected scarica(): void {
    const testo = fileCalendario(this.sessioni(), Date.now());
    scaricaBlob(
      new Blob([testo], { type: 'text/calendar;charset=utf-8' }),
      this.sola() ? 'lezione-best-fish-forever.ics' : 'live-best-fish-forever.ics',
    );
  }
}
