// Come si ottengono i punti BFF: un testo solo, in Affiliazioni e nel Negozio.
//
// Fino al 27/12/2026 le due pagine si contraddicevano — «più giochi, più punti»
// di là, «una formula premierebbe il volume, e non lo vogliamo premiare» di qua —
// mentre l'informativa pubblica la formula vera. ⚠️ E legare i punti a quanto si
// gioca su una pagina pubblica è un incentivo (art. 9 DL 87/2018).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const PAGINE = [
  'src/app/features/affiliations/affiliations.component.html',
  'src/app/features/shop/shop.component.html',
];
const VIETATE = [
  /pi[uù] giochi/i,
  /volume/i,
  /giocando/i,
  /guadagn/i,
  /formula/i,
  /cambio con l.euro/i,
];

for (const pagina of PAGINE) {
  test(`${pagina}: i punti senza promesse né contraddizioni`, () => {
    const testo = readFileSync(pagina, 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    assert.match(testo, /I punti li assegna la scuola/);
    assert.match(testo, /trovi data e motivo di ogni accredito/);
    for (const re of VIETATE) assert.doesNotMatch(testo, re);
  });
}
