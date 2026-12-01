// Builds the explorer site into build/site/index.html: a single
// self-contained page with the expanded graph inlined.
//
//   npm run build:site [-- <prop>]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSeed } from '../src/model/load.ts';
import { expandSeed } from '../src/model/expand.ts';

const propSlug = process.argv[2] ?? 'rope-dart';
const seed = loadSeed(join('seed', propSlug));
const graph = expandSeed(seed);

const data = JSON.stringify({
  prop: seed.prop,
  families: seed.families,
  templates: seed.templates,
  variants: graph.variants,
  edges: graph.edges,
  builtAt: new Date().toISOString().slice(0, 10),
}).replace(/</g, '\\u003c');

const read = (f: string) => readFileSync(join('site', f), 'utf8');
const html = read('index.html')
  .replace('/*STYLE*/', () => read('style.css'))
  .replace('/*SCRIPT*/', () => read('app.js'))
  .replace('/*DATA*/', () => data);

mkdirSync('build/site', { recursive: true });
writeFileSync('build/site/index.html', html);
console.log(`Wrote build/site/index.html (${graph.variants.length} variants, ${graph.edges.length} edges)`);
