// Client-side view of the expanded graph: lookups, neighbourhoods and the
// plain-language descriptions the UI shows.

import type { AttrValue, Attrs, Edge, Family, Media, Prop, Template, Variant } from './model/types.ts';

export interface GraphData {
  prop: Prop;
  families: Family[];
  templates: Template[];
  media: Media[];
  variants: Variant[];
  edges: Edge[];
}

export interface Change {
  key: string;
  label: string;
  value: string;
}

export class FlowGraph {
  prop: Prop;
  families: Family[];
  templates: Template[];
  variants: Variant[];
  edges: Edge[];
  media: Media[];
  family = new Map<string, Family>();
  template = new Map<string, Template>();
  templateIndex = new Map<string, number>();
  variant = new Map<string, Variant>();
  bySlug = new Map<string, Variant>();
  byFamily = new Map<string, Variant[]>();
  out = new Map<string, Edge[]>();
  in = new Map<string, Edge[]>();

  constructor(d: GraphData) {
    this.prop = d.prop;
    this.families = d.families;
    this.templates = d.templates;
    this.variants = d.variants;
    this.edges = d.edges;
    this.media = d.media;
    d.families.forEach((f) => this.family.set(f.slug, f));
    d.templates.forEach((t, i) => {
      this.template.set(t.slug, t);
      this.templateIndex.set(t.slug, i);
    });
    for (const v of d.variants) {
      this.variant.set(v.id, v);
      this.bySlug.set(`${v.family}/${v.slug}`, v);
      if (!this.byFamily.has(v.family)) this.byFamily.set(v.family, []);
      this.byFamily.get(v.family)!.push(v);
    }
    for (const e of d.edges) {
      if (!this.out.has(e.from)) this.out.set(e.from, []);
      if (!this.in.has(e.to)) this.in.set(e.to, []);
      this.out.get(e.from)!.push(e);
      this.in.get(e.to)!.push(e);
    }
  }

  /** Attribute definitions a family uses, in vocabulary order. */
  attributesOf(family: string) {
    const f = this.family.get(family)!;
    return this.prop.attributes.filter((a) => a.key in f.attribute_space);
  }

  vocab(key: string, attrs: Attrs): AttrValue[] {
    const a = this.prop.attributes.find((x) => x.key === key);
    if (!a) return [];
    if (a.depends_on) return a.values_by?.[attrs[a.depends_on]] ?? [];
    return a.values ?? [];
  }

  valueLabel(key: string, attrs: Attrs): string {
    return this.vocab(key, attrs).find((v) => v.value === attrs[key])?.label ?? attrs[key];
  }

  /** The variant to show when a family is opened. */
  defaultVariant(family: string): Variant | undefined {
    const list = this.byFamily.get(family) ?? [];
    const want = this.family.get(family)?.default_attrs ?? {};
    let best = list[0];
    let score = -1;
    for (const v of list) {
      const s = Object.entries(want).filter(([k, x]) => v.attrs[k] === x).length;
      if (s > score) { best = v; score = s; }
    }
    return best;
  }

  /** Closest variant in the same family with attrs[key] === value. */
  sibling(v: Variant, key: string, value: string): Variant | undefined {
    let best: Variant | undefined;
    let bestDiff = Infinity;
    for (const c of this.byFamily.get(v.family) ?? []) {
      if (c.attrs[key] !== value) continue;
      let diff = 0;
      for (const k in v.attrs) if (c.attrs[k] !== v.attrs[k]) diff++;
      if (diff < bestDiff) { best = c; bestDiff = diff; }
    }
    return best;
  }

  /** What is different about b compared with a. */
  changes(a: Variant, b: Variant): Change[] {
    const out: Change[] = [];
    if (a.family !== b.family) out.push({ key: 'family', label: 'Move', value: this.family.get(b.family)!.name });
    for (const attr of this.prop.attributes) {
      if (a.attrs[attr.key] === b.attrs[attr.key] || !(attr.key in b.attrs)) continue;
      out.push({ key: attr.key, label: attr.label, value: this.valueLabel(attr.key, b.attrs) });
    }
    return out;
  }

  /** Attribute value labels for a variant, e.g. "Wall plane · Lead spin". */
  summary(v: Variant): string {
    return this.attributesOf(v.family).map((a) => this.valueLabel(a.key, v.attrs)).join(' · ');
  }

  /** Clips for a variant, most specific first. */
  clipsFor(v: Variant): { media: Media; exact: boolean }[] {
    const exact = this.media.filter((m) => m.target === v.id);
    const general = this.media.filter((m) => m.target === v.family);
    const sort = (a: Media, b: Media) => Number(b.is_primary) - Number(a.is_primary);
    return [
      ...exact.sort(sort).map((media) => ({ media, exact: true })),
      ...general.sort(sort).map((media) => ({ media, exact: false })),
    ];
  }

  clipsForTemplate(slug: string): Media[] {
    return this.media.filter((m) => m.target === slug);
  }
}
