// Le condizioni d'uso sono una prova: «ha accettato la versione X» vale solo se
// di X si conosce il testo. Due modi di romperla in silenzio:
//
//  1. si ritocca il testo senza cambiare versione → chi ha accettato prima
//     risulta aver accettato parole che non ha mai letto;
//  2. si cambia la versione qui e non nel backend → la casella risponde 400 e
//     nessuno apre più una lezione.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  REPO,
  fileArchivio,
  testoCorrente,
  testoDaTemplate,
  versioneCorrente,
} from './condizioni-uso.mjs';

test('il testo in pagina è quello archiviato sotto la sua versione', async () => {
  const versione = await versioneCorrente();
  const file = fileArchivio(versione);
  assert.ok(
    existsSync(file),
    `Manca ${file}: node scripts/archivia-condizioni.mjs`,
  );
  assert.ok(
    readFileSync(file, 'utf8').includes(testoCorrente()),
    `Il testo delle condizioni è cambiato ma la versione è ancora ${versione}. Se è già online cambia CONDIZIONI_VERSIONE; se è una bozza: node scripts/archivia-condizioni.mjs --bozza`,
  );
});

test('⚠️ il divieto di registrare c’è, ed è scritto per esteso', () => {
  assert.match(
    testoCorrente(),
    /È vietato registrarli, copiarli e condividerli\./,
  );
});

test('gli a-capo del sorgente non sono un cambio di testo', () => {
  assert.equal(
    testoDaTemplate('<p>uno\n   <strong>due</strong></p>\n<p>{{ data }}</p>'),
    testoDaTemplate('<p>uno <strong>due</strong></p>'),
  );
});

test('il backend accetta questa versione, e non ne pretende una più nuova', async (t) => {
  const file = resolve(REPO, '../backend/src/common/condizioni-uso.ts');
  if (!existsSync(file)) return t.skip('backend non presente');
  const be = await import(pathToFileURL(file).href);
  const versione = await versioneCorrente();
  assert.ok(
    be.CONDIZIONI_VERSIONI.includes(versione),
    `Aggiungi '${versione}' a CONDIZIONI_VERSIONI nel backend e pubblicalo PRIMA del frontend`,
  );
  assert.ok(
    be.CONDIZIONI_VERSIONE_MINIMA <= versione,
    'il backend pretende un testo che la pagina non mostra ancora',
  );
});
