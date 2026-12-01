// Loads and validates a prop's seed YAML (seed/<prop>/...).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { Constraint, Family, Match, Media, Prop, Rule, Seed, Template } from './types.ts';

export class SeedError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`Seed has ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`);
    this.problems = problems;
  }
}

function readYaml(path: string): any {
  return parse(readFileSync(path, 'utf8'));
}

function readDir(dir: string): { file: string; data: any }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .sort()
    .map((f) => ({ file: join(dir, f), data: readYaml(join(dir, f)) }));
}

export function loadSeed(dir: string): Seed {
  const prop = readYaml(join(dir, 'prop.yaml')) as Prop;
  const families: Family[] = readDir(join(dir, 'families')).map(({ data }) => ({
    aliases: [],
    description: '',
    difficulty: 1,
    tags: [],
    constraints: [],
    ...data,
  }));
  const templates: Template[] = readDir(join(dir, 'templates')).map(({ data }) => ({
    description: '',
    difficulty: 1,
    technique_tags: [],
    ...data,
    rules: data.rules ?? {},
  }));
  const mediaPath = join(dir, 'media.yaml');
  const media: Media[] = existsSync(mediaPath)
    ? ((readYaml(mediaPath) ?? []) as any[]).map((m) => ({
        kind: 'video_embed',
        start: null,
        end: null,
        is_primary: false,
        verified: false,
        ...m,
        id: m.id ?? mediaId(m.target, m.url),
      }))
    : [];
  const seed = { prop, families, templates, media };
  const problems = validateSeed(seed);
  if (problems.length) throw new SeedError(problems);
  return seed;
}

export function mediaId(target: string, url: string): string {
  let h = 0;
  for (const c of `${target}|${url}`) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return 'm' + (h >>> 0).toString(36);
}

/** Every value the vocabulary knows for an attribute, across all branches. */
function allValues(prop: Prop, key: string): Set<string> {
  const def = prop.attributes.find((a) => a.key === key);
  if (!def) return new Set();
  const lists = def.values_by ? Object.values(def.values_by) : [def.values ?? []];
  return new Set(lists.flat().map((v) => v.value));
}

export function validateSeed({ prop, families, templates, media = [] }: Seed): string[] {
  const problems: string[] = [];
  const keys = new Set<string>();

  if (!['mirror_equivalent', 'distinct'].includes(prop.handedness)) {
    problems.push(`prop: handedness must be mirror_equivalent or distinct`);
  }
  for (const a of prop.attributes) {
    const where = `attribute ${a.key}`;
    if (keys.has(a.key)) problems.push(`${where}: duplicate key`);
    if (a.depends_on) {
      if (!keys.has(a.depends_on)) {
        problems.push(`${where}: depends_on ${a.depends_on} must be declared earlier`);
      } else {
        for (const pv of allValues(prop, a.depends_on)) {
          if (!a.values_by?.[pv]) problems.push(`${where}: values_by has no entry for ${a.depends_on}=${pv}`);
        }
      }
      if (a.values) problems.push(`${where}: use values_by, not values, with depends_on`);
    } else if (!a.values?.length) {
      problems.push(`${where}: needs values`);
    }
    const valueLists = a.values_by ? Object.values(a.values_by) : [a.values ?? []];
    for (const v of valueLists.flat()) {
      const extra = Object.keys(v).filter((k) => !['value', 'label', 'help'].includes(k));
      if (typeof v.value !== 'string' || typeof v.label !== 'string') {
        problems.push(`${where}: every value needs a value and a label`);
      }
      if (extra.length) {
        problems.push(`${where}: value ${v.value} has unexpected fields (${extra.join(', ')}); quote text that contains commas`);
      }
    }
    keys.add(a.key);
  }

  const checkMatch = (where: string, m: Match | undefined) => {
    for (const [k, v] of Object.entries(m ?? {})) {
      if (!keys.has(k)) problems.push(`${where}: unknown attribute ${k}`);
      for (const x of Array.isArray(v) ? v : [v]) {
        if (!allValues(prop, k).has(x)) problems.push(`${where}: ${k} has no value ${x}`);
      }
    }
  };

  const slugs = new Set<string>();
  for (const f of families) {
    const where = `family ${f.slug}`;
    if (!f.slug || !f.name) problems.push(`${where}: needs slug and name`);
    if (slugs.has(f.slug)) problems.push(`${where}: duplicate slug`);
    slugs.add(f.slug);
    for (const [k, v] of Object.entries(f.attribute_space ?? {})) {
      if (!keys.has(k)) problems.push(`${where}: unknown attribute ${k}`);
      else if (v !== 'any') {
        for (const x of v) if (!allValues(prop, k).has(x)) problems.push(`${where}: ${k} has no value ${x}`);
      }
    }
    const dep = prop.attributes.filter((a) => a.depends_on && a.key in (f.attribute_space ?? {}));
    for (const a of dep) {
      if (!(a.depends_on! in f.attribute_space)) {
        problems.push(`${where}: uses ${a.key} but not ${a.depends_on}, which it depends on`);
      }
    }
    f.constraints.forEach((c: Constraint, i) => {
      if (!c.require && !c.forbid) problems.push(`${where}: constraint ${i + 1} needs require or forbid`);
      checkMatch(`${where} constraint ${i + 1}`, c.when);
      checkMatch(`${where} constraint ${i + 1}`, c.require);
      checkMatch(`${where} constraint ${i + 1}`, c.forbid);
    });
  }

  for (const f of families) {
    for (const [k, v] of Object.entries(f.default_attrs ?? {})) {
      const space = f.attribute_space?.[k];
      if (space === undefined) problems.push(`family ${f.slug}: default_attrs uses ${k}, which the family doesn't have`);
      else if (!allValues(prop, k).has(v) || (space !== 'any' && !space.includes(v))) {
        problems.push(`family ${f.slug}: default_attrs ${k}=${v} isn't allowed`);
      }
    }
  }

  const templateSlugs = new Set(templates.map((t) => t.slug));
  for (const m of media) {
    const where = `media ${m.url}`;
    const fam = m.target?.split('/')[0];
    if (!m.target || !(slugs.has(fam) || templateSlugs.has(m.target))) problems.push(`${where}: unknown target ${m.target}`);
    if (!/^https:\/\//.test(m.url ?? '')) problems.push(`${where}: url must start with https://`);
    if (m.start != null && m.end != null && m.end <= m.start) problems.push(`${where}: end must be after start`);
  }

  for (const t of templates) {
    const where = `template ${t.slug}`;
    if (!t.slug || !t.name) problems.push(`${where}: needs slug and name`);
    for (const fam of [t.from_family, t.to_family]) {
      if (fam && !slugs.has(fam)) problems.push(`${where}: unknown family ${fam}`);
    }
    checkMatch(`${where} when`, t.when);
    for (const [k, rule] of Object.entries(t.rules) as [string, Rule][]) {
      if (!keys.has(k)) problems.push(`${where}: rule for unknown attribute ${k}`);
      if (rule === 'keep' || rule === 'any') continue;
      if (typeof rule !== 'object' || rule === null) {
        problems.push(`${where}: rule for ${k} must be keep, any, {set} or {map}`);
      } else if ('set' in rule) {
        if (!allValues(prop, k).has(rule.set)) problems.push(`${where}: ${k} has no value ${rule.set}`);
      } else if ('map' in rule) {
        for (const [a, b] of Object.entries(rule.map)) {
          for (const x of [a, b]) if (!allValues(prop, k).has(x)) problems.push(`${where}: ${k} has no value ${x}`);
        }
      } else {
        problems.push(`${where}: rule for ${k} must be keep, any, {set} or {map}`);
      }
    }
  }
  return problems;
}
