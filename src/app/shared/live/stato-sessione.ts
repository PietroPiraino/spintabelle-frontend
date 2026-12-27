import { DestroyRef, PLATFORM_ID, inject, signal, Signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { LiveSession } from '../../core/models/api.models';

/**
 * Con quanto anticipo la stanza si considera aperta.
 *
 * ⚠️ È lo stesso numero di `LIVE_REMINDER_MINUTES` lato backend (il promemoria
 * Discord «live in arrivo»). Non è una coincidenza da mantenere a mano: è la
 * definizione che il progetto ha già dato di «sta per iniziare», e due anticipi
 * diversi vorrebbero dire che l'avviso arriva quando il sito dice ancora di no.
 */
export const ANTICIPO_APERTURA_MIN = 60;

/**
 * Per quanto una lezione in SALA resta «in corso» se nessuno la chiude: le
 * lezioni si allungano spesso, e fino al 27/12/2026 «Entra» spariva allo scadere
 * della durata prevista, lasciando fuori chi arrivava tardi.
 * ⚠️ È lo stesso numero di `ONGOING_GRACE_MS` lato backend.
 */
export const IN_SALA_MAX_MIN = 180;

/** Quanto dura una sessione che non dichiara una durata. */
const DURATA_PREDEFINITA_MIN = 90;

export type StatoSessione = 'ora' | 'imminente' | 'programmata' | 'terminata';

/**
 * Lo stato di una sessione, in quattro gradi.
 *
 * ⚠️ PERCHÉ ESISTE. Fino al 27/08/2026 «Entra nella stanza» compariva con lo
 * STESSO peso su ogni sessione, comprese quelle fra dieci giorni — e non era
 * solo un problema visivo: `canJoinLive` è `unlocked && !endedAt` e **non
 * guarda l'orologio**, né nel service né nell'endpoint che conia il token.
 * Quel pulsante era davvero cliccabile, e portava in una stanza LiveKit
 * effimera vuota, senza coach e senza spiegazione.
 *
 * ⚠️ Resta una CONVENZIONE DEL CLIENT, non una verità: chi ha l'URL diretto
 * della stanza entra comunque. Il gate sul server è stato valutato e rimandato
 * di proposito (decisione owner del 27/08/2026) — richiederebbe l'eccezione
 * esplicita per il coach che apre la stanza in anticipo per sistemare l'audio.
 * Chi legge questa funzione non deve scambiarla per quel gate.
 *
 * ⚠️ ESTRATTA da `LiveComponent` l'08/09/2026 perché i consumatori sono
 * diventati due (la pagina pubblica e il pannello admin), e a comportamento
 * IDENTICO: le funzioni prendono `adesso` invece di leggerlo da un signal
 * privato, e nient'altro è cambiato. La tentazione di «migliorare» la soglia
 * dei 60 minuti durante il trasloco è il modo con cui le due schermate
 * divergono senza che nessuno se ne accorga.
 *
 * ⚠️ Per le sessioni EXTERNAL (Zoom/Discord) il server NON espone alcun dato di
 * fine: `endedAt` non è serializzato e `ended` è `undefined`. Lì «terminata» si
 * può solo dedurre da `startsAt + durataMin`, ed è un limite del dato, non di
 * questa funzione.
 */
export function statoSessione(
  s: Pick<LiveSession, 'startsAt' | 'durationMin' | 'ended'> &
    Partial<Pick<LiveSession, 'mode'>>,
  adesso: number,
): StatoSessione {
  if (s.ended) return 'terminata';
  if (isLiveNow(s, adesso)) return 'ora';
  const mancano = new Date(s.startsAt).getTime() - adesso;
  if (mancano <= 0) return 'terminata';
  return mancano <= ANTICIPO_APERTURA_MIN * 60_000 ? 'imminente' : 'programmata';
}

/**
 * «In diretta ora». In sala: iniziata e non chiusa dal coach, per 3 ore al
 * massimo. Esterna: fino alla durata prevista, perché lì nessuno dice al sito
 * quando finisce.
 */
export function isLiveNow(
  s: Pick<LiveSession, 'startsAt' | 'durationMin' | 'ended'> &
    Partial<Pick<LiveSession, 'mode'>>,
  adesso: number,
): boolean {
  if (s.ended) return false;
  const start = new Date(s.startsAt).getTime();
  const durata =
    s.mode === 'LIVEKIT'
      ? IN_SALA_MAX_MIN
      : s.durationMin && s.durationMin > 0
        ? s.durationMin
        : DURATA_PREDEFINITA_MIN;
  return adesso >= start && adesso <= start + durata * 60_000;
}

/**
 * La sessione da mettere in evidenza: quella in corso, o la prima che comincia.
 * ⚠️ Con due in corso vince l'ULTIMA iniziata: una sala dimenticata aperta non
 * deve coprire la lezione vera. `elenco` è in ordine crescente, come dal server.
 */
export function sessioneInEvidenza(
  elenco: readonly LiveSession[],
  adesso: number,
): LiveSession | null {
  const stati = elenco.map((s) => statoSessione(s, adesso));
  const inCorso = stati.lastIndexOf('ora');
  const scelta =
    inCorso > -1 ? inCorso : stati.findIndex((x) => x !== 'terminata');
  return elenco[scelta] ?? null;
}

/** Giorni di CALENDARIO fra due istanti, nel fuso di chi guarda. */
function giorniDiCalendario(da: number, a: number): number {
  const giorno = (t: number) => {
    const d = new Date(t);
    // `Date.UTC` sui componenti locali: il cambio dell'ora non sposta il conto
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  return giorno(a) - giorno(da);
}

/**
 * «fra 42 minuti», «fra 3 ore», «domani», «fra 5 giorni».
 *
 * ⚠️ I giorni sono di calendario, non blocchi di 24 ore: la domenica alle 8 una
 * lezione del lunedì alle 21:45 è «domani», non «fra 2 giorni».
 */
export function quandoManca(
  s: Pick<LiveSession, 'startsAt'>,
  adesso: number,
): string {
  const ms = new Date(s.startsAt).getTime() - adesso;
  if (ms <= 0) return '';
  const min = Math.round(ms / 60_000);
  if (min < 60) return `fra ${min} minut${min === 1 ? 'o' : 'i'}`;
  const ore = Math.round(min / 60);
  const giorni = giorniDiCalendario(adesso, adesso + ms);
  // a cavallo della mezzanotte le ore dicono di più: «fra 2 ore», non «domani»
  if (giorni === 0 || ore <= 6) return `fra ${ore} or${ore === 1 ? 'a' : 'e'}`;
  return giorni === 1 ? 'domani' : `fra ${giorni} giorni`;
}

/** «oggi alle 21:45», «domani alle 21:45», «giovedì 7 gennaio, 21:45». */
export function quandoEsteso(startsAt: string, adesso: number): string {
  const d = new Date(startsAt);
  const ora = d.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const giorni = giorniDiCalendario(adesso, d.getTime());
  if (giorni === 0) return `oggi alle ${ora}`;
  if (giorni === 1) return `domani alle ${ora}`;
  const giorno = d.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return `${giorno}, ${ora}`;
}

/**
 * L'orologio come SEGNALE, da chiamare in un contesto di injection.
 *
 * ⚠️ Senza, lo stato verrebbe calcolato una volta al mount e non si
 * aggiornerebbe mai: chi tiene aperta la pagina vedrebbe per sempre la
 * situazione del momento in cui è entrato, e una sessione non passerebbe mai da
 * «imminente» a «in diretta ora» — proprio nei minuti in cui la pagina serve.
 * Trenta secondi bastano: la soglia più fine che si mostra è il minuto.
 *
 * ⚠️ L'intervallo parte SOLO nel browser: in prerender girerebbe in Node e
 * terrebbe vivo il processo, impedendo alla pagina di stabilizzarsi — cioè il
 * build si fermerebbe su quella rotta.
 */
export function orologio(passoMs = 30_000): Signal<number> {
  const adesso = signal(Date.now());
  if (isPlatformBrowser(inject(PLATFORM_ID))) {
    const destroyRef = inject(DestroyRef);
    const t = setInterval(() => adesso.set(Date.now()), passoMs);
    destroyRef.onDestroy(() => clearInterval(t));
  }
  return adesso.asReadonly();
}
