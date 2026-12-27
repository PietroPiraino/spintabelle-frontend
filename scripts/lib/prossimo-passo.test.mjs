// «Prossimo passo» negli articoli: la resa del server di bordo dice le stesse
// cose del componente Angular, e i pulsanti portano alla registrazione con la
// destinazione dentro.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderArticolo } from '../../functions/lib/render-news.mjs';
import { destinazioneAmmessa } from '../../src/app/core/utils/destinazioni.ts';
import { PASSO_NEWS } from '../../src/app/shared/ui/prossimo-passo/passo-news.ts';
import { injectNoindex } from './csr-noindex.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const INDEX = readFileSync(join(REPO, 'src/index.html'), 'utf8');

const html = renderArticolo(injectNoindex(INDEX), {
  _id: '1',
  slug: 'prova',
  title: 'Prova',
  body: 'Testo.',
  createdAt: '2026-12-01T10:00:00.000Z',
});

test('l’articolo composto al bordo ha il blocco, con gli stessi testi', () => {
  const da = html.indexOf('<aside class="passo"');
  assert.ok(da > 0, 'manca il blocco');
  const blocco = html.slice(da, html.indexOf('</aside>', da));
  const testo = blocco.replaceAll('&amp;', '&');
  for (const t of [PASSO_NEWS.titolo, PASSO_NEWS.testo, PASSO_NEWS.nota])
    assert.ok(testo.includes(t), `manca «${t}»`);
  const link = [...blocco.matchAll(/href="([^"]+)" rel="nofollow"[^>]*>([^<]+)</g)];
  assert.deepEqual(
    link.map((m) => [
      new URL(m[1], 'https://x.it').searchParams.get('redirect'),
      m[2],
    ]),
    PASSO_NEWS.passi.map((p) => [p.percorso, p.etichetta]),
  );
  for (const p of PASSO_NEWS.passi) assert.ok(destinazioneAmmessa(p.percorso));
  assert.ok(
    da < html.indexOf('class="news-share"'),
    'la condivisione resta in fondo',
  );
});
