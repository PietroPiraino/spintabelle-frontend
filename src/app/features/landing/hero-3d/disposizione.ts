// Dove stanno le carte della testata: mai dietro al testo. Funzioni pure, in
// pixel dell'hero; la scena le traduce in unità sue.

export interface Rettangolo {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Misure {
  larghezza: number;
  altezza: number;
  /** La colonna del testo e, dentro, l'occhiello (la prima riga). */
  testo: Rettangolo;
  occhiello: Rettangolo;
  /** Il bordo destro della pagina: sugli schermi larghi le carte non lo passano. */
  fineContenuto: number;
}

export interface Posto {
  /** `ampio` = tutte le carte a destra del testo; `stretto` = la mano sola, sopra il titolo. */
  modo: 'ampio' | 'stretto';
  /** Centro del gruppo e pixel per unità di scena. */
  cx: number;
  cy: number;
  scala: number;
}

/**
 * Mezzo ingombro del gruppo in unità di scena, dal centro, coi movimenti già
 * dentro (galleggiamento, inclinazione, prospettiva).
 */
export const INGOMBRO = {
  ampio: { x: 3.95, y: 4.1 },
  stretto: { x: 2.85, y: 2.5 },
} as const;

/** Sotto questa larghezza libera a destra del testo si passa allo `stretto`. */
export const SPAZIO_MINIMO = 300;
const ARIA = 36;

export function disponi(m: Misure): Posto {
  const sinistra = m.testo.right + ARIA;
  const destra = Math.min(m.larghezza - 12, m.fineContenuto + 70);
  if (destra - sinistra >= SPAZIO_MINIMO) {
    const { x, y } = INGOMBRO.ampio;
    const scala = Math.min(
      (destra - sinistra) / (2 * x),
      (m.altezza - 24) / (2 * y),
      92,
    );
    return {
      modo: 'ampio',
      cx: sinistra + (destra - sinistra) / 2,
      cy: m.altezza / 2,
      scala,
    };
  }

  // Sul telefono il testo è largo quanto lo schermo: la mano sta nell'angolo in
  // alto a destra, sopra il titolo e accanto all'occhiello. Il posto glielo
  // lascia il `padding-top` di `.hero__inner`.
  const { x, y } = INGOMBRO.stretto;
  const libera = m.occhiello.bottom - 4;
  const larga = m.larghezza - m.occhiello.right - 18;
  const scala = Math.min(Math.max(libera - 8, 90) / (2 * y), larga / (2 * x), 52);
  return {
    modo: 'stretto',
    cx: m.larghezza - 8 - scala * x,
    cy: libera - scala * y,
    scala,
  };
}

/**
 * Quanto si vede un seme della polvere in quel punto: dietro al testo quasi
 * niente, poi sale entro 140 px dal bordo della colonna.
 */
export function visibilitaPolvere(x: number, y: number, testo: Rettangolo): number {
  const dx = Math.max(testo.left - x, 0, x - testo.right);
  const dy = Math.max(testo.top - y, 0, y - testo.bottom);
  const t = Math.min(Math.hypot(dx, dy) / 140, 1);
  return 0.12 + 0.88 * t * t * (3 - 2 * t);
}
