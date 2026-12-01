// Expands families into variants and templates into edges.
// Variants and template edges are lazy in the real app (spec section 4.2,
// 4.3); this module is the rule engine that defines what exists.

import type {
  AttrValue,
  Attrs,
  Constraint,
  Edge,
  Family,
  Match,
  Prop,
  Seed,
  Template,
  Variant,
} from './types.ts';

export function attrsKey(attrs: Attrs): string {
  return Object.keys(attrs)
    .sort()
    .map((k) => `${k}=${attrs[k]}`)
    .join(';');
}

export function variantId(family: string, attrs: Attrs): string {
  return `${family}/${attrsKey(attrs)}`;
}

function asList(v: string | string[]): string[] {
  return Array.isArray(v) ? v : [v];
}

export function matches(attrs: Attrs, match: Match | undefined): boolean {
  if (!match) return true;
  return Object.entries(match).every(([k, v]) => k in attrs && asList(v).includes(attrs[k]));
}

export function violates(attrs: Attrs, c: Constraint): boolean {
  if (!matches(attrs, c.when)) return false;
  if (c.require && !matches(attrs, c.require)) return true;
  if (c.forbid && matches(attrs, c.forbid)) return true;
  return false;
}

/** The attributes a family uses, in the prop's declared order. */
export function familyAttributes(prop: Prop, family: Family) {
  return prop.attributes.filter((a) => a.key in family.attribute_space);
}

/** Values the prop vocabulary offers for an attribute, given earlier choices. */
export function vocabValues(prop: Prop, key: string, partial: Attrs): AttrValue[] {
  const def = prop.attributes.find((a) => a.key === key);
  if (!def) return [];
  if (def.depends_on) {
    const parent = partial[def.depends_on];
    return parent === undefined ? [] : (def.values_by?.[parent] ?? []);
  }
  return def.values ?? [];
}

/** Values a family allows for an attribute, given earlier choices. */
export function allowedValues(prop: Prop, family: Family, key: string, partial: Attrs): string[] {
  const vocab = vocabValues(prop, key, partial).map((v) => v.value);
  const space = family.attribute_space[key];
  if (space === undefined) return [];
  if (space === 'any') return vocab;
  return vocab.filter((v) => space.includes(v));
}

export function isValidVariant(prop: Prop, family: Family, attrs: Attrs): boolean {
  const keys = familyAttributes(prop, family).map((a) => a.key);
  if (Object.keys(attrs).length !== keys.length) return false;
  const partial: Attrs = {};
  for (const key of keys) {
    const value = attrs[key];
    if (value === undefined || !allowedValues(prop, family, key, partial).includes(value)) return false;
    partial[key] = value;
  }
  return !family.constraints.some((c) => violates(attrs, c));
}

export function displayName(prop: Prop, family: Family, attrs: Attrs): string {
  const parts = familyAttributes(prop, family).map((a) => {
    const v = vocabValues(prop, a.key, attrs).find((x) => x.value === attrs[a.key]);
    return v?.label ?? attrs[a.key];
  });
  return [family.name, ...parts].join(', ');
}

function makeVariant(prop: Prop, family: Family, attrs: Attrs): Variant {
  return {
    id: variantId(family.slug, attrs),
    family: family.slug,
    attrs,
    attrsKey: attrsKey(attrs),
    slug: familyAttributes(prop, family).map((a) => attrs[a.key]).join('-'),
    displayName: displayName(prop, family, attrs),
  };
}

/**
 * Cartesian product over the family's attributes in prop order, where each
 * attribute's candidate values may depend on earlier choices.
 */
function product(
  prop: Prop,
  family: Family,
  candidates: (key: string, partial: Attrs) => string[],
): Attrs[] {
  const keys = familyAttributes(prop, family).map((a) => a.key);
  let partials: Attrs[] = [{}];
  for (const key of keys) {
    const next: Attrs[] = [];
    for (const p of partials) {
      const allowed = allowedValues(prop, family, key, p);
      for (const v of candidates(key, p)) {
        if (allowed.includes(v)) next.push({ ...p, [key]: v });
      }
    }
    partials = next;
  }
  return partials.filter((a) => !family.constraints.some((c) => violates(a, c)));
}

export function expandFamily(prop: Prop, family: Family): Variant[] {
  return product(prop, family, (key, p) => allowedValues(prop, family, key, p)).map((a) =>
    makeVariant(prop, family, a),
  );
}

/** Target variants a template produces from one source variant. */
export function applyTemplate(
  prop: Prop,
  template: Template,
  source: Variant,
  target: Family,
): Attrs[] {
  if (!matches(source.attrs, template.when)) return [];
  return product(prop, target, (key, partial) => {
    const rule = template.rules[key] ?? (key in source.attrs ? 'keep' : 'any');
    const from = source.attrs[key];
    if (rule === 'any') return allowedValues(prop, target, key, partial);
    if (rule === 'keep') return from === undefined ? [] : [from];
    if ('set' in rule) return [rule.set];
    if (from === undefined) return [];
    return [rule.map[from] ?? from];
  });
}

export function expandTemplate(
  prop: Prop,
  template: Template,
  families: Family[],
  variantsByFamily: Map<string, Variant[]>,
): Edge[] {
  const bySlug = new Map(families.map((f) => [f.slug, f]));
  const sources = template.from_family ? [bySlug.get(template.from_family)!] : families;
  const edges: Edge[] = [];
  const seen = new Set<string>();
  for (const sourceFamily of sources) {
    const target = bySlug.get(template.to_family ?? sourceFamily.slug)!;
    for (const v of variantsByFamily.get(sourceFamily.slug) ?? []) {
      for (const attrs of applyTemplate(prop, template, v, target)) {
        const to = variantId(target.slug, attrs);
        if (to === v.id) continue;
        const k = `${v.id}->${to}`;
        if (seen.has(k)) continue;
        seen.add(k);
        edges.push({ from: v.id, to, template: template.slug });
      }
    }
  }
  return edges;
}

export interface Graph {
  variants: Variant[];
  edges: Edge[];
  variantsByFamily: Map<string, Variant[]>;
  edgesByTemplate: Map<string, Edge[]>;
}

export function expandSeed(seed: Seed): Graph {
  const variantsByFamily = new Map<string, Variant[]>();
  for (const f of seed.families) variantsByFamily.set(f.slug, expandFamily(seed.prop, f));
  const edgesByTemplate = new Map<string, Edge[]>();
  for (const t of seed.templates) {
    edgesByTemplate.set(t.slug, expandTemplate(seed.prop, t, seed.families, variantsByFamily));
  }
  return {
    variants: [...variantsByFamily.values()].flat(),
    edges: [...edgesByTemplate.values()].flat(),
    variantsByFamily,
    edgesByTemplate,
  };
}
