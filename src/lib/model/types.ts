// Core types for the move graph. These mirror the seed YAML format
// described in docs/spec.md section 4.

export interface AttrValue {
  value: string;
  label: string;
  help?: string;
}

export interface AttributeDef {
  key: string;
  label: string;
  /** Plain-language question shown to contributors. */
  question?: string;
  scope: 'move' | 'per_hand';
  /** Fixed list of values. Mutually exclusive with depends_on/values_by. */
  values?: AttrValue[];
  /** Key of an earlier attribute whose value decides which values apply. */
  depends_on?: string;
  values_by?: Record<string, AttrValue[]>;
}

export interface Prop {
  slug: string;
  name: string;
  handedness: 'mirror_equivalent' | 'distinct';
  attributes: AttributeDef[];
}

/** attribute key -> one value or a list of acceptable values */
export type Match = Record<string, string | string[]>;

export interface Constraint {
  when?: Match;
  require?: Match;
  forbid?: Match;
}

export interface Family {
  slug: string;
  name: string;
  aliases: string[];
  description: string;
  difficulty: number;
  tags: string[];
  /** Which values of each attribute the family allows. 'any' = all values. */
  attribute_space: Record<string, string[] | 'any'>;
  constraints: Constraint[];
  /** The variant shown when someone opens the family. Partial is fine. */
  default_attrs?: Attrs;
}

export type Rule =
  | 'keep'
  | 'any'
  | { set: string }
  | { map: Record<string, string> };

export interface Template {
  slug: string;
  name: string;
  /** Omitted = applies from any family. */
  from_family?: string;
  /** Omitted = same family as the source. */
  to_family?: string;
  when?: Match;
  rules: Record<string, Rule>;
  description: string;
  difficulty: number;
  technique_tags: string[];
}

export interface Media {
  /** Stable id, derived from the url and target if not given. */
  id: string;
  /** A family slug, a variant id (family/attrsKey), or a template slug. */
  target: string;
  kind: 'video_embed' | 'image';
  url: string;
  title?: string;
  credit?: string;
  /** Loop start and end in seconds. null = whole video. */
  start: number | null;
  end: number | null;
  is_primary: boolean;
  verified: boolean;
  note?: string;
}

export interface Seed {
  prop: Prop;
  families: Family[];
  templates: Template[];
  media: Media[];
}

export type Attrs = Record<string, string>;

export interface Variant {
  /** `${family}/${attrsKey}` */
  id: string;
  family: string;
  attrs: Attrs;
  attrsKey: string;
  /** URL-friendly key: the attribute values in vocabulary order. */
  slug: string;
  displayName: string;
}

export interface Edge {
  from: string;
  to: string;
  template: string;
}
