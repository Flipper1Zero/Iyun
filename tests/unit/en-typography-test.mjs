// checks when the translation strip bolds a literal part (en-typography.js) only splits on a clear marker, plain text is the answer whenever its not clear
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(clientPath(root, 'en-typography.js'), 'utf8'), sandbox);
const { splitEnDisplay } = sandbox.window.IYUN_EN_TYPO;

let checks = 0;
function split(text, kind, literal) {
  assert.equal(splitEnDisplay(text, { kind }).literal, literal, text);
  checks++;
}
// rashi + tosafot openings
split('Fats - of all (types) of sacrifices', 'commentary', 'Fats');
split(
  'Until dawn - The entire night is called the time of lying down.',
  'commentary',
  'Until dawn'
);
split(
  'UNTIL THE END OF THE FIRST WATCH- A third of the night',
  'commentary',
  'UNTIL THE END OF THE FIRST WATCH'
);
split('R. Eliezer says - until the end of the first watch', 'commentary', 'R. Eliezer says');
// a dash that keeps the same sentence going is just punctuation
split('He said it - and he was right', 'commentary', '');
split('The time had passed - which is why he waited', 'commentary', '');
// already a sentence before the dash, or too long to be an opening
split(
  'From what time do we read the shema? From the time - that the Kohanim enter',
  'commentary',
  ''
);
split(
  'This is a very long opening that goes on and on for many more words than a dibur - explanation',
  'commentary',
  ''
);
// gemara translations only split on an all caps opening, never on the mishna or gemara label
split('The poor person stands outside - in the public domain', 'gemara', '');
split('AND THE SAGES SAY - until midnight.', 'gemara', 'AND THE SAGES SAY');
split('MISHNA - The acts of carrying out', 'gemara', '');
split('', 'gemara', '');

console.log('en-typography: ' + checks + ' checks passed');
