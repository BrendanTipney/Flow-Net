// Validates a prop's seed YAML, expands it into variants and inferred edges,
// prints the size of the graph and writes it to .cache/<prop>.graph.json.
//
//   npm run expand                      # rope-dart, summary only
//   npm run expand -- poi               # another prop
//   npm run expand -- rope-dart --list  # also list every variant and its exits

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSeed, SeedError } from '../src/lib/model/load.ts';
import { expandSeed } from '../src/lib/model/expand.ts';

const args = process.argv.slice(2);
const propSlug = args.find((a) => !a.startsWith('--')) ?? 'rope-dart';
const list = args.includes('--list');

let seed;
try {
  seed = loadSeed(join('seed', propSlug));
} catch (e) {
  if (e instanceof SeedError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}

const graph = expandSeed(seed);
const pad = (s: string | number, n: number) => String(s).padEnd(n);

console.log(`\n${seed.prop.name}: ${seed.families.length} families, ${seed.templates.length} templates\n`);
console.log('Variants per family');
for (const f of seed.families) {
  console.log(`  ${pad(f.name, 32)} ${graph.variantsByFamily.get(f.slug)!.length}`);
}
console.log('\nInferred edges per template');
for (const t of seed.templates) {
  console.log(`  ${pad(t.name, 32)} ${graph.edgesByTemplate.get(t.slug)!.length}`);
}

const out = new Map<string, number>();
const inn = new Map<string, number>();
for (const v of graph.variants) {
  out.set(v.id, 0);
  inn.set(v.id, 0);
}
for (const e of graph.edges) {
  out.set(e.from, out.get(e.from)! + 1);
  inn.set(e.to, (inn.get(e.to) ?? 0) + 1);
}
const outs = [...out.values()];
const avg = outs.reduce((a, b) => a + b, 0) / Math.max(outs.length, 1);
console.log(`\nTotal: ${graph.variants.length} variants, ${graph.edges.length} inferred edges`);
console.log(`Exits per variant: min ${Math.min(...outs)}, avg ${avg.toFixed(1)}, max ${Math.max(...outs)}`);
const unreachable = graph.variants.filter((v) => inn.get(v.id) === 0);
if (unreachable.length) console.log(`Variants with no way in: ${unreachable.length}`);

if (list) {
  const byId = new Map(graph.variants.map((v) => [v.id, v]));
  const tName = new Map(seed.templates.map((t) => [t.slug, t.name]));
  for (const v of graph.variants) {
    console.log(`\n${v.displayName}`);
    for (const e of graph.edges.filter((e) => e.from === v.id)) {
      console.log(`  -> [${tName.get(e.template)}] ${byId.get(e.to)?.displayName ?? e.to}`);
    }
  }
}

mkdirSync('.cache', { recursive: true });
const file = join('.cache', `${propSlug}.graph.json`);
writeFileSync(
  file,
  JSON.stringify(
    { prop: seed.prop, families: seed.families, templates: seed.templates, variants: graph.variants, edges: graph.edges },
    null,
    2,
  ),
);
console.log(`\nWrote ${file}`);
