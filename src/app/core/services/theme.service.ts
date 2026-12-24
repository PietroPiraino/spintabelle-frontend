import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Injectable,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
// ⚠️ Import di SOLO TIPO: lega `core/services/` a `shared/ui/icon/` in
// compilazione e in nient'altro (nessuna dipendenza a runtime, nessun peso nel
// bundle). Il guadagno e' che un refuso nel nome di un'icona diventa un errore
// di compilazione invece di un <svg> VUOTO renderizzato in silenzio — che e' il
// modo in cui `app-icon` fallisce quando il nome non ha il suo ramo @case.
import type { IconName } from '../../shared/ui/icon/icon.component';

export type Theme = 'light' | 'tramonto' | 'dark' | 'natale';

const STORAGE_KEY = 'bff-theme';

/**
 * Il tema stagionale: acceso per tutti fino a questo istante (la mezzanotte
 * italiana fra il 10 e l'11 gennaio), poi sparisce da solo, senza un deploy.
 * ⚠️ La stessa data sta nello script anti-lampo di `src/index.html` e in
 * `public/404.html`: le confronta `scripts/lib/natale.test.mjs`.
 */
const NATALE_FINE = Date.parse('2027-01-11T00:00:00+01:00');
/** `off` = chi visita ha scelto un altro tema durante le feste. */
const NATALE_KEY = 'bff-natale';

const inStagione = (): boolean => Date.now() < NATALE_FINE;

export interface ThemeOption {
  value: Theme;
  name: string;
  icon: IconName;
}

/** i temi disponibili, nell'ordine del menù */
// ⚠️ Erano tre CARATTERI (U+2600, U+1F307, U+263E) e ora sono tre icone del
// set. I font del sito sono sottoinsiemi latini e non contengono nessuno dei
// tre: li disegnava il sistema operativo, con forma e peso diversi su ogni
// piattaforma. Il tramonto era per giunta un'emoji, quindi ignorava
// `currentColor` in tutti e quattro gli stati del pulsante e portava dentro
// arancio e blu — l'unico colore che il tema Tramonto ha eliminato.
// Stessa conclusione, e stesso rimedio, dei semi delle carte.
const OPTIONS: ThemeOption[] = [
  { value: 'light', name: 'Ghiaccio', icon: 'sun' },
  { value: 'tramonto', name: 'Tramonto', icon: 'sunset' },
  { value: 'dark', name: 'Notte', icon: 'moon' },
];
const NATALE: ThemeOption = { value: 'natale', name: 'Natale', icon: 'snowflake' };

/** colore della cornice browser (meta theme-color) per ogni tema */
const META_COLORS: Record<Theme, string> = {
  light: '#f7f5f0',
  tramonto: '#fdeee4',
  dark: '#0b1124',
  natale: '#0a1a16',
};

/**
 * Temi del sito: applica data-theme su <html> e persiste la scelta.
 * Lo stato iniziale è già stato impostato dallo script inline in index.html
 * (localStorage o prefers-color-scheme) per evitare il flash al caricamento.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  // DOCUMENT iniettato (non il globale `document`): SSR/prerender-safe — sul
  // platform-server `document` come global non esiste, il token invece sì.
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /**
   * ⚠️ Nasce coi tre temi fissi e guadagna «Natale» solo DOPO la prima resa nel
   * browser: l'HTML è statico, e una voce scritta al build ci resterebbe anche
   * a feste finite, oltre a non combaciare con la resa del client.
   */
  readonly options = signal<ThemeOption[]>(OPTIONS);
  readonly theme = signal<Theme>(this.initialTheme());

  /** icona del tema attivo (trigger del menù) */
  readonly icon = computed<IconName>(
    // ⚠️ Il ripiego e' un NOME del set, non un carattere: con `icon: IconName`
    // una stringa qualunque qui non compilerebbe piu'. Scatta solo con un
    // `data-theme` sconosciuto, cioe' quasi mai, cioe' quando nessuno guarda.
    () => [...OPTIONS, NATALE].find((o) => o.value === this.theme())?.icon ?? 'sun',
  );

  constructor() {
    afterNextRender(() => {
      if (inStagione()) this.options.set([...OPTIONS, NATALE]);
    });
    effect(() => {
      const theme = this.theme();
      // In prerender (Node/domino) non tocchiamo il DOM: `dataset`/localStorage
      // non esistono e il tema lo applica comunque lo script anti-flash in
      // index.html prima del paint. Lato client l'effect gira normalmente.
      if (!this.isBrowser) return;
      this.doc.documentElement.dataset['theme'] = theme;
      this.doc
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', META_COLORS[theme]);
      // ⚠️ Natale non si salva: `bff-theme` resta il tema di prima, ed è ciò che
      // ognuno ritrova a feste finite.
      if (theme === 'natale') return;
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        /* storage non disponibile: il tema vale solo per la sessione */
      }
    });
  }

  set(theme: Theme): void {
    this.theme.set(theme);
    if (!this.isBrowser || !inStagione()) return;
    // ⚠️ Serve una chiave a parte: `bff-theme` la scrive l'effect a OGNI visita,
    // anche a chi non ha mai aperto il menu, quindi non dice chi ha scelto.
    try {
      if (theme === 'natale') localStorage.removeItem(NATALE_KEY);
      else localStorage.setItem(NATALE_KEY, 'off');
    } catch {
      /* storage non disponibile: la scelta vale solo per la sessione */
    }
  }

  private initialTheme(): Theme {
    // Sul server default 'light' (lo script inline sceglierà il tema reale nel
    // browser); evita di leggere `dataset` che su domino è undefined.
    if (!this.isBrowser) return 'light';
    const current = this.doc.documentElement.dataset['theme'];
    return [...OPTIONS, NATALE].some((o) => o.value === current)
      ? (current as Theme)
      : 'light';
  }
}
