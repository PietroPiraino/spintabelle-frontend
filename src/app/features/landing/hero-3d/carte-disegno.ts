// Le carte disegnate su canvas. Ogni carta ha due tele: il disegno e la mappa
// dell'oro (bianco dove il materiale brilla come una lamina).

/** Misure della carta in unità di scena e della sua texture in pixel. */
export const CARTA = { larga: 2.3, alta: 3.22, raggio: 0.17, spessa: 0.05 };
const W = 512;
const H = 717;
const RAGGIO_MEDAGLIONE = 108;

const NAVY = '#16223f';
const AVORIO = '#fffdf8';
const FONT = '"Bricolage Grotesque", "Segoe UI", sans-serif';

export interface TeleCarta {
  disegno: HTMLCanvasElement;
  oro: HTMLCanvasElement;
}

/** Il fiori del marchio: gli stessi tracciati di `--mask-fiori`. */
const PETALI = [
  [12, 7.3],
  [7.1, 13.3],
  [16.9, 13.3],
];
const GAMBO =
  'M10.6 10c.4 4.4-.6 7.6-3 9.8-.5.5-.2 1.2.5 1.2h7.8c.7 0 1-.7.5-1.2-2.4-2.2-3.4-5.4-3-9.8z';

function tela(sfondo: string): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = sfondo;
  ctx.fillRect(0, 0, W, H);
  return [canvas, ctx];
}

/** Un fiori centrato in (x, y), alto `lato`; `giu` lo capovolge. */
function disegnaFiori(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lato: number,
  giu = false,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (giu) ctx.rotate(Math.PI);
  ctx.scale(lato / 18, lato / 18);
  ctx.translate(-12, -12);
  // un pezzo alla volta: in un tracciato solo le sovrapposizioni si bucano
  for (const [px, py] of PETALI) {
    ctx.beginPath();
    ctx.arc(px, py, 4.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fill(new Path2D(GAMBO));
  ctx.restore();
}

/**
 * Il pesce del marchio al centro della carta, dentro un medaglione blu.
 * ⚠️ Mai nudo sull'avorio: occhio, denti e fiori sono tagli nel disegno, e sul
 * bianco diventano buchi bianchi. Il logo vive sul blu.
 */
function disegnaMedaglione(
  ctx: CanvasRenderingContext2D,
  oro: CanvasRenderingContext2D,
  pesce: HTMLImageElement,
): void {
  const x = W / 2;
  const y = H / 2;
  const fondo = ctx.createRadialGradient(x, y - 30, 10, x, y, RAGGIO_MEDAGLIONE);
  fondo.addColorStop(0, '#1d3059');
  fondo.addColorStop(1, '#0e1d37');
  ctx.fillStyle = fondo;
  ctx.beginPath();
  ctx.arc(x, y, RAGGIO_MEDAGLIONE, 0, Math.PI * 2);
  ctx.fill();
  const largo = RAGGIO_MEDAGLIONE * 1.42;
  const alto = (largo * pesce.naturalHeight) / pesce.naturalWidth;
  ctx.drawImage(pesce, x - largo / 2, y - alto / 2, largo, alto);

  oro.strokeStyle = '#fff';
  for (const [raggio, spessore] of [
    [RAGGIO_MEDAGLIONE, 6],
    [RAGGIO_MEDAGLIONE - 12, 2],
  ]) {
    oro.lineWidth = spessore;
    oro.beginPath();
    oro.arc(x, y, raggio, 0, Math.PI * 2);
    oro.stroke();
  }
}

// Le posizioni dei semi di una carta vera, in frazioni dell'area centrale.
const SEMI: Record<'7' | '4', [number, number][]> = {
  '7': [
    [0, 0],
    [1, 0],
    [0.5, 0.25],
    [0, 0.5],
    [1, 0.5],
    [0, 1],
    [1, 1],
  ],
  '4': [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
};

export function disegnaFronte(
  valore: '7' | '4',
  pesce: HTMLImageElement | null,
): TeleCarta {
  const [disegno, ctx] = tela(AVORIO);
  const [oro, octx] = tela('#000');

  // carta appena più calda verso i bordi: non un rettangolo bianco
  const luce = ctx.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H / 2, H * 0.62);
  luce.addColorStop(0, 'rgba(255, 255, 255, 0)');
  luce.addColorStop(1, 'rgba(226, 208, 176, 0.34)');
  ctx.fillStyle = luce;
  ctx.fillRect(0, 0, W, H);

  const inchiostro = ctx.createLinearGradient(0, 0, 0, H);
  inchiostro.addColorStop(0, '#243766');
  inchiostro.addColorStop(1, NAVY);
  ctx.fillStyle = inchiostro;

  for (const [fx, fy] of SEMI[valore]) {
    disegnaFiori(ctx, 178 + fx * 156, 146 + fy * 425, 92, fy > 0.5);
  }
  // il centro del quattro è vuoto: ci sta il pesce
  if (valore === '4' && pesce) disegnaMedaglione(ctx, octx, pesce);

  // indici: in alto a sinistra, e capovolti in basso a destra
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 112px ${FONT}`;
  for (const giu of [false, true]) {
    ctx.save();
    if (giu) {
      ctx.translate(W, H);
      ctx.rotate(Math.PI);
    }
    ctx.fillStyle = NAVY;
    ctx.fillText(valore, 62, 112);
    disegnaFiori(ctx, 62, 156, 56);
    ctx.restore();
  }

  // filetto in lamina
  octx.strokeStyle = '#9a9a9a';
  octx.lineWidth = 3;
  octx.beginPath();
  octx.roundRect(15, 15, W - 30, H - 30, 26);
  octx.stroke();
  return { disegno, oro };
}

/** L'ombra morbida che ogni carta lascia su quello che ha dietro. */
export function disegnaOmbra(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 200;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;
  // solo l'ombra: il rettangolo che la proietta sta fuori dalla tela
  ctx.shadowColor = '#fff';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetX = 1000;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(50 - 1000, 50, 100, 140, 10);
  ctx.fill();
  return canvas;
}
