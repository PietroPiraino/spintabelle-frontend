import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Nomi delle icone disponibili (sala live + dashboard admin + condivisione).
 *
 * ⚠️ **È una tupla a runtime e non una union scritta a mano**, e il tipo si
 * deriva da qui (idioma `NEWS_STATUSES` / `AFFILIATION_STATUSES`: una sola
 * fonte di verità). Il motivo è una regola che questo file non può far
 * rispettare da solo: **un nome nuovo vuole ANCHE il suo ramo `@case`**, e
 * dimenticarlo fallisce in modo *muto* — un `<svg>` vuoto, nessun errore di
 * compilazione, nessun test rosso. L'unica prova possibile è una spec che
 * itera su TUTTI i nomi, e una union TypeScript non esiste a runtime.
 * Un elenco ricopiato a mano nella spec tornerebbe a divergere in silenzio
 * (il membro nuovo non verrebbe provato: esattamente il buco da chiudere).
 */
export const ICON_NAMES = [
  'mic',
  'mic-off',
  'video',
  'video-off',
  'screen-share',
  'maximize',
  'users',
  'log-out',
  // «Chiudi la live per tutti»: NON `log-out`, che è l'icona di uscita e
  // faceva leggere quel comando come «esco io» (incidente del 12/10/2026).
  'power',
  'record',
  'square',
  'radio',
  'hand',
  'bell',
  'bell-off',
  'refresh',
  'info',
  'alert-triangle',
  'check',
  'copy',
  // sidebar admin
  'layout-dashboard',
  'graduation-cap',
  'newspaper',
  'file-text',
  'shopping-bag',
  'inbox',
  'percent',
  'link-2',
  'activity',
  'hand-coins',
  'calendar-days',
  'bar-chart-3',
  'scroll-text',
  'pen-tool',
  'chevron-down',
  // cruscotto Fonti della redazione
  'rss',
  // condivisione degli articoli (in fondo a /news/<slug>)
  'whatsapp',
  'telegram',
  'facebook',
  'lock',
  // comandi del replayer delle mani
  'play',
  'pause',
  'arrow-left',
  'arrow-right',
  'arrow-up',
  'arrow-down',
  'trash',
  // l'occhio del replayer: «mostra tutte le carte» nella barra dei comandi
  'eye',
  'eye-off',
  'upload',
  'download',
  'x',
  // i quattro semi delle carte: divisori, stati vuoti, card di accesso
  'spade',
  'heart',
  'diamond',
  'club',
  // il comando di riga delle tabelle admin: apre la scheda dell'iscritto o
  // dello staking. Tre pallini VERTICALI e non orizzontali perche' e' l'ultima
  // cella di una riga alta 44px: in orizzontale i tre punti occupano la
  // direzione in cui la colonna e' gia' stretta, e sotto i 720px finirebbero
  // accanto al badge del ruolo sulla stessa linea, dove si leggerebbero come
  // un'ellissi di testo troncato invece che come un comando.
  'more-vertical',
  // i comandi CRUD del pannello admin: `+` per creare, matita per modificare.
  // ⚠️ Il set non ne aveva NESSUNA delle due: la piu' vicina a «modifica» era
  // `pen-tool`, che pero' e' la penna Bezier ed e' gia' l'icona della voce
  // Redazione nella sidebar — usarla anche per «modifica» avrebbe fatto dire
  // due cose diverse allo stesso disegno.
  'plus',
  'pencil',
  // i tre temi del sito: erano ☀ U+2600, 🌇 U+1F307 e ☾ U+263E, cioe' tre
  // glifi che i font del sito NON contengono (i sottoinsiemi sono latini) e
  // che quindi disegnava il sistema operativo, con forma e peso diversi su
  // ogni piattaforma. Il tramonto per giunta era un'emoji: ignorava
  // `currentColor` in tutti e quattro gli stati del pulsante, e portava
  // dentro arancio e blu — l'unico colore che il tema Tramonto ha eliminato.
  'sun',
  'sunset',
  'moon',
  // il tema stagionale «Natale»
  'snowflake',
  // La voce «Awards» del pannello (3 Max Hyper Awards).
  'trophy',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

/**
 * Icona SVG inline, theme-aware (`currentColor`), 24×24 viewBox.
 * Sostituisce le emoji di sistema nei controlli: rese coerenti cross-OS,
 * ereditano il colore del testo e si allineano ai pulsanti.
 * Uso: `<app-icon name="mic" />` o `<app-icon name="users" [size]="18" />`.
 *
 * ⚠️ **Aggiungere un'icona = aggiungere il nome a `ICON_NAMES` *e* il suo ramo
 * `@case`.** Il solo nome compila e non rende nulla (vedi il commento sulla
 * tupla): la spec che itera su `ICON_NAMES` è ciò che rende rumoroso quel buco.
 *
 * ⚠️ **I marchi di condivisione (`whatsapp`, `telegram`, `facebook`) sono forme
 * PIENE**: ogni loro `<path>` porta `fill="currentColor" stroke="none"`, perché
 * il root SVG qui sotto è `fill="none" stroke-width="2"` e senza quell'override
 * il marchio esce come un contorno spesso e illeggibile invece che come sagoma.
 * Stesso precedente dei rami `record` e `square`. I glifi vengono da **Simple
 * Icons (CC0 1.0)**, già disegnati sulla griglia 24×24 di questo viewBox — e
 * *non* dai brand center dei tre servizi, che hanno termini d'uso propri.
 *
 * ⚠️ **E lo stesso vale per i quattro semi** (`spade`/`heart`/`diamond`/`club`),
 * che sono sagome piene e non contorni. Sono qui per una ragione precisa e non
 * per gusto: fino al 23/08/2026 i semi del sito erano **caratteri Unicode nudi**
 * (`♠ ♥ ♦ ♣`) e su iOS `♥` (U+2665) e `♦` (U+2666) prendono la **presentazione
 * emoji** di default — un emoji si porta dentro i propri colori, quindi
 * `color: var(--text-faint)` e `var(--copper-600)` venivano semplicemente
 * **ignorati**. Su mobile nessuno vedeva il progetto: tre intenzioni diverse
 * (divisore tenue, ornamento tenue, divisore a tema) collassavano sullo stesso
 * glifo squillante. Il ripiego da una riga esisteva — il selettore di variazione
 * testo U+FE0E — ma corregge il *colore* e non la *forma*, che resterebbe quella
 * del font di sistema, cioè diversa su ogni piattaforma. Qui la forma è nostra.
 * ⚠️ Non reintrodurre semi come testo in un template: lo vieta la guardia
 * `scripts/lib/semi-nudi.test.mjs`.
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'app-icon', 'aria-hidden': 'true' },
  template: `<svg
    [attr.width]="size()"
    [attr.height]="size()"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    focusable="false"
  >
    @switch (name()) {
      @case ('mic') {
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" x2="12" y1="19" y2="22" />
      }
      @case ('mic-off') {
        <line x1="2" x2="22" y1="2" y2="22" />
        <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
        <path d="M5 10v2a7 7 0 0 0 12 5" />
        <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
        <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
        <line x1="12" x2="12" y1="19" y2="22" />
      }
      @case ('video') {
        <path d="m22 8-6 4 6 4V8Z" />
        <rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
      }
      @case ('video-off') {
        <path d="M10.66 6H14a2 2 0 0 1 2 2v2.34l1 1L22 8v8" />
        <path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2l10 10Z" />
        <line x1="2" x2="22" y1="2" y2="22" />
      }
      @case ('screen-share') {
        <path d="M13 3H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-3" />
        <path d="M8 21h8" />
        <path d="M12 17v4" />
        <path d="m17 8 5-5" />
        <path d="M17 3h5v5" />
      }
      @case ('maximize') {
        <path d="M8 3H5a2 2 0 0 0-2 2v3" />
        <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
        <path d="M3 16v3a2 2 0 0 0 2 2h3" />
        <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
      }
      @case ('users') {
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      }
      @case ('log-out') {
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" x2="9" y1="12" y2="12" />
      }
      @case ('power') {
        <path d="M12 2v10" />
        <path d="M18.4 6.6a9 9 0 1 1-12.77.04" />
      }
      @case ('record') {
        <circle cx="12" cy="12" r="6" fill="currentColor" stroke="none" />
      }
      @case ('square') {
        <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" />
      }
      @case ('radio') {
        <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
        <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
        <circle cx="12" cy="12" r="2" />
        <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
        <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
      }
      @case ('hand') {
        <path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2" />
        <path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2" />
        <path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8" />
        <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
      }
      @case ('bell') {
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      }
      @case ('bell-off') {
        <path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5" />
        <path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        <line x1="2" x2="22" y1="2" y2="22" />
      }
      @case ('refresh') {
        <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
        <path d="M21 3v5h-5" />
        <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
        <path d="M3 21v-5h5" />
      }
      @case ('info') {
        <circle cx="12" cy="12" r="9" />
        <path d="M12 16v-4" />
        <path d="M12 8h.01" />
      }
      @case ('alert-triangle') {
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      }
      @case ('check') {
        <path d="M20 6 9 17l-5-5" />
      }
      @case ('copy') {
        <rect x="8" y="8" width="14" height="14" rx="2" ry="2" />
        <path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2" />
      }
      @case ('layout-dashboard') {
        <rect width="7" height="9" x="3" y="3" rx="1" />
        <rect width="7" height="5" x="14" y="3" rx="1" />
        <rect width="7" height="9" x="14" y="12" rx="1" />
        <rect width="7" height="5" x="3" y="16" rx="1" />
      }
      @case ('graduation-cap') {
        <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
        <path d="M22 10v6" />
        <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
      }
      @case ('newspaper') {
        <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
        <path d="M18 14h-8" />
        <path d="M15 18h-5" />
        <path d="M10 6h8v4h-8V6Z" />
      }
      @case ('file-text') {
        <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
        <path d="M14 2v4a2 2 0 0 0 2 2h4" />
        <path d="M10 9H8" />
        <path d="M16 13H8" />
        <path d="M16 17H8" />
      }
      @case ('shopping-bag') {
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      }
      @case ('inbox') {
        <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
        <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      }
      @case ('percent') {
        <line x1="19" x2="5" y1="5" y2="19" />
        <circle cx="6.5" cy="6.5" r="2.5" />
        <circle cx="17.5" cy="17.5" r="2.5" />
      }
      @case ('link-2') {
        <path d="M9 17H7A5 5 0 0 1 7 7h2" />
        <path d="M15 7h2a5 5 0 1 1 0 10h-2" />
        <line x1="8" x2="16" y1="12" y2="12" />
      }
      @case ('activity') {
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      }
      @case ('hand-coins') {
        <path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17" />
        <path d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9" />
        <path d="m2 16 6 6" />
        <circle cx="16" cy="9" r="2.9" />
        <circle cx="6" cy="5" r="3" />
      }
      @case ('calendar-days') {
        <path d="M8 2v4" />
        <path d="M16 2v4" />
        <rect width="18" height="18" x="3" y="4" rx="2" />
        <path d="M3 10h18" />
        <path d="M8 14h.01" />
        <path d="M12 14h.01" />
        <path d="M16 14h.01" />
        <path d="M8 18h.01" />
        <path d="M12 18h.01" />
        <path d="M16 18h.01" />
      }
      @case ('bar-chart-3') {
        <path d="M3 3v18h18" />
        <path d="M18 17V9" />
        <path d="M13 17V5" />
        <path d="M8 17v-3" />
      }
      @case ('scroll-text') {
        <path d="M15 12h-5" />
        <path d="M15 8h-5" />
        <path d="M19 17V5a2 2 0 0 0-2-2H4" />
        <path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3" />
      }
      @case ('pen-tool') {
        <path d="m12 19 7-7 3 3-7 7-3-3z" />
        <path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18l5-5Z" />
        <path d="m2 2 7.586 7.586" />
        <circle cx="11" cy="11" r="2" />
      }
      @case ('chevron-down') {
        <path d="m6 9 6 6 6-6" />
      }
      @case ('rss') {
        <path d="M4 11a9 9 0 0 1 9 9" />
        <path d="M4 4a16 16 0 0 1 16 16" />
        <circle cx="5" cy="19" r="1" />
      }
      @case ('whatsapp') {
        <path
          fill="currentColor"
          stroke="none"
          d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"
        />
      }
      @case ('telegram') {
        <path
          fill="currentColor"
          stroke="none"
          d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0Zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212-.07-.062-.174-.041-.249-.024-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635Z"
        />
      }
      @case ('facebook') {
        <path
          fill="currentColor"
          stroke="none"
          d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073Z"
        />
      }
      @case ('lock') {
        <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      }
      @case ('trophy') {
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" />
        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
      }
      @case ('play') {
        <path d="M6 4v16l14-8z" fill="currentColor" stroke="none" />
      }
      @case ('pause') {
        <path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor" stroke="none" />
      }
      @case ('arrow-left') {
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
      }
      @case ('arrow-right') {
        <path d="M5 12h14" />
        <path d="m12 5 7 7-7 7" />
      }
      @case ('arrow-up') {
        <path d="M12 19V5" />
        <path d="m5 12 7-7 7 7" />
      }
      @case ('arrow-down') {
        <path d="M12 5v14" />
        <path d="m19 12-7 7-7-7" />
      }
      @case ('eye') {
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      }
      @case ('eye-off') {
        <path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a18.3 18.3 0 0 1-2.7 3.6" />
        <path d="M6.3 6.3A18 18 0 0 0 2 12s3.6 7 10 7a10.7 10.7 0 0 0 4.3-.9" />
        <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        <line x1="2" x2="22" y1="2" y2="22" />
      }
      @case ('trash') {
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="M19 6l-1 14H6L5 6" />
        <path d="M10 11v6M14 11v6" />
      }
      @case ('upload') {
        <path d="M12 16V4" />
        <path d="m7 9 5-5 5 5" />
        <path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
      }
      @case ('download') {
        <path d="M12 4v12" />
        <path d="m7 11 5 5 5-5" />
        <path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
      }
      @case ('x') {
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      }
      @case ('spade') {
        <path
          fill="currentColor"
          stroke="none"
          d="M12 2.5c-1.1 1.8-3.4 3.8-5.1 5.4C5 9.6 3.6 11.1 3.6 13.3c0 2.6 2 4.6 4.5 4.6 1.3 0 2.5-.6 3.3-1.6-.2 2.1-1 3.6-2.4 4.4-.5.3-.3.9.2.9h5.6c.5 0 .7-.6.2-.9-1.4-.8-2.2-2.3-2.4-4.4.8 1 2 1.6 3.3 1.6 2.5 0 4.5-2 4.5-4.6 0-2.2-1.4-3.7-3.3-5.4-1.7-1.6-4-3.6-5.1-5.4z"
        />
      }
      @case ('heart') {
        <path
          fill="currentColor"
          stroke="none"
          d="M12 21.6c-.6-1-9-7.2-9-12.4C3 6.3 5.3 4 8.1 4c1.7 0 3.1.9 3.9 2.2C12.8 4.9 14.2 4 15.9 4 18.7 4 21 6.3 21 9.2c0 5.2-8.4 11.4-9 12.4z"
        />
      }
      @case ('diamond') {
        <path fill="currentColor" stroke="none" d="M12 2.4 19.4 12 12 21.6 4.6 12z" />
      }
      <!--
        ⚠️ TRE CERCHI E UN GAMBO, non un path unico — ed e' la correzione di un
        difetto arrivato in produzione il 23/08/2026. Il path unico partiva da
        M12 2.4 e la sua ultima curva atterrava a x=10.2: la z chiudeva con
        un segmento DRITTO di 1,8 unita' proprio sulla sommita' del lobo alto,
        cioe' una PUNTA dove il fiori deve essere tondo. Misurato con
        getPointAtLength sul path senza la z, non dedotto.
        Con tre cerchi quel difetto non e' piu' esprimibile: un cerchio non ha
        estremi da far combaciare. La simmetria e' per costruzione (i due lobi
        bassi a 7.1 e 16.9 sono speculari su x=12) invece che affidata a
        numeri da tenere allineati a mano.
        ⚠️ I cerchi DEVONO sovrapporsi: a r 4.3 la distanza fra i centri del
        lobo alto e di uno basso e' 7.75 contro 8.6 di somma dei raggi. Con
        raggi piu' piccoli restano tre palle staccate — provato, si vede.
        ⚠️ Il gambo parte a y=10, cioe' DENTRO i lobi: nascendo da un punto piu'
        in basso lasciava due spicchi bianchi ai lati. La sua z chiude un
        segmento orizzontale, ma quel segmento e' coperto dai lobi.
      -->
      @case ('club') {
        <circle cx="12" cy="7.3" r="4.3" fill="currentColor" stroke="none" />
        <circle cx="7.1" cy="13.3" r="4.3" fill="currentColor" stroke="none" />
        <circle cx="16.9" cy="13.3" r="4.3" fill="currentColor" stroke="none" />
        <path
          fill="currentColor"
          stroke="none"
          d="M10.6 10c.4 4.4-.6 7.6-3 9.8-.5.5-.2 1.2.5 1.2h7.8c.7 0 1-.7.5-1.2-2.4-2.2-3.4-5.4-3-9.8z"
        />
      }
      @case ('sun') {
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
        <path d="m6.34 17.66-1.41 1.41" />
        <path d="m19.07 4.93-1.41 1.41" />
      }
      <!--
        ⚠️ FORMA MISTA, l'unica del set: la cupola e' PIENA (con l'override
        esplicito di fill e stroke) e le due righe dell'orizzonte sono a
        tratto. E' la massa piena a renderla riconoscibile accanto al
        sole a 16px — a quella misura il dettaglio non si legge, il peso si'.
        Provata a video sui tre fondali prima di sceglierla: la variante col
        chevron era illeggibile (sembrava un uccello sopra una collina) e
        quella a disco mezzo pieno si confondeva con la falce della luna,
        due caselle piu' in la' nella stessa riga.
        ⚠️ Essendo mista NON entra nella spec delle forme piene (che pretende
        l'override su OGNI path): ha una sua asserzione dedicata in
        icon.component.spec.ts.
      -->
      @case ('sunset') {
        <path d="M5 15a7 7 0 0 1 14 0Z" fill="currentColor" stroke="none" />
        <path d="M2 15h20" />
        <path d="M7 19h10" />
      }
      @case ('moon') {
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      }
      @case ('snowflake') {
        <path d="M12 2v20" />
        <path d="m3.34 7 17.32 10" />
        <path d="M20.66 7 3.34 17" />
        <path d="m9 4 3 2.5L15 4" />
        <path d="m9 20 3-2.5 3 2.5" />
        <path d="m3.6 10.8 3.7-1.5-.6-3.9" />
        <path d="m20.4 13.2-3.7 1.5.6 3.9" />
        <path d="m17.3 5.4-.6 3.9 3.7 1.5" />
        <path d="m6.7 18.6.6-3.9-3.7-1.5" />
      }
      <!--
        ⚠️ Tre cerchi PIENI in un set a contorno: senza
        \`fill="currentColor" stroke="none"\` il root li disegna come ANELLI da
        2px di tratto, e a 18px di resa tre anelli non si leggono come tre
        punti — si leggono come una macchia. Idioma di \`record\` e \`club\`.
        Raggio 1,75 e non 1: e' un cerchio riempito, non stirato da un tratto,
        quindi deve arrivare da solo al peso visivo delle altre icone.
      -->
      @case ('plus') {
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      }
      @case ('pencil') {
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      }
      @case ('more-vertical') {
        <circle cx="12" cy="5" r="1.75" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.75" fill="currentColor" stroke="none" />
        <circle cx="12" cy="19" r="1.75" fill="currentColor" stroke="none" />
      }
    }
  </svg>`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 0;
    }
    svg {
      display: block;
    }
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input(20);
}
