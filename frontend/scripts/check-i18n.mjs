// Checks that the Russian and English dictionaries have the same keys and
// that every t('...') key used in the code exists.   Run: npm run check:i18n
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ru from '../src/i18n/ru.js';
import en from '../src/i18n/en.js';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

function flatten(node, prefix = '', out = new Set()) {
  if (Array.isArray(node) || typeof node !== 'object' || node === null) {
    out.add(prefix);
    return out;
  }
  Object.entries(node).forEach(([key, value]) => flatten(value, prefix ? `${prefix}.${key}` : key, out));
  return out;
}

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(jsx?|mjs)$/.test(name) && !path.includes('i18n')) out.push(path);
  }
  return out;
}

const ruKeys = flatten(ru);
const enKeys = flatten(en);
let problems = 0;

for (const key of ruKeys) if (!enKeys.has(key)) { console.log('missing in en:', key); problems += 1; }
for (const key of enKeys) if (!ruKeys.has(key)) { console.log('missing in ru:', key); problems += 1; }

const has = (key) => ruKeys.has(key) || [...ruKeys].some((k) => k.startsWith(`${key}.`));
const used = new Set();
const dynamic = new Set();
for (const file of files(src)) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/\bt\(\s*'([^']+)'/g)) used.add(match[1]);
  for (const match of text.matchAll(/\bt\(\s*`([^`]+)`/g)) dynamic.add(match[1]);
}
for (const key of used) if (!has(key)) { console.log('used but not defined:', key); problems += 1; }
for (const template of dynamic) {
  const prefix = template.split('${')[0].replace(/\.$/, '');
  if (prefix && !has(prefix) && ![...ruKeys].some((k) => k.startsWith(prefix))) {
    console.log('dynamic key prefix not defined:', template);
    problems += 1;
  }
}

console.log(`${ruKeys.size} keys, ${used.size} static uses, ${dynamic.size} dynamic patterns, ${problems} problem(s)`);
process.exit(problems ? 1 : 0);
