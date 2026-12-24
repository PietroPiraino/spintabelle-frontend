// Il testo delle condizioni d'uso, estratto dal template: serve all'archivio
// (`scripts/archivia-condizioni.mjs`) e alla guardia che lo confronta.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TEMPLATE =
  'src/app/features/legal/condizioni-uso/condizioni-uso.component.html';

/** La versione che la pagina dichiara e che si manda col consenso. */
export async function versioneCorrente() {
  const m = await import(
    pathToFileURL(resolve(REPO, 'src/app/core/condizioni.constants.ts')).href
  );
  return m.CONDIZIONI_VERSIONE;
}

/** Solo le parole, un blocco per riga: gli a-capo del sorgente non contano. */
export function testoDaTemplate(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/(p|h1|h2|li|span)>/g, '\u0000')
    .replace(/<[^>]+>/g, '')
    .replace(/&#64;/g, '@')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .split('\u0000')
    .map((r) => r.replace(/\s+/g, ' ').trim())
    .filter((r) => r && !r.includes('{{'))
    .join('\n\n');
}

export function testoCorrente() {
  return testoDaTemplate(readFileSync(resolve(REPO, TEMPLATE), 'utf8'));
}

export const fileArchivio = (versione) =>
  resolve(REPO, `docs/condizioni-uso/${versione}.txt`);
