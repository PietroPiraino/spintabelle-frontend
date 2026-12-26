import { HttpErrorResponse } from '@angular/common/http';

/** Estrae un messaggio leggibile da un errore API (NestJS / class-validator). */
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 429) {
      // Due 429 diversi: il limite di aperture dell'archivio dice quando si
      // sblocca la prossima, e va letto per intero; quello generico di Nest è
      // una frase in inglese che all'utente non dice niente.
      if (err.error?.code === 'LIMITE' && typeof err.error.message === 'string') {
        return err.error.message;
      }
      return 'Troppi tentativi: riprova tra qualche minuto.';
    }
    if (err.status === 0) {
      return 'Impossibile raggiungere il server. Controlla la connessione.';
    }
    const message: unknown = err.error?.message;
    // La frase standard di Nest su un guasto non previsto: è in inglese e non
    // dice niente a chi legge.
    if (message === 'Internal server error') return fallback;
    if (Array.isArray(message)) return message.join(' · ');
    if (typeof message === 'string') return message;
  }
  return fallback;
}
