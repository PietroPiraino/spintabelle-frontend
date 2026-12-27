import { LiveSession } from '../../core/models/api.models';

const SITO = 'https://bestfishforever.it';
/** Quanto dura una lezione che non lo dichiara. */
const DURATA_MIN = 90;
/** L'avviso del telefono: abbastanza per finire una partita e sedersi. */
const AVVISO_MIN = 30;

type Sessione = Pick<
  LiveSession,
  'id' | 'title' | 'description' | 'startsAt' | 'durationMin' | 'mode'
>;

/** `20270107T204500Z`: sempre UTC, così il fuso lo mette il calendario. */
const istante = (t: number): string =>
  new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');

const inizio = (s: Sessione): number => new Date(s.startsAt).getTime();
const fine = (s: Sessione): number =>
  inizio(s) + (s.durationMin || DURATA_MIN) * 60_000;

/** Dove si va all'ora della lezione: la sala, o la pagina con il link esterno. */
const indirizzo = (s: Sessione): string =>
  s.mode === 'LIVEKIT' ? `${SITO}/live/${s.id}/stanza` : `${SITO}/live/`;

/** I caratteri che il formato usa per sé (RFC 5545, §3.3.11). */
const testo = (v: string): string =>
  v
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');

/**
 * Una riga non può superare 75 byte (§3.1). ⚠️ BYTE e non caratteri: «è» e «•»
 * ne occupano due e tre, e un taglio a metà di un carattere rompe il file.
 */
function piega(riga: string): string {
  const pezzi: string[] = [];
  let corrente = '';
  let byte = 0;
  for (const c of riga) {
    const n = new TextEncoder().encode(c).length;
    if (byte + n > 74) {
      pezzi.push(corrente);
      corrente = '';
      byte = 0;
    }
    corrente += c;
    byte += n;
  }
  return [...pezzi, corrente].join('\r\n ');
}

/**
 * Il file da aprire con il calendario del telefono o del computer.
 *
 * ⚠️ `UID` è l'id della sessione: riaprendo il file dopo uno spostamento molti
 * calendari correggono l'evento invece di aggiungerne un secondo. Da solo però
 * non si aggiorna niente, e la pagina lo dice.
 */
export function fileCalendario(
  sessioni: readonly Sessione[],
  adesso: number,
): string {
  const righe = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Best Fish Forever//Live//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...sessioni.flatMap((s) => [
      'BEGIN:VEVENT',
      `UID:live-${s.id}@bestfishforever.it`,
      `DTSTAMP:${istante(adesso)}`,
      `DTSTART:${istante(inizio(s))}`,
      `DTEND:${istante(fine(s))}`,
      `SUMMARY:${testo(s.title)}`,
      `DESCRIPTION:${testo([s.description, indirizzo(s)].filter(Boolean).join('\n\n'))}`,
      `URL:${indirizzo(s)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${testo(s.title)}`,
      `TRIGGER:-PT${AVVISO_MIN}M`,
      'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return righe.map(piega).join('\r\n') + '\r\n';
}

/** L'evento già compilato in Google Calendar: un link, nessuno script loro. */
export function linkGoogleCalendar(s: Sessione): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: s.title,
    dates: `${istante(inizio(s))}/${istante(fine(s))}`,
    details: [s.description, indirizzo(s)].filter(Boolean).join('\n\n'),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
