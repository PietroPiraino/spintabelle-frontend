/**
 * Le pagine a cui si torna dopo essersi registrati: la destinazione passa dal
 * modulo al link di conferma, che si apre spesso in un altro browser.
 *
 * ⚠️ Stesso elenco di `backend/src/common/config/destinazioni.ts`: il server
 * ignora ciò che non riconosce, quindi una pagina aggiunta solo qui si perde in
 * silenzio. Lo confronta `scripts/lib/destinazioni.test.mjs`, che importa questo
 * file da Node: niente import.
 */
export const PAGINE_DESTINAZIONE = [
  'tabelle',
  'allenamento',
  'lezioni',
  'live',
  'docs',
  'abbonati',
  'negozio',
  'affiliazioni',
  'replayer',
  'mie-mani',
  'awards',
] as const;

type Pagina = (typeof PAGINE_DESTINAZIONE)[number];

const FORMA = new RegExp(
  `^/(${PAGINE_DESTINAZIONE.join('|')})(/[A-Za-z0-9-]+)*/?(\\?[A-Za-z0-9_.,=&%+-]*)?$`,
);

/** La destinazione, se è una delle pagine in elenco; altrimenti `null`. */
export function destinazioneAmmessa(raw: string | null | undefined): string | null {
  return raw && raw.length <= 300 && FORMA.test(raw) ? raw : null;
}

const INVITI: Record<Pagina, string> = {
  tabelle: 'Accedi e apri le tabelle',
  allenamento: 'Accedi e allenati',
  lezioni: 'Accedi e vai alle lezioni',
  live: 'Accedi e vai alle live',
  docs: 'Accedi e vai ai materiali',
  abbonati: "Accedi e completa l'abbonamento",
  negozio: 'Accedi e torna al Negozio',
  affiliazioni: 'Accedi e torna alle affiliazioni',
  replayer: 'Accedi e torna al Replayer',
  'mie-mani': 'Accedi e vai alle tue mani',
  awards: 'Accedi e vai ai premi',
};

/** Il testo del pulsante che riporta a quella pagina. */
export function invitoDestinazione(dove: string): string {
  const pagina = dove.split(/[/?]/)[1] as Pagina;
  return INVITI[pagina] ?? 'Accedi ora';
}
