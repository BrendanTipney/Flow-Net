import { error } from '@sveltejs/kit';
import { loadSeed } from '$lib/model/load.ts';
import { expandSeed } from '$lib/model/expand.ts';
import type { EntryGenerator } from './$types';

export const entries: EntryGenerator = () => {
  const g = expandSeed(loadSeed('seed/rope-dart'));
  return g.variants.map((v) => ({ family: v.family, slug: v.slug }));
};

export async function load({ params, parent }) {
  const { graph } = await parent();
  const v = graph.variants.find((x) => x.family === params.family && x.slug === params.slug);
  if (!v) error(404, 'Move not found');
  return { id: v.id };
}
