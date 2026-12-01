import { loadSeed } from '$lib/model/load.ts';
import { expandSeed } from '$lib/model/expand.ts';
import type { GraphData } from '$lib/graph.ts';

export const prerender = true;

export function load(): { graph: GraphData; builtAt: string } {
  const seed = loadSeed('seed/rope-dart');
  const g = expandSeed(seed);
  return {
    graph: { prop: seed.prop, families: seed.families, templates: seed.templates, media: seed.media, variants: g.variants, edges: g.edges },
    builtAt: new Date().toISOString().slice(0, 10),
  };
}
