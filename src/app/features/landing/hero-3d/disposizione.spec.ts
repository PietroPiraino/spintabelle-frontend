import { INGOMBRO, SPAZIO_MINIMO, disponi, visibilitaPolvere, type Misure } from './disposizione';

const misure = (larghezza: number, altezza: number, testo: Misure['testo'], fine = larghezza): Misure => ({
  larghezza,
  altezza,
  testo,
  occhiello: { left: testo.left, top: testo.top, right: testo.left + 210, bottom: testo.top + 16 },
  fineContenuto: fine,
});
const lati = (m: Misure) => {
  const p = disponi(m);
  const i = INGOMBRO[p.modo];
  return {
    ...p,
    sx: p.cx - i.x * p.scala,
    dx: p.cx + i.x * p.scala,
    su: p.cy - i.y * p.scala,
    giu: p.cy + i.y * p.scala,
  };
};

describe('disposizione delle carte nella home', () => {
  it('⚠️ da computer le carte stanno tutte a destra del testo e dentro lo schermo', () => {
    for (const [w, h, destra, fine] of [
      [1024, 703, 640, 1024],
      [1100, 735, 640, 1100],
      [1280, 657, 670, 1230],
      [1440, 835, 750, 1310],
      [1920, 859, 990, 1550],
      [2560, 860, 1310, 1870],
    ]) {
      const m = misure(w, h, { left: destra - 620, top: 190, right: destra, bottom: 620 }, fine);
      const p = lati(m);
      expect(p.modo).withContext(`${w}`).toBe('ampio');
      expect(p.sx).withContext(`${w}: sinistra`).toBeGreaterThan(destra + 20);
      expect(p.dx).withContext(`${w}: destra`).toBeLessThanOrEqual(w);
      expect(p.su).withContext(`${w}: alto`).toBeGreaterThanOrEqual(0);
      expect(p.giu).withContext(`${w}: basso`).toBeLessThanOrEqual(h);
    }
  });

  it('⚠️ da telefono la mano sta sopra il titolo e accanto all’occhiello', () => {
    for (const [w, h, alto] of [
      [360, 680, 90],
      [390, 779, 150],
      [430, 860, 190],
      [820, 860, 235],
    ]) {
      const m = misure(w, h, { left: 20, top: alto, right: Math.min(w - 20, 640), bottom: alto + 440 });
      const p = lati(m);
      expect(p.modo).withContext(`${w}`).toBe('stretto');
      expect(p.sx).withContext(`${w}: sinistra`).toBeGreaterThan(m.occhiello.right);
      expect(p.dx).withContext(`${w}: destra`).toBeLessThanOrEqual(w);
      expect(p.giu).withContext(`${w}: basso`).toBeLessThanOrEqual(m.occhiello.bottom);
      expect(p.su).withContext(`${w}: alto`).toBeGreaterThanOrEqual(-1);
    }
  });

  it('passa alla mano sola quando a destra non c’è posto', () => {
    const testo = { left: 20, top: 200, right: 640, bottom: 640 };
    expect(disponi(misure(640 + 36 + SPAZIO_MINIMO + 11, 800, testo)).modo).toBe('stretto');
    expect(disponi(misure(640 + 36 + SPAZIO_MINIMO + 13, 800, testo)).modo).toBe('ampio');
  });

  it('la polvere quasi sparisce dietro al testo e torna piena lontano', () => {
    const testo = { left: 100, top: 100, right: 500, bottom: 400 };
    expect(visibilitaPolvere(300, 250, testo)).toBeCloseTo(0.12);
    expect(visibilitaPolvere(570, 250, testo)).toBeGreaterThan(0.3);
    expect(visibilitaPolvere(700, 250, testo)).toBeCloseTo(1);
  });
});
