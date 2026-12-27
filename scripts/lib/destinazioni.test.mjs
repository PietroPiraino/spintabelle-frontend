// Le pagine a cui si torna dopo la conferma dell'email sono le stesse nel sito e
// nel server: una aggiunta da una parte sola si perderebbe in silenzio.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  PAGINE_DESTINAZIONE,
  destinazioneAmmessa,
} from '../../src/app/core/utils/destinazioni.ts';

const QUI = dirname(fileURLToPath(import.meta.url));
const SERVER = resolve(
  QUI,
  '../../../backend/src/common/config/destinazioni.ts',
);

test('le nostre pagine sì, il resto no', () => {
  for (const si of ['/abbonati', '/tabelle/?formato=spin&stack=10', '/live/a1/stanza'])
    assert.equal(destinazioneAmmessa(si), si);
  for (const no of ['//x.it', 'https://x.it', '/admin', '/tabelle/../admin', '/', null])
    assert.equal(destinazioneAmmessa(no), null);
});

test(
  'stesso elenco del server',
  { skip: !existsSync(SERVER) && 'il server non è in questa cartella' },
  async () => {
    const server = await import(pathToFileURL(SERVER).href);
    assert.deepEqual([...PAGINE_DESTINAZIONE], [...server.PAGINE_DESTINAZIONE]);
  },
);
