// I testi si leggono in tutti e quattro i temi: grigi e link stanno ad almeno
// 4,5 di contrasto sul fondo peggiore del loro tema (WCAG AA). Fino al
// 27/12/2026 il grigio più chiaro valeva 2,3 e nessuno se ne accorgeva.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const tokens = readFileSync(new URL('../../src/styles/_tokens.scss', import.meta.url), 'utf8');
const index = readFileSync(new URL('../../src/index.html', import.meta.url), 'utf8');

const blocco = (testo, inizio) => {
  const i = testo.indexOf(inizio);
  assert.notEqual(i, -1, `blocco «${inizio}» non trovato`);
  return testo.slice(i, testo.indexOf('\n}', i) === -1 ? undefined : testo.indexOf('\n}', i));
};
const natale = (() => {
  const i = index.indexOf('--copper-testo');
  assert.notEqual(i, -1, 'token di Natale non trovati');
  return index.slice(index.lastIndexOf('{', i), index.indexOf('}', i));
})();
const TEMI = {
  ghiaccio: blocco(tokens, ':root {'),
  tramonto: blocco(tokens, ":root[data-theme='tramonto'] {"),
  notte: blocco(tokens, ":root[data-theme='dark'] {"),
  natale,
};

const colore = (css, nome) => {
  const m = css.match(new RegExp(`--${nome}:\\s*(#[0-9a-f]{6}|rgba\\([^)]*\\))`, 'i'));
  assert.ok(m, `--${nome} non trovato`);
  if (m[1][0] === '#') return [1, 3, 5].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  return m[1].match(/[\d.]+/g).map(Number);
};
const luce = (c) => {
  const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrasto = (testo, fondo) => {
  const a = testo[3];
  const sopra = luce([0, 1, 2].map((i) => testo[i] * a + fondo[i] * (1 - a)));
  const sotto = luce(fondo.slice(0, 3));
  return (Math.max(sopra, sotto) + 0.05) / (Math.min(sopra, sotto) + 0.05);
};

for (const [tema, css] of Object.entries(TEMI)) {
  test(`${tema}: grigi e link leggibili sul fondo peggiore`, () => {
    const fondi = ['bg-0', 'bg-1', 'surface-1', 'surface-2'].map((n) => colore(css, n));
    const peggio = (nome) => Math.min(...fondi.map((f) => contrasto(colore(css, nome), f)));
    for (const nome of ['text-muted', 'text-faint', 'copper-testo', 'gold-text', 'felt-testo', 'danger']) {
      assert.ok(peggio(nome) >= 4.5, `--${nome}: ${peggio(nome).toFixed(2)}`);
    }
    // restano due livelli, non uno
    assert.ok(peggio('text-muted') > peggio('text-faint') + 0.8, 'i due grigi si confondono');
  });
}
