// Archivia il testo delle condizioni d'uso sotto la sua versione, in
// `docs/condizioni-uso/<versione>.txt`.
//
//   node scripts/archivia-condizioni.mjs [--bozza]
//
// ⚠️ Un testo già PUBBLICATO non si riscrive: qualcuno l'ha accettato, e il file
// è ciò che dimostra che cosa. Per questo, se il file c'è già ed è diverso, lo
// script si ferma: il testo nuovo vuole una versione nuova. `--bozza` serve solo
// finché quella versione non è ancora andata online.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  fileArchivio,
  testoCorrente,
  versioneCorrente,
} from './lib/condizioni-uso.mjs';

const versione = await versioneCorrente();
const file = fileArchivio(versione);
const testo = `Condizioni d'uso di bestfishforever.it, versione ${versione}\n\n${testoCorrente()}\n`;
const vecchio = existsSync(file) ? readFileSync(file, 'utf8') : null;

if (vecchio === testo) console.log(`Già archiviata: ${file}`);
else if (vecchio && !process.argv.includes('--bozza')) {
  console.error(
    `La versione ${versione} è già archiviata con un testo diverso.\n` +
      `Se è già online: cambia CONDIZIONI_VERSIONE (e aggiungila nel backend).\n` +
      `Se non è mai uscita: rilancia con --bozza.`,
  );
  process.exitCode = 1;
} else {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, testo);
  console.log(`Archiviata: ${file}`);
}
