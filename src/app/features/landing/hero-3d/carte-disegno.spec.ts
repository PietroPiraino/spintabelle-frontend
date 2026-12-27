import { disegnaDorso, disegnaFronte, disegnaOmbra } from './carte-disegno';

const pixel = (tela: HTMLCanvasElement, x: number, y: number) =>
  tela.getContext('2d')!.getImageData(x, y, 1, 1).data;

describe('disegno delle carte della home', () => {
  it('⚠️ i fiori sono pieni: dove i petali si toccano non c’è un buco', () => {
    const { disegno } = disegnaFronte('7', null);
    // il seme in mezzo alla fila alta: centro in (256, 252)
    for (const dy of [-6, 0, 6, 12]) {
      const [r, g, b] = pixel(disegno, 256, 252 + dy);
      expect(r + g + b)
        .withContext(`y ${dy}`)
        .toBeLessThan(300);
    }
  });

  it('l’oro sta solo dove serve: cornice e medaglione, non sul pesce', () => {
    const { oro } = disegnaDorso(null);
    const { width: w, height: h } = oro;
    expect(pixel(oro, w / 2, h / 2)[0]).toBe(0);
    expect(pixel(oro, w / 2, h / 2 - 142)[0]).toBeGreaterThan(200);
    expect(pixel(oro, 39, h / 2)[0]).toBeGreaterThan(200);
  });

  it('⚠️ l’ombra è sfumata fino al bordo della tela, o si vede il rettangolo', () => {
    const tela = disegnaOmbra();
    const { width: w, height: h } = tela;
    expect(pixel(tela, w / 2, h / 2)[3]).toBeGreaterThan(200);
    for (const [x, y] of [
      [0, h / 2],
      [w - 1, h / 2],
      [w / 2, 0],
      [w / 2, h - 1],
    ]) {
      expect(pixel(tela, x, y)[3]).withContext(`${x},${y}`).toBeLessThan(6);
    }
  });
});
