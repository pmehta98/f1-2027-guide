// Validates data/parts.json and keeps src/data/parts.json in sync (formatted, 2-space indent).
import { readFileSync, writeFileSync } from 'node:fs';

const EXPECTED = [
  'front-wing', 'nose-cone', 'sidepods', 'engine-cover', 'floor-diffuser', 'rear-wing',
  'survival-cell', 'halo', 'plank', 'steering-wheel', 'fuel-cell', 'ice', 'turbocharger',
  'mgu-k', 'energy-store', 'exhaust', 'gearbox', 'front-suspension', 'rear-suspension',
  'brakes', 'wheel-rims', 'tyres',
];
const LAYERS = new Set(['bodywork', 'internal', 'running-gear']);

const data = JSON.parse(readFileSync('data/parts.json', 'utf8'));
const errors = [];
const cats = new Set(data.categories.map((c) => c.id));
const ids = data.parts.map((p) => p.id);

if (data.parts.length !== 22) errors.push(`expected 22 parts, found ${data.parts.length}`);
for (const id of EXPECTED) if (!ids.includes(id)) errors.push(`missing part: ${id}`);
for (const id of ids) if (!EXPECTED.includes(id)) errors.push(`unexpected part: ${id}`);
if (new Set(ids).size !== ids.length) errors.push('duplicate part ids');
for (const p of data.parts) {
  if (!LAYERS.has(p.layer)) errors.push(`${p.id}: bad layer ${p.layer}`);
  if (!cats.has(p.category)) errors.push(`${p.id}: unknown category ${p.category}`);
  if (!Array.isArray(p.rules) || !p.rules.length) errors.push(`${p.id}: no rules`);
}

if (errors.length) {
  console.error('parts.json INVALID:\n  ' + errors.join('\n  '));
  process.exit(1);
}
const out = JSON.stringify(data, null, 2) + '\n';
writeFileSync('data/parts.json', out);
writeFileSync('src/data/parts.json', out);
console.log(`parts.json OK — ${ids.length} parts, ${cats.size} categories. Synced to src/data/parts.json`);
