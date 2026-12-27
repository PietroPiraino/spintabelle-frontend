/**
 * Il blocco «Prossimo passo» in coda a un articolo.
 *
 * ⚠️ Vive due volte: qui e in `functions/lib/render-news.mjs`, che compone la
 * pagina letta da Google e da chi arriva. `scripts/lib/prossimo-passo.test.mjs`
 * confronta le due (importa questo file da Node: niente import).
 */
export const PASSO_NEWS = {
  titolo: 'Studia il formato con noi',
  testo:
    'Best Fish Forever è la scuola italiana di poker per Spin & Go e Twister. Le tabelle preflop e gli esercizi di allenamento sono gratuiti.',
  passi: [
    { etichetta: 'Apri le tabelle', percorso: '/tabelle' },
    { etichetta: 'Allenati', percorso: '/allenamento' },
  ],
  nota: 'Basta un account gratuito.',
} as const;
