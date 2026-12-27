import { IconName } from '../../shared/ui/icon/icon.component';

/**
 * Quali conteggi "in attesa" la sidebar sa mostrare. Union unica: la firma di
 * `AdminComponent.badgeCount` la importa da qui invece di riscriverla, così
 * aggiungere un badge non compila finché non gli si dà anche la sua fonte.
 */
export type AdminBadge =
  | 'richieste'
  | 'affiliazioni'
  | 'redazione'
  | 'segnalazioni'
  /** Il video del canale YouTube proposto e in attesa di approvazione (0 o 1). */
  | 'canale'
  /** Registrazioni di live non riuscite: il file si perde dopo 3 giorni. */
  | 'registrazioni'
  /** Ordini del Negozio ricevuti e non ancora spediti. */
  | 'ordini';

export interface AdminNavItem {
  /** Segmento figlio sotto `/admin` (`''` = Panoramica). */
  path: string;
  label: string;
  icon: IconName;
  /** Quale conteggio di `AdminPendingService` mostrare come badge. */
  badge?: AdminBadge;
  /** Sezione placeholder: mostra il chip "Presto". */
  soon?: boolean;
}

export interface AdminNavGroup {
  id: string;
  /** `null` = voci senza intestazione (la Panoramica in testa). */
  label: string | null;
  items: AdminNavItem[];
}

/**
 * Le voci della sidebar admin, raggruppate. Aggiungere una sezione = una voce
 * qui + una rotta figlia in `app.routes.ts` (con `title`) — la regola
 * `/admin/*` in `public/_redirects` copre già ogni nuovo segmento.
 *
 * I `path` dei 12 tab storici coincidono con i vecchi valori di `?tab=`:
 * è il contratto su cui si regge `adminTabCompatGuard` (email già inviate).
 *
 * ⚠️ L'ordine è quello d'USO (27/12/2026): a 900px di altezza si vedono quindici
 * voci su venti, e in cima stavano Fonti e Canale, che si aprono di rado, mentre
 * Conteggi e Statistiche restavano fuori vista.
 */
export const ADMIN_NAV: AdminNavGroup[] = [
  {
    id: 'home',
    label: null,
    items: [{ path: '', label: 'Panoramica', icon: 'layout-dashboard' }],
  },
  {
    id: 'abbonati',
    label: 'Abbonati',
    items: [
      { path: 'iscritti', label: 'Iscritti', icon: 'users' },
      { path: 'richieste', label: 'Richieste', icon: 'inbox', badge: 'richieste' },
      { path: 'partecipazione', label: 'Partecipazione', icon: 'activity' },
    ],
  },
  {
    id: 'didattica',
    label: 'Didattica',
    items: [
      { path: 'live', label: 'Live', icon: 'video', badge: 'registrazioni' },
      { path: 'lezioni', label: 'Lezioni', icon: 'graduation-cap' },
      { path: 'documenti', label: 'Documenti', icon: 'file-text' },
    ],
  },
  {
    id: 'soldi',
    label: 'Soldi',
    items: [
      {
        path: 'conteggi-mensili',
        label: 'Conteggi mensili',
        icon: 'calendar-days',
      },
      { path: 'stakings', label: 'Stakings', icon: 'hand-coins' },
      { path: 'statistiche', label: 'Statistiche', icon: 'bar-chart-3' },
    ],
  },
  {
    id: 'negozio',
    label: 'Negozio e affiliazioni',
    items: [
      { path: 'negozio', label: 'Negozio', icon: 'shopping-bag', badge: 'ordini' },
      { path: 'sconti', label: 'Sconti', icon: 'percent' },
      {
        path: 'affiliazioni',
        label: 'Affiliazioni',
        icon: 'link-2',
        badge: 'affiliazioni',
      },
    ],
  },
  {
    id: 'redazione',
    label: 'Redazione',
    items: [
      {
        path: 'redazione',
        label: 'Redazione',
        icon: 'pen-tool',
        badge: 'redazione',
      },
      { path: 'news', label: 'News', icon: 'newspaper' },
      // Il rubinetto che alimenta la coda della Redazione: sta accanto a lei
      // perché è lì che si va a capire perché la coda non cresce.
      // ⚠️ Nessun badge: `AdminBadge` conta ciò che **aspetta una decisione**, e
      // una fonte degradata non è una decisione in attesa — è uno stato da
      // guardare. Un badge qui vorrebbe anche una fonte in `AdminPendingService`,
      // cioè una chiamata a ogni cambio di sezione per un numero che su una riga
      // SPENTA sarebbe per giunta congelato all'ultima valutazione.
      { path: 'fonti', label: 'Fonti', icon: 'rss' },
      // Il video del canale YouTube che finisce in home. Porta il badge perché
      // una proposta in attesa È una decisione in attesa — al contrario di
      // «Fonti», dove una riga degradata è uno stato da guardare.
      { path: 'canale', label: 'Canale', icon: 'play', badge: 'canale' },
    ],
  },
  {
    id: 'altro',
    label: 'Altro',
    items: [
      // 3 Max Hyper Awards (voce di registro A20). ⚠️ Nessun badge: le
      // accettazioni arrivano da sole e non aspettano una decisione.
      { path: 'awards', label: 'Awards', icon: 'trophy' },
      // ⚠️ Le segnalazioni sulle mani del Replayer. Il badge conta le APERTE, e
      // qui conta davvero: chi segnala è quasi sempre un TERZO che si è trovato
      // nominato in una mano, non ha un account e non ha altro canale. Una coda
      // che nessuno guarda trasforma la via di rimozione dell'art. 17 in una
      // cassetta delle lettere murata.
      {
        path: 'replayer',
        label: 'Replayer',
        icon: 'spade',
        badge: 'segnalazioni',
      },
      { path: 'log', label: 'Log', icon: 'scroll-text' },
    ],
  },
];
