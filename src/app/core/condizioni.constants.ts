/**
 * Versione delle condizioni d'uso, cioè la data del testo in
 * `features/legal/condizioni-uso/`. Viaggia col consenso: il server salva QUALE
 * testo una persona ha accettato.
 *
 * ⚠️ Cambiando il testo si cambia questa data, e chi ha accettato la versione
 * vecchia si vede richiedere l'accettazione alla prima lezione, al primo
 * documento, alla prima live o al primo acquisto.
 * ⚠️ La stessa data va aggiunta PRIMA nel backend (`CONDIZIONI_VERSIONI`), o
 * l'accettazione risponde 400. E il testo va archiviato in `docs/condizioni-uso/`:
 * `scripts/lib/condizioni-uso.test.mjs` dice cosa manca.
 */
export const CONDIZIONI_VERSIONE = '2026-12-24';
