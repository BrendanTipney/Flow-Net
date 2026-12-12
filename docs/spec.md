# Flow Map: Project Spec

Working title. A web app that maps the "flow space" of a flow art prop as a navigable graph. Each node is a move. Each edge is a transition from one move to another. People can browse the graph, watch a clip of any move or transition, and follow links to tutorials. The community submits new moves, transitions and tutorials, and moderators review them before they go live.

The first prop is **rope dart**. Poi is the second target, and the model must handle both from day one (see section 3.1).

Decisions marked OPEN are still undecided. Section 11 logs the decisions made so far.

---

## 1. Goals

- Let a spinner stand on any move and see every known way out of it.
- Show a clip (video or image) for each move and, where possible, for each transition.
- Link to tutorials for moves and transitions.
- Grow the content mostly through community submissions, with a review step so the data stays accurate.
- Work well on phones. Many spinners will use it at practice with a phone propped up.
- Look good. The app should be visually appealing, not just functional (see section 1.1).
- Make adding moves easy for people who aren't technical (see section 1.1).

### 1.1 Design principles

**Most users are not technical.** Spinners are not developers, and the attribute model, templates and constraint rules must never leak into the contributor experience. In practice:
- Adding a new move or transition is a guided, step by step flow in plain language ("Which plane is it in?" with pictures or short clips of each option), never a form full of attribute codes or YAML-like fields.
- Users pick from visual choices where possible (thumbnails, icons, example clips) rather than typing values.
- Pasting a video link is enough to attach a clip. The app works out the platform and embed, and lets the user trim the start and end by scrubbing, not by typing seconds.
- Duplicate checks and validation errors are phrased as friendly suggestions ("This looks like the 2-beat weave, is it a version of that?"), not rejections.
- Moderators deal with the technical side (mapping a submission onto families, attributes and templates). A submission can be loosely structured and get tidied up in review.
- Every contributor flow is tested on a phone.

**Visual appeal matters.** The graph and move pages should feel polished and inviting, with a clear visual identity, smooth transitions when moving between nodes, and attractive rendering of the graph. Early phases can be plain, but the structure (component library, theming, design tokens) should be chosen so that a dedicated visual polish pass in a later phase doesn't need a rewrite.

## 2. Non-goals for v1

- Hosting video. Embed from YouTube, Instagram, TikTok, Vimeo instead.
- Launching with more than one prop. v1 ships rope dart only, but the data model is prop-aware and must already fit poi (handedness rules, per-hand attributes) so poi can follow without a schema rewrite.
- Automatically generating transitions from a state model (see section 10). Edges come from templates and hand entry in v1.
- Transitions that pass through intermediate moves. A transition is a single A to B edge with a free-text description.
- Native mobile apps.

---

## 3. Core concepts

**Prop**
The flow tool (rope dart, poi, staff, ...). Each prop has its own attribute vocabulary and its own handedness rule (section 3.1).

**Move family**
A named base pattern, e.g. "3-beat weave", "Butterfly", "arm wrap". A family is not a node by itself. It defines which attributes its variants can take and which combinations are impossible.

Rule for family vs variant: **if changing an attribute gives the move a different common name, it is a different family. If people would say "the same move, but in wheel plane" (or behind the back, or the other direction), it is a variant.** So "4-petal antispin flower" and "4-petal inspin flower" are separate families, while a weave in wall plane and in wheel plane are variants of one family.

**Move variant (node)**
One specific version of a family, defined by a full set of attribute values. The graph is very granular on purpose: plane, timing, spin direction, body position and (where the prop cares) handedness all produce separate nodes.

Variants are **lazy**. The family's attribute space plus its constraint rules define which variants exist. A variant only gets a database row once something attaches to it: a clip, an alias, a description, an `invalid` mark, or a hand-entered transition. The UI can still show and navigate to every valid variant, with or without a row. See section 4.2.

**Transition (edge)**
A directed link from one variant to another. Directed because A to B can be easy while B to A is awkward or different. A pair of variants can have more than one transition (different techniques), so a transition is its own record, not just a pair of IDs.

**Transition template**
A rule-based transition defined at the family level that expands into concrete edges between variants. Templates are the main way edges get into the graph. Expanded edges are also lazy: they are computed from the template and only get a row when someone confirms one, attaches a clip, overrides it, or marks it invalid. See section 4.3.

**Media**
An embedded clip or image attached to a family, variant, template or transition. Multiple per item, one marked primary.

**Tutorial**
A link to an external tutorial attached to a family, variant, template or transition, with title, creator name, platform, and optional difficulty.

**Submission**
A proposed change from a community member: new move, new transition, new media, new tutorial, or an edit to an existing item. Nothing a regular user submits goes live until it's approved.

### 3.1 Handedness and per-hand attributes, per prop

Props differ in how hands matter, so this is set per prop, not globally.

- **Poi: handedness is invariant.** A move and its left/right mirror image are the same node. There is no lead hand attribute for poi. Mirroring is applied automatically when matching transitions.
- **Rope dart: handedness matters.** Which hand drives the rope, which side of the body a wrap happens on, and similar choices produce distinct nodes, because a move on the dominant side and the same move on the other side are learned and practised separately.

Each prop declares:
- `handedness`: `mirror_equivalent` (poi) or `distinct` (rope dart).
- Whether each attribute applies to the whole move or to each hand separately (`scope: move | per_hand`).

For poi in v1 every attribute is `scope: move`, with a `mixed` value where the two hands differ (e.g. one hand wall, one hand wheel). Per-hand scope exists in the model so poi can move to it later without a schema change.

For rope dart, sides are named **lead** (dominant) and **anchor**, following the rope dart community's own convention, not left and right. A left-handed spinner's version of a move is therefore the same node as a right-handed spinner's. Deliberately swapping which hand leads is a separately trained skill, so it is captured by a `lead_hand` attribute (`dominant` / `non_dominant`) and does produce distinct nodes. See `docs/research/rope-dart-vocabulary.md`.

---

## 4. Data model

### 4.1 Attribute vocabulary

The vocabulary is the most important thing to get right up front. It drives variant generation, transition templates, filtering, and a computed state model later. It lives in data (seed YAML, later the `attributes` table), not in code, so it can grow.

**Rope dart (v1, in `seed/rope-dart/prop.yaml`).** Deliberately small; more attributes are added only when a real move needs them.

| Key | Values | Notes |
|---|---|---|
| `plane` | wall, wheel | Horizontal plane to be added when a family needs it. |
| `spin_direction` | wall: `lead`, `anchor`. wheel: `down`, `up` | Rope Dart Academy terms, stored because they don't depend on viewpoint. The UI shows plain labels such as "Forward (down spin)". |
| `lead_hand` | dominant, non_dominant | |
| `grip` | one_handed, two_handed | |
| `body_position` | front, behind_back | |

Each attribute also carries a plain-language `question` and per-value `label` and `help` text, used by the guided submission flow (section 1.1).

Candidates from the research, left out until needed: starting side, rope length, thumb- or pinky-led hand, tethered or not, body turns, body part, wrap count, route, entry direction.

**Beat counting for rope dart is per side.** A single-beat weave is one rotation on each side (the figure 8). A two-beat weave is two rotations on each side. Poi counts across the whole cycle, so the poi names (2-beat, 4-beat) are stored as aliases.

**Poi (reference set for Phase 5):**

- **plane**: wall / wheel / floor / mixed
- **timing**: same time / split time
- **direction**: same direction / opposite direction
- **spin_direction**: the rotation direction of the prop. Its allowed values depend on plane: `cw / ccw` in wall plane, `forward / backward` in wheel plane, `cw / ccw` (seen from above) in floor plane. "Forward weave vs reverse weave" is expressed with this attribute.
- **position**: where on the body the move happens. `front / behind / overhead / under_leg / ...`. Most families allow only `front`. New values get added as needed.
- **spin_type**: inspin / antispin / extension / pendulum / etc. Usually part of the family identity (per the family rule), but kept as an attribute for filtering.
- **beats**: beat count, only for families where it varies.

Not attributes in v1: the direction the pattern travels around the body, and the direction the body faces. Add them only if a real move needs them.

Attribute definitions can declare conditional value sets, so `spin_direction` takes its values from `plane`:

```yaml
- key: spin_direction
  label: Spin direction
  scope: move
  depends_on: plane
  values_by:
    wall: [cw, ccw]
    wheel: [forward, backward]
    floor: [cw, ccw]
```

### 4.2 Families, variants and constraints

A family lists the values it allows for each attribute plus **constraint rules** that rule out combinations, so impossible variants never appear and moderators don't have to mark them one by one. Individual variants can still be marked `invalid` by hand on top of the rules.

```yaml
slug: three-beat-weave
name: 3-beat weave
aliases: [weave]
attribute_space:
  plane: [wall, wheel]
  timing: [split, same]
  direction: [same]
  spin_direction: any        # whatever the plane allows
  position: [front, behind]
constraints:
  - when: { position: behind }
    require: { plane: wall }
  - when: { timing: same }
    forbid: { position: behind }
difficulty: 2
tags: [weave]
```

Constraint forms: `require` (if `when` matches, these values must hold) and `forbid` (if `when` matches, these values are not allowed). This set can grow if needed.

A variant's identity is `(family, attrs_key)`, where `attrs_key` is a canonical string of its attributes, e.g. `plane=wall;position=front;spin_direction=cw;timing=split`. This key is used in URLs too, so every valid variant has a stable address whether or not it has a row.

**Variant statuses**
- *(no row)*: valid by the family rules, nothing attached. Shown as unverified.
- `unverified`: has a row (e.g. an alias or description) but no approved clip.
- `published`: has an approved clip.
- `invalid`: hand-marked impossible or meaningless.
- `archived`.

"Help wanted" lists (variants and edges that still need a clip) are queries over the computed space minus rows that have clips.

### 4.3 Transition templates

Each template applies from a source family (or any family) to a target family (or the same family). For every attribute it says how the target value comes from the source value:

- `keep`: same value as the source.
- `set: X`: always X.
- `map: { a: b, b: a }`: value mapping, e.g. same direction becomes opposite.
- `any`: fan out to every allowed value in the target family.

Plus:
- an optional `when` filter on source attributes, e.g. a stall transition that only works from split time.
- a `mirror` flag that swaps left/right and cw/ccw together. For props with `handedness: mirror_equivalent` (poi) mirroring is implicit and the flag is unnecessary.

Expansion details (as implemented in `src/model/expand.ts`):
- Attributes not mentioned default to `keep`, or to `any` if the source family doesn't have that attribute.
- A `map` leaves values it doesn't list unchanged.
- Targets that the target family doesn't allow, or that break its constraints, are dropped.
- Edges from a variant to itself are dropped.
- The `mirror` flag is not implemented yet; rope dart doesn't need it.

```yaml
name: Weave to butterfly via stall
from_family: three-beat-weave
to_family: butterfly
when: { timing: split }
rules:
  plane: keep
  position: keep
  timing: { set: same }
  direction: { map: { same: opposite } }
  spin_direction: keep
difficulty: 3
technique_tags: [stall]
```

**Edge confidence and status**
- Template `pending`: its edges don't show.
- Template `approved`: all its expanded edges show as **inferred** ("probably works"), drawn dashed in the UI. No row needed.
- An edge becomes **confirmed** (solid) when a user confirms it is doable and that is approved, or when an approved clip is attached. That creates a row.
- An edge can be marked `invalid`, which also creates a row and hides it.
- Hand-entered one-off edges have `template_id = null` and go through normal submission review.

### 4.4 Tables (Postgres, Phase 2 onward)

```
props
  id, slug ("rope-dart"), name
  handedness       -- mirror_equivalent | distinct

attributes
  id, prop_id, key, label
  scope            -- move | per_hand
  allowed_values[]
  depends_on (nullable attribute key), values_by (jsonb, nullable)
  sort_order

move_families
  id, prop_id, slug, name, aliases[]
  description (markdown)
  attribute_space (jsonb)
  constraints (jsonb)
  difficulty (1 to 5), tags[]
  status, created_by, created_at, updated_at

move_variants          -- only materialized variants, see 4.2
  id, family_id
  attrs (jsonb), attrs_key   -- unique per family
  aliases[]
  description_override, difficulty_override
  status           -- unverified | published | invalid | archived
  created_at, updated_at

transition_templates
  id, prop_id, name
  from_family_id (nullable = any), to_family_id (nullable = same as from)
  when (jsonb), rules (jsonb), mirror (bool)
  description, difficulty, technique_tags[]
  status           -- pending | approved | archived
  created_by, created_at, updated_at

transitions            -- only materialized edges, see 4.3
  id, prop_id
  from_family_id, from_attrs_key
  to_family_id, to_attrs_key
  template_id (nullable; null = hand-entered one-off)
  name, description_override, difficulty_override
  technique_tags[]
  status           -- confirmed | invalid | archived  (plus pending for one-offs)
  created_by, created_at, updated_at

media
  id, target_type (family | variant | template | transition), target_id
  kind (video_embed | image), url
  start_seconds, end_seconds
  credit, is_primary
  status, created_by, created_at

tutorials
  id, target_type, target_id
  title, url, platform, creator_name, difficulty
  status, created_by, created_at

users
  id, display_name, email, role (user | trusted | moderator | admin)
  reputation, created_at

submissions
  id, submitter_id
  kind (create | edit | delete | confirm)
  target_type (family | variant | template | transition | media | tutorial)
  target_ref (jsonb; an id, or family + attrs_key for unmaterialized items)
  payload (jsonb), note
  status (pending | approved | rejected | needs_changes | withdrawn)
  reviewer_id, review_note, reviewed_at, created_at

flags
  id, reporter_id, target_type, target_ref
  reason (broken_link | wrong_info | duplicate | inappropriate | other)
  note, status (open | resolved), resolved_by, created_at

audit_log
  id, actor_id, action, target_type, target_ref, before, after, created_at
```

Transitions and flags reference variants by `(family, attrs_key)` rather than by variant id, because the variant may not have a row.

Media and tutorials fall back from specific to general: if a variant has no clip, show the family's primary clip with a note saying which variant it shows. Same for transitions falling back to their template.

### 4.5 Seed data format (Phase 0 and 1)

Until Phase 2 the source of truth is human-editable YAML in the repo:

```
seed/
  rope-dart/
    prop.yaml          -- handedness, attribute vocabulary
    families/*.yaml    -- one file per family
    templates/*.yaml   -- one file per transition template
```

A script validates the files and expands them, printing the number of valid variants per family, the number of inferred edges per template, and totals, so the size of the real graph is visible early. In Phase 2 the same files are imported into Postgres.

---

## 5. Community submission and moderation flow

### Roles
- **Visitor**: browse, no account needed.
- **User**: signed in. Can submit anything, confirm inferred edges, flag content, see their own submission history.
- **Trusted**: users with a track record. Their submissions of certain kinds (e.g. new tutorials, new media on existing items) can publish immediately but still show up in a "recently auto-approved" queue moderators can skim.
- **Moderator**: review queue, approve/reject/request changes, edit published content directly, resolve flags.
- **Admin**: manage roles, props and attribute vocabulary.

### Submitting
1. User clicks "Suggest a move", "Suggest a transition from here", "This transition works", "Add a tutorial" or "Suggest an edit" from the relevant page.
2. Form validates the basics: required fields, URL is from an allowed embed platform, the clip actually loads.
3. Before saving a new move, show possible duplicates by fuzzy matching name and aliases.
4. Before saving a new transition, warn if a transition between those two moves already exists (including inferred ones) and show it.
5. Submission is stored with status `pending`. User sees it in "My submissions".

### Reviewing
1. Moderators get a queue sorted by age, filterable by kind and prop.
2. Each item shows the proposal, the embedded clip, and for edits a field by field diff against the current version. Template submissions show how many edges they would infer.
3. Actions: Approve, Reject (with reason), Request changes.
4. Approving applies the payload to the live tables in one transaction and writes to the audit log.
5. Submitter gets notified of the outcome (in-app first, email later).

### Trust and reputation
- Approved submission: +reputation. Rejected: small penalty or none.
- Admins promote users to trusted manually at first.
- OPEN: should multiple trusted users be able to "vouch" for a submission so it publishes without a moderator?

### Keeping data healthy
- Flags on every move, transition, media item and tutorial.
- Periodic job to check embed URLs and flag dead links automatically.
- Full audit log so any bad change can be reverted.

---

## 6. Main screens

1. **Graph view (main screen).** The heart of the app. See 6.1.
2. **List view (secondary).** The same local neighbourhood as a list of cards grouped by transition technique, one tap away from the graph view. Better for reading descriptions and for accessibility. This is what the current prototype shows.
3. **Full map.** Zoomed out view with a "collapse" control (family level, or collapse selected attributes). Filters for difficulty, spin type, plane, timing, direction, position. Option to hide inferred edges and unverified nodes.
4. **Search.** By name and aliases.
5. **Submit forms.** Move, transition, confirm transition, tutorial, media, edit.
6. **My submissions.**
7. **Moderation queue and flag queue.**
8. **Help wanted.** Variants and edges that still need a clip.

Nice later: path finder, saved sequences/combos, random walk practice mode, voice commands.

### 6.1 Graph view

**The graph is the main point of the app, not a decoration.** The local graph is the primary way to explore; the list is the fallback.

- The current variant sits in the centre, with its clip. Its neighbours sit around it, grouped by target family or technique so that even a busy node stays readable on a phone. Groups expand on tap.
- Inferred edges are dashed, confirmed edges solid. A toggle shows incoming edges as well as outgoing.
- A short summary line under the move ("Wall plane · Lead spin · Dominant hand · One-handed · In front") expands into the attribute switches. Flipping an attribute is itself a move through the graph, and animates like one.
- **Look before you jump:** tapping a neighbour highlights the edge and opens a panel with the transition's clip, description and a "Go to this move" button. Tapping the neighbour again, or the button, travels.
- **Navigation must feel juicy.** Moving between nodes is the core interaction and gets real animation work, not a page swap:
  - the camera glides to the new node, which grows into the centre while the old one shrinks back into the ring;
  - neighbours that stay neighbours slide to their new positions, new ones spring in, old ones fade out;
  - the travelled edge draws or pulses along its path;
  - easing uses springs with a little overshoot; light haptic feedback on phones that support it;
  - everything respects `prefers-reduced-motion`.
- The trail of visited nodes stays visible as a faint path, so a sequence builds up on screen.
- Defaults: opening a family shows its `default_attrs` variant (e.g. wall plane, dominant hand, one-handed, in front). Users can set preferences that change these defaults (e.g. "I mostly spin two-handed").

### 6.2 Clips and practice mode

**Platforms**
- **YouTube is first-class**, including YouTube Shorts (many flow artists cross-post Reels as Shorts). Its player API supports start and end times, looping and playback speed.
- **Vimeo** second: start time, looping and speed.
- **Instagram and TikTok** appear as a tidy card with thumbnail, credit and an "Open in Instagram/TikTok" link. Their embeds can't be controlled from outside: no seeking, no looping, no speed control, and the embedded player is a cross-origin frame the page cannot script. Downloading or re-hosting the video to get around this breaks the platforms' terms and the creators' rights, so the app won't do it. Instead, the submission flow nudges contributors: "Is this clip also on YouTube? Paste that link to get looping and slow motion."

**Clip trimming**
- Every clip can be cropped to the part that matters. When submitting, the user scrubs a timeline and drags start and end handles; the app stores `start_seconds` and `end_seconds` (already in the media table).
- One long tutorial video can therefore serve many moves and transitions, each pointing at its own segment.
- Trimming is supported on YouTube and Vimeo (Vimeo end times enforced by the app's player wrapper).

**Practice mode** (phone propped up at practice)
- The trimmed clip loops.
- Slow motion (0.25x, 0.5x, 0.75x).
- **Mirror** switch that flips the video horizontally, so a clip filmed by a spinner with the other lead hand matches yours.
- Screen stays awake (Wake Lock API).
- Large controls, usable from a distance.

**Clips on transitions are optional.** A transition with an approved clip shows as confirmed.

**Offline:** the graph data (moves, transitions, text) is cached so the app works with poor signal. Clips still need a connection.

---

## 7. Stack

- **Frontend:** SvelteKit, TypeScript, built as a static site (`adapter-static`).
- **Graph view:** custom SVG rendering with Svelte springs and transitions for the local graph, since the navigation animation is the core experience and needs full control. A layout library (e.g. d3-force for positions) can help, but rendering and animation stay ours. A WebGL library (Sigma.js or Cytoscape.js) may be used for the full map later, where node counts are large.
- **Backend / DB / auth:** Supabase (Postgres, auth, row level security), called directly from the static site.
- **Embeds:** YouTube IFrame Player API and Vimeo Player SDK, wrapped in one clip component that handles trimming, looping, speed and mirroring. Instagram and TikTok as link cards.
- **Hosting:** GitHub Pages, published from `main` by GitHub Actions. Free, and already live.
- **Offline:** service worker caching the app and the graph data.
- **Maintenance:** mostly built by Claude with the project owner reviewing, so the stack favours mainstream, well documented tools.

**Data ownership.** From Phase 2 the database is the source of truth for everything, including families and templates, so moderators can add moves through the app without touching git. The YAML seed is imported once. A scheduled export writes the content back to the repo for history and backup.

---

## 8. Build phases

**Phase 0: data model sandbox**
- Finalise the rope dart attribute vocabulary and handedness model.
- Seed YAML with about 8 to 10 rope dart families, their attribute spaces and constraints, and a handful of transition templates.
- Expansion and validation script that reports graph size.

**Phase 1: read-only prototype**
- SvelteKit app on GitHub Pages replacing the current explorer.
- Animated local graph view (6.1) as the main screen, list view as secondary, search.
- Clip component with YouTube and Vimeo, trimming, looping, slow motion, mirroring.
- A few real clips in the seed to prove the clip experience.
- Data loaded from the seed YAML. No accounts. Offline caching.

Status: built. The site has the animated graph view (main) and list view, attribute switches, a visited trail, offline caching, and a YouTube clip player with looping, slow motion, mirroring, practice mode and a clip editor for trimming. Clip trims are saved per browser until Phase 2; the editor shows the lines to paste into `seed/rope-dart/media.yaml`. Vimeo clips use the same player (speed control on Vimeo only works when the video's owner has a paid Vimeo plan). Visited moves are circled on the graph and the move you came from is tagged.

**Phase 2: accounts and submissions**
- Postgres import of the seed, auth, submission forms, duplicate checks, "My submissions".

**Phase 3: moderation**
- Review queue with diffs, approve/reject/request changes, audit log, flags, roles.

**Phase 4: polish and growth**
- Full map with filters, help wanted list, trusted-user auto-approve, dead link checker, notifications, path finder.
- Visual design pass: visual identity, graph styling, refined animations, polished move pages (section 1.1).
- Usability testing of the submission flow with non-technical spinners.

**Phase 5: more props**
- Poi first (vocabulary in section 4.1 is the starting point), then staff, hoop, etc.

---

## 9. Seed content

Start small: the first seed is the rope dart **single-beat weave** and **two-beat weave** families with all their variants, plus the transitions between them. More families get added once the vocabulary holds up against these two. The research report lists 23 foundational families as candidates.

Current seed (`npm run expand`):
- 2 families, 24 variants each (48 total). Behind-the-back is wall plane only.
- 7 templates: add a beat, drop a beat, reverse via stall, pass the lead, plane change via pivot, take it behind the back, change grip.
- 288 inferred edges, 5 to 7 exits per variant.

---

## 10. Later idea: computed transitions

Instead of entering every edge by hand or by template, describe each move by its underlying state (timing, direction, plane, hand positions, prop positions) and compute which transitions are geometrically possible. Community review then confirms which ones are actually doable and adds clips. Existing work to look at:

- A paper reviewing the state approach to toss juggling and introducing a poi state graph: https://arxiv.org/abs/1405.2628
- The Kinetic Alphabet, a flow arts notation system: https://tka-landing.pages.dev/about
- Body Tracing Framework (vocabulary for poi movement): https://antispinner.gitbook.io/btf

---

## 11. Decisions and open questions

### Decided
- The graph is very granular. Plane, timing, direction, spin direction, body position, and (for props where it matters) handedness all produce separate nodes.
- **First prop is rope dart.** Poi follows.
- **Family vs variant:** a change that gives the move a different common name makes a new family; otherwise it's a variant.
- **Handedness is per prop.** Poi: mirror images are the same node, no lead hand attribute. Rope dart: handedness is distinct.
- **Per-hand attributes** are supported by the model (`scope: per_hand`). Poi uses whole-move attributes with a `mixed` value in v1.
- **Spin direction** is one attribute whose values depend on plane. Travel direction and body facing are not attributes in v1.
- **Body position** (behind the back, overhead, ...) is a variant attribute, refined as real moves need it.
- **Variants and template edges are lazy:** computed from rules, materialized only when something attaches.
- **Impossible combinations** are ruled out by per-family constraint rules, with individual `invalid` overrides.
- **Template rule language:** per attribute `keep` / `set` / `map` / `any`, an optional `when` filter, and a `mirror` flag.
- **Edge confidence:** approved template edges show as inferred (dashed); confirmed or clipped edges show solid.
- **Transitions are single A to B edges** in v1, no intermediate moves.
- **Seed data is YAML in the repo** for Phase 0 and 1, imported to Postgres in Phase 2.
- **First seed:** rope dart single-beat and two-beat weaves with all variants.
- **Rope dart sides** are lead/anchor, with a `lead_hand` attribute (dominant / non-dominant) for swapped-lead play.
- **Rope dart spin direction** is stored in Rope Dart Academy terms (wall: lead/anchor, wheel: down/up), shown with plain labels.
- **Beats are counted per side** for rope dart. Poi-style names are aliases.
- **Rope dart weave attributes** for v1: plane, spin direction, lead hand, grip, body position.
- **Non-technical contributors:** submission flows are guided, visual and in plain language. The data model stays behind the scenes, and moderators handle the mapping.
- **Visual appeal** is a goal. A dedicated design pass comes in Phase 4, but the frontend structure must allow it.
- **The graph view is the main screen**, with animated, juicy navigation between nodes. The list view is secondary.
- **Look before you jump:** tapping a neighbour shows the transition first; a second tap travels.
- **Families have a default variant**, and users can set preferences that change the defaults.
- **Attribute switches** collapse into a one-line summary that expands on tap.
- **Clips:** YouTube (including Shorts) first-class, Vimeo second, Instagram and TikTok as link cards. No downloading or re-hosting.
- **Clip trimming** to a start and end time, set by dragging handles on a timeline.
- **Practice mode:** looping, slow motion, mirror switch, screen kept awake, large controls.
- **Transition clips are optional.**
- **Stack:** SvelteKit static site on GitHub Pages, custom animated SVG graph, Supabase from Phase 2.
- **Database is the source of truth from Phase 2**, with a scheduled export to git.
- **Offline caching** of the graph data.
- **Full map** stays in Phase 4.

### Open
- Whether the seed transitions (especially "pass the lead" mid-weave and "change grip") match how people really move between weaves. The research could only read search snippets, not full pages.
- Next rope dart families to add.
- Trusted-user vouching.
- Licensing for submitted text (e.g. CC BY-SA) and a clear policy that clips are embeds credited to their creators.
- Should tutorial creators be able to claim and manage their own entries?
- Name and domain.
