// I passaggi fra tabelle, allenamento e mani giocate. Funzioni pure: gli
// strumenti si parlano solo attraverso l'indirizzo.
import type {
  DrillSpotType,
  HandView,
  PreflopAction,
} from '../../core/models/api.models';

/** La situazione di una domanda o di una risposta dell'allenamento. */
export interface Spot {
  format: string;
  depthLabel: string;
  stacks: string;
  preflopActions: string;
  hand?: string;
}

/** I parametri di /tabelle: `null` toglie il parametro. */
export interface ParametriTabella {
  formato: string;
  stack: string;
  azioni: string | null;
  combo: string | null;
  mano: string | null;
}

export function parametriTabella(s: Spot): ParametriTabella {
  return {
    formato: s.format,
    stack: s.depthLabel,
    azioni: s.preflopActions || null,
    combo: s.format.includes('_asymmetric') ? s.stacks : null,
    mano: s.hand ?? null,
  };
}

/** Quanti rilanci ci sono già stati, come `spotTypeOf` del server. */
export function situazioneDi(azioni: string): DrillSpotType {
  const rilanci = azioni
    .split('-')
    .filter((c) => c === 'RAI' || /^R\d/.test(c)).length;
  if (rilanci >= 3) return 'VS_4BET_PLUS';
  if (rilanci === 2) return 'VS_3BET';
  return rilanci === 1 ? 'VS_OPEN' : 'OPEN';
}

/**
 * La stessa azione in un altro albero: a uno stack diverso le taglie cambiano.
 * ⚠️ Un rilancio resta un rilancio: se lì c'è solo l'all-in si torna `null`,
 * perché è un'altra giocata.
 */
export function azioneVicina(
  codice: string,
  disponibili: readonly PreflopAction[],
): PreflopAction | null {
  const esatta = disponibili.find((a) => a.code === codice);
  if (esatta) return esatta;
  const taglia = /^R(\d+(?:\.\d+)?)/.exec(codice);
  if (!taglia) {
    return codice === 'RAI'
      ? (disponibili.find((a) => a.display === 'ALLIN') ?? null)
      : null;
  }
  const voluta = parseFloat(taglia[1]);
  const scarto = (a: PreflopAction) => Math.abs(a.betsize - voluta);
  return disponibili
    .filter((a) => a.type === 'RAISE' && a.display !== 'ALLIN')
    .reduce<PreflopAction | null>(
      (best, a) => (!best || scarto(a) < scarto(best) ? a : best),
      null,
    );
}

const VALORI = 'AKQJT98765432';

/** `['Ah', 'Kh']` → `AKs`; `null` se non sono due carte. */
export function manoDaCarte(carte: readonly string[] | undefined): string | null {
  if (carte?.length !== 2) return null;
  const [a, b] = [...carte].sort(
    (x, y) => VALORI.indexOf(x[0]) - VALORI.indexOf(y[0]),
  );
  if (VALORI.indexOf(a[0]) < 0 || VALORI.indexOf(b[0]) < 0) return null;
  if (a[0] === b[0]) return a[0] + b[0];
  return a[0] + b[0] + (a[1] === b[1] ? 's' : 'o');
}

const FORZATE = new Set(['SB', 'BB', 'ANTE', 'STRADDLE']);

/**
 * La tabella più vicina alla PRIMA decisione dell'eroe preflop, o `null` se il
 * gioco non è fra quelli delle tabelle. Taglie e stack sono quelli veri: il
 * visualizzatore sceglie da sé la profondità e le taglie più vicine, e lo dice.
 */
export function tabellaDaMano(
  m: HandView,
): { parametri: ParametriTabella; stack: number } | null {
  if (!['SPIN', 'TWISTER', 'HUSNG'].includes(m.gameType)) return null;
  const base = { 2: 'husng', 3: 'spin' }[m.players.length];
  const eroe = m.players.find((p) => p.seat === m.heroSeat);
  const preflop = m.streets.find((s) => s.strada === 'PREFLOP');
  if (!base || !eroe || !preflop || !(m.bigBlind > 0)) return null;

  const usciti = new Set<number>();
  const codici: string[] = [];
  let tocca = false;
  for (const a of preflop.azioni) {
    if (FORZATE.has(a.tipo)) continue;
    if (a.seat === eroe.seat) {
      tocca = true;
      break;
    }
    if (a.tipo === 'FOLD') usciti.add(a.seat);
    codici.push(codiceDi(a, m.bigBlind));
  }
  if (!tocca) return null;

  const altri = m.players.filter(
    (p) => p.seat !== eroe.seat && !usciti.has(p.seat),
  );
  const stack =
    Math.min(eroe.chipsIniziali, Math.max(...altri.map((p) => p.chipsIniziali))) /
    m.bigBlind;
  if (!Number.isFinite(stack) || stack <= 0) return null;
  return {
    stack,
    parametri: {
      formato: base + (m.ante > 0 ? '_ante' : ''),
      stack: String(Math.round(stack * 100) / 100),
      azioni: codici.join('-') || null,
      combo: null,
      mano: manoDaCarte(eroe.carte),
    },
  };
}

function codiceDi(
  a: { tipo: string; tipoOriginale?: string; totaleStrada: number },
  bigBlind: number,
): string {
  switch (a.tipo) {
    case 'FOLD':
      return 'F';
    case 'CHECK':
      return 'X';
    case 'CALL':
      return 'C';
    case 'ALLIN':
      return a.tipoOriginale === 'CALL' ? 'C' : 'RAI';
    default:
      return `R${Math.round((a.totaleStrada / bigBlind) * 100) / 100}`;
  }
}
