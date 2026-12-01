import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandFamily, expandSeed, isValidVariant, variantId } from './expand.ts';
import { loadSeed, validateSeed } from './load.ts';
import type { Family, Prop, Seed } from './types.ts';

const prop: Prop = {
  slug: 'test',
  name: 'Test',
  handedness: 'distinct',
  attributes: [
    { key: 'plane', label: 'Plane', scope: 'move', values: [{ value: 'wall', label: 'Wall' }, { value: 'wheel', label: 'Wheel' }] },
    {
      key: 'spin',
      label: 'Spin',
      scope: 'move',
      depends_on: 'plane',
      values_by: {
        wall: [{ value: 'cw', label: 'CW' }, { value: 'ccw', label: 'CCW' }],
        wheel: [{ value: 'fwd', label: 'Forward' }, { value: 'back', label: 'Backward' }],
      },
    },
    { key: 'pos', label: 'Position', scope: 'move', values: [{ value: 'front', label: 'Front' }, { value: 'behind', label: 'Behind' }] },
  ],
};

const fam = (slug: string, extra: Partial<Family> = {}): Family => ({
  slug,
  name: slug,
  aliases: [],
  description: '',
  difficulty: 1,
  tags: [],
  attribute_space: { plane: 'any', spin: 'any', pos: 'any' },
  constraints: [],
  ...extra,
});

test('dependent attributes take their values from the parent', () => {
  const vs = expandFamily(prop, fam('a'));
  assert.equal(vs.length, 8);
  assert.ok(vs.every((v) => (v.attrs.plane === 'wall') === ['cw', 'ccw'].includes(v.attrs.spin)));
});

test('constraints remove variants', () => {
  const f = fam('a', { constraints: [{ when: { pos: 'behind' }, require: { plane: 'wall' } }] });
  assert.equal(expandFamily(prop, f).length, 6);
  assert.equal(isValidVariant(prop, f, { plane: 'wheel', spin: 'fwd', pos: 'behind' }), false);
  assert.equal(isValidVariant(prop, f, { plane: 'wall', spin: 'cw', pos: 'behind' }), true);
});

test('family attribute space limits values', () => {
  assert.equal(expandFamily(prop, fam('a', { attribute_space: { plane: ['wall'], spin: 'any', pos: ['front'] } })).length, 2);
});

test('templates apply keep, map and any, and drop invalid targets', () => {
  const f = fam('a', { constraints: [{ when: { pos: 'behind' }, require: { plane: 'wall' } }] });
  const seed: Seed = {
    prop,
    media: [],
    families: [f],
    templates: [
      { slug: 'rev', name: 'rev', rules: { spin: { map: { cw: 'ccw', ccw: 'cw', fwd: 'back', back: 'fwd' } } }, description: '', difficulty: 1, technique_tags: [] },
      { slug: 'pivot', name: 'pivot', rules: { plane: { map: { wall: 'wheel', wheel: 'wall' } }, spin: 'any' }, description: '', difficulty: 1, technique_tags: [] },
    ],
  };
  const g = expandSeed(seed);
  assert.equal(g.edgesByTemplate.get('rev')!.length, 6);
  const from = variantId('a', { plane: 'wall', spin: 'cw', pos: 'behind' });
  // behind-the-back wall cannot pivot into wheel, which forbids behind
  assert.equal(g.edgesByTemplate.get('pivot')!.filter((e) => e.from === from).length, 0);
  const front = variantId('a', { plane: 'wall', spin: 'cw', pos: 'front' });
  assert.equal(g.edgesByTemplate.get('pivot')!.filter((e) => e.from === front).length, 2);
});

test('validation catches unknown attributes and values', () => {
  const seed: Seed = {
    prop,
    media: [],
    families: [fam('a', { attribute_space: { plane: ['floor'], colour: 'any' } as any })],
    templates: [{ slug: 't', name: 't', to_family: 'nope', rules: { spin: { set: 'sideways' } }, description: '', difficulty: 1, technique_tags: [] }],
  };
  const problems = validateSeed(seed).join('\n');
  assert.match(problems, /plane has no value floor/);
  assert.match(problems, /unknown attribute colour/);
  assert.match(problems, /unknown family nope/);
  assert.match(problems, /spin has no value sideways/);
});

test('rope dart seed loads and expands', () => {
  const g = expandSeed(loadSeed('seed/rope-dart'));
  assert.equal(g.variants.length, 48);
  assert.ok(g.edges.length > 0);
});
