import { disegnaFronte, disegnaOmbra } from './carte-disegno';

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

  it('l’oro sta solo sul filetto, non sui semi', () => {
    const { oro } = disegnaFronte('4', null);
    expect(pixel(oro, 178, 146)[0]).toBe(0);
    expect(pixel(oro, 15, oro.height / 2)[0]).toBeGreaterThan(100);
  });

  it('⚠️ il pesce sta su un medaglione blu, mai sull’avorio', async () => {
    const pesce = new Image();
    pesce.src =
      'data:image/svg+xml,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="866" height="676"/>');
    await pesce.decode();
    const { disegno, oro } = disegnaFronte('4', pesce);
    const x = disegno.width / 2;
    const y = Math.round(disegno.height / 2);
    const [r, g, b] = pixel(disegno, x, y);
    expect(r).toBeLessThan(60);
    expect(b).toBeGreaterThan(g);
    expect(pixel(oro, x, y - 108)[0]).withContext('anello').toBeGreaterThan(200);
    expect(pixel(oro, x, y)[0]).withContext('centro').toBe(0);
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
