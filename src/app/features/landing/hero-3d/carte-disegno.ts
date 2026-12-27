// Le carte disegnate su canvas. Ogni carta ha due tele: il disegno e la mappa
// dell'oro (bianco dove il materiale brilla come una lamina).

/** Misure della carta in unità di scena e della sua texture in pixel. */
export const CARTA = { larga: 2.3, alta: 3.22, raggio: 0.17, spessa: 0.05 };
const W = 512;
const H = 717;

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

/** Il pesce del marchio al centro della carta. */
function disegnaPesce(
  ctx: CanvasRenderingContext2D,
  pesce: HTMLImageElement,
  largo: number,
): void {
  const alto = (largo * pesce.naturalHeight) / pesce.naturalWidth;
  ctx.drawImage(pesce, (W - largo) / 2, (H - alto) / 2, largo, alto);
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
  if (valore === '4' && pesce) disegnaPesce(ctx, pesce, 176);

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

export function disegnaDorso(pesce: HTMLImageElement | null): TeleCarta {
  const [disegno, ctx] = tela(AVORIO);
  const [oro, octx] = tela('#000');
  const M = 26; // bordo avorio

  const pannello = new Path2D();
  pannello.roundRect(M, M, W - 2 * M, H - 2 * M, 24);
  const blu = ctx.createLinearGradient(0, 0, W, H);
  blu.addColorStop(0, '#2b4178');
  blu.addColorStop(0.55, '#1a2a52');
  blu.addColorStop(1, '#111b36');
  ctx.fillStyle = blu;
  ctx.fill(pannello);

  // squame: dal basso in alto, così ogni fila copre la testa di quella sotto
  const R = 37;
  for (const c of [ctx, octx]) {
    c.save();
    c.clip(pannello);
  }
  let fila = 0;
  for (let y = H; y > -R; y -= R * 0.78, fila++) {
    for (let x = (fila % 2) * R; x < W + R; x += R * 2) {
      const tinta = ctx.createLinearGradient(0, y - R, 0, y + R);
      const f = 1 - y / H;
      tinta.addColorStop(0, `rgba(12, 20, 42, 0.9)`);
      tinta.addColorStop(1, `rgba(${40 + 34 * f}, ${62 + 44 * f}, ${116 + 56 * f}, 0.95)`);
      ctx.fillStyle = tinta;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.fill();
      octx.fillStyle = '#000';
      octx.beginPath();
      octx.arc(x, y, R, 0, Math.PI * 2);
      octx.fill();
      octx.strokeStyle = '#6a6a6a';
      octx.lineWidth = 2.5;
      octx.stroke();
    }
  }
  for (const c of [ctx, octx]) c.restore();

  // medaglione col pesce
  const cx = W / 2;
  const cy = H / 2;
  const fondo = ctx.createRadialGradient(cx, cy - 40, 20, cx, cy, 150);
  fondo.addColorStop(0, '#22355f');
  fondo.addColorStop(1, '#0d152b');
  ctx.fillStyle = fondo;
  ctx.beginPath();
  ctx.arc(cx, cy, 142, 0, Math.PI * 2);
  ctx.fill();
  octx.fillStyle = '#000';
  octx.beginPath();
  octx.arc(cx, cy, 142, 0, Math.PI * 2);
  octx.fill();
  octx.strokeStyle = '#fff';
  octx.lineWidth = 7;
  octx.stroke();
  octx.lineWidth = 2;
  octx.beginPath();
  octx.arc(cx, cy, 126, 0, Math.PI * 2);
  octx.stroke();
  if (pesce) {
    disegnaPesce(ctx, pesce, 196);
  } else {
    ctx.fillStyle = '#ff6a1f';
    disegnaFiori(ctx, cx, cy, 130);
  }

  // cornice in lamina
  octx.lineWidth = 6;
  octx.beginPath();
  octx.roundRect(M + 13, M + 13, W - 2 * M - 26, H - 2 * M - 26, 15);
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
