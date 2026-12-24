// Il tema «Natale» vive in più file che nessun compilatore mette a confronto:
// la data di fine sta nello script anti-lampo di src/index.html, in
// public/404.html e in theme.service.ts; i token stanno in src/index.html
// mentre quelli degli altri temi in _tokens.scss.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const leggi = (p) => readFileSync(join(RADICE, p), 'utf8');

const INDEX = leggi('src/index.html');
const PAGINE = { 'src/index.html': INDEX, 'public/404.html': leggi('public/404.html') };
const SERVIZIO = leggi('src/app/core/services/theme.service.ts');

const dateDi = (testo) => [...testo.matchAll(/Date\.parse\('([^']+)'\)/g)].map((m) => m[1]);
const FINE = dateDi(SERVIZIO)[0];

/** Lo script anti-lampo, quello che scrive data-theme. */
function scriptTema(html) {
  const s = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .find((t) => t.includes('dataset.theme'));
  assert.ok(s, 'script del tema non trovato');
  return s;
}

/** Lo esegue davvero, con un orologio e un localStorage finti. */
function esegui(html, adesso, memoria = {}, scuro = false) {
  const dataset = {};
  const store = { ...memoria };
  class DataFinta extends Date {
    static now() {
      return Date.parse(adesso);
    }
  }
  vm.runInNewContext(scriptTema(html), {
    Date: DataFinta,
    document: { documentElement: { dataset } },
    matchMedia: () => ({ matches: scuro }),
    localStorage: {
      getItem: (k) => store[k] ?? null,
      removeItem: (k) => delete store[k],
      setItem: (k, v) => (store[k] = v),
    },
  });
  return { tema: dataset.theme, store };
}

test('la data di fine è la stessa nei tre posti, ed è la mezzanotte italiana', () => {
  assert.ok(FINE, 'theme.service.ts non dichiara la data');
  assert.match(FINE, /T00:00:00\+01:00$/);
  assert.equal(dateDi(SERVIZIO).length, 1);
  for (const [file, html] of Object.entries(PAGINE)) assert.deepEqual(dateDi(html), [FINE], file);
});

const PRIMA = new Date(Date.parse(FINE) - 60_000).toISOString();
const DOPO = new Date(Date.parse(FINE)).toISOString();

for (const [file, html] of Object.entries(PAGINE)) {
  test(`${file}: in stagione è Natale per tutti, anche per chi aveva un tema`, () => {
    assert.equal(esegui(html, PRIMA).tema, 'natale');
    assert.equal(esegui(html, PRIMA, { 'bff-theme': 'light' }).tema, 'natale');
  });

  test(`${file}: chi lo ha spento tiene il suo tema`, () => {
    const r = esegui(html, PRIMA, { 'bff-theme': 'tramonto', 'bff-natale': 'off' });
    assert.equal(r.tema, 'tramonto');
    assert.equal(r.store['bff-natale'], 'off');
  });

  test(`${file}: a mezzanotte torna il tema di prima e la chiave sparisce`, () => {
    const r = esegui(html, DOPO, { 'bff-theme': 'dark', 'bff-natale': 'off' });
    assert.equal(r.tema, 'dark');
    assert.ok(!('bff-natale' in r.store));
    assert.equal(esegui(html, DOPO).tema, 'light');
    assert.equal(esegui(html, DOPO, {}, true).tema, 'dark');
  });
}

test('Natale ridefinisce ogni token che ridefinisce Notte', () => {
  // Il tema è scuro: un token dimenticato ricade sul valore di Ghiaccio, cioè
  // testo scuro su fondo scuro, senza un errore da nessuna parte.
  const nomi = (css) => new Set([...css.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]));
  const notte = leggi('src/styles/_tokens.scss').match(/:root\[data-theme='dark'\] \{([\s\S]*?)\n\}/);
  const natale = INDEX.match(/:root\[data-theme='natale'\] \{([\s\S]*?)\n    \}/);
  assert.ok(notte && natale, 'blocco dei token non trovato');
  const attesi = nomi(notte[1]);
  assert.ok(attesi.size > 30, `letti solo ${attesi.size} token di Notte`);
  const presenti = nomi(natale[1]);
  assert.deepEqual([...attesi].filter((t) => !presenti.has(t)), []);
  assert.match(natale[1], /color-scheme: dark/);
});
