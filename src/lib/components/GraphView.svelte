<script lang="ts">
  // The local graph: the current move in the centre, its neighbours in a ring.
  // Every node is a little spring, so travelling between moves, flipping an
  // attribute or changing direction all animate in the same physical way.
  import { onMount, untrack } from 'svelte';
  import type { FlowGraph } from '$lib/graph.ts';
  import type { Edge, Variant } from '$lib/model/types.ts';

  interface Props {
    graph: FlowGraph;
    current: Variant;
    direction: 'out' | 'in';
    selected: string | null;
    /** Moves visited so far, oldest first. */
    visited?: string[];
    onselect: (id: string | null) => void;
    ontravel: (id: string) => void;
  }
  let { graph, current, direction, selected, visited = [], onselect, ontravel }: Props = $props();

  const visitedSet = $derived(new Set(visited));
  /** The move just before this one in the trail. */
  const cameFrom = $derived.by(() => {
    for (let i = visited.length - 1; i >= 0; i--) if (visited[i] !== current.id) return visited[i];
    return null;
  });

  interface GNode {
    id: string;
    role: 'center' | 'ring' | 'leaving';
    x: number; y: number; r: number; o: number;
    vx: number; vy: number; vr: number; vo: number;
    tx: number; ty: number; tr: number; to: number;
    edge?: Edge;
    color: string;
    lines: string[];
    sub: string;
  }

  const CENTER_R = 46;
  const RING_R = 22;

  let width = $state(360);
  const ringRadius = $derived(Math.round(Math.min(Math.max(width / 2 - 62, 100), 170)));
  const height = $derived(Math.round(2 * (ringRadius + 78)));

  let nodes = $state<GNode[]>([]);
  let comet = $state<{ from: string; to: string; t: number } | null>(null);
  let reduced = false;
  let raf = 0;
  let last = 0;
  let shownId = '';
  let shownDir = '';

  function centerLines(v: Variant): string[] {
    const words = graph.family.get(v.family)!.name.split(' ');
    if (words.length === 1) return words;
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  }

  function ringLines(from: Variant, to: Variant): string[] {
    const ch = graph.changes(from, to);
    const fam = ch.find((c) => c.key === 'family');
    // Short labels: drop parentheticals, e.g. "Backward (up spin)" -> "Backward".
    const short = (x: string) => x.replace(/\s*\(.*\)\s*/, '');
    if (fam) return [fam.value, ...ch.filter((c) => c !== fam).map((c) => short(c.value))].slice(0, 2);
    return ch.map((c) => short(c.value)).slice(0, 2);
  }

  /** Target layout for a centre variant. */
  function targets(c: Variant) {
    const edges = (direction === 'out' ? graph.out.get(c.id) : graph.in.get(c.id)) ?? [];
    const seen = new Set<string>();
    const ring = edges
      .map((e) => ({ e, other: direction === 'out' ? e.to : e.from }))
      .filter(({ other }) => (seen.has(other) ? false : (seen.add(other), true)))
      .sort((a, b) => graph.templateIndex.get(a.e.template)! - graph.templateIndex.get(b.e.template)! || a.other.localeCompare(b.other));
    const n = ring.length;
    return ring.map(({ e, other }, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(n, 1);
      const t = graph.templateIndex.get(e.template)!;
      return {
        id: other,
        edge: e,
        x: Math.cos(angle) * ringRadius,
        y: Math.sin(angle) * ringRadius,
        color: `var(--t${(t % 8) + 1})`,
        lines: ringLines(c, graph.variant.get(other)!),
        sub: graph.template.get(e.template)!.name,
      };
    });
  }

  function makeNode(id: string, x: number, y: number, r: number, o: number): GNode {
    return { id, role: 'ring', x, y, r, o, vx: 0, vy: 0, vr: 0, vo: 0, tx: x, ty: y, tr: r, to: o, color: '', lines: [], sub: '' };
  }

  /** Point every node at its new target; create and retire nodes as needed. */
  function layout(snap: boolean) {
    const c = current;
    const old = new Map(nodes.map((n) => [n.id, n]));
    const prevCenter = nodes.find((n) => n.role === 'center');
    const P = old.get(c.id) ?? { x: 0, y: 0 };
    const px = P.x, py = P.y;
    const next: GNode[] = [];

    const centre = old.get(c.id) ?? makeNode(c.id, 0, 0, snap ? CENTER_R : 0, snap ? 1 : 0);
    Object.assign(centre, { role: 'center', tx: 0, ty: 0, tr: CENTER_R, to: 1, edge: undefined, color: 'var(--accent)', lines: centerLines(c), sub: '' });
    next.push(centre);

    for (const t of targets(c)) {
      const n = old.get(t.id) ?? makeNode(t.id, snap ? t.x : px, snap ? t.y : py, snap ? RING_R : 0, snap ? 1 : 0);
      Object.assign(n, { role: 'ring', tx: t.x, ty: t.y, tr: RING_R, to: 1, edge: t.edge, color: t.color, lines: t.lines, sub: t.sub });
      next.push(n);
    }

    if (!snap) {
      const keep = new Set(next.map((n) => n.id));
      for (const n of nodes) {
        if (keep.has(n.id)) continue;
        // Drift away as if the camera moved past them, and fade.
        Object.assign(n, { role: 'leaving', tx: n.x - px * 0.9, ty: n.y - py * 0.9, to: 0, tr: n.r * 0.6 });
        next.push(n);
      }
      if (prevCenter && prevCenter.id !== c.id) comet = { from: prevCenter.id, to: c.id, t: 0 };
    }
    if (snap) for (const n of next) Object.assign(n, { x: n.tx, y: n.ty, r: n.tr, o: n.to, vx: 0, vy: 0, vr: 0, vo: 0 });
    nodes = next;
    kick();
  }

  function step(n: GNode, dt: number) {
    const k = 190, d = 17; // under-damped: a little overshoot
    n.vx += ((n.tx - n.x) * k - n.vx * d) * dt;
    n.vy += ((n.ty - n.y) * k - n.vy * d) * dt;
    n.vr += ((n.tr - n.r) * 260 - n.vr * 19) * dt;
    n.vo += ((n.to - n.o) * 220 - n.vo * 30) * dt;
    n.x += n.vx * dt;
    n.y += n.vy * dt;
    n.r = Math.max(0, n.r + n.vr * dt);
    n.o = Math.min(1, Math.max(0, n.o + n.vo * dt));
  }

  function frame(now: number) {
    const elapsed = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    const sub = 4;
    let moving = false;
    for (const n of nodes) {
      for (let i = 0; i < sub; i++) step(n, elapsed / sub);
      if (Math.abs(n.vx) + Math.abs(n.vy) + Math.abs(n.vr) > 0.5 || Math.abs(n.tx - n.x) + Math.abs(n.ty - n.y) > 0.3 || Math.abs(n.to - n.o) > 0.01) moving = true;
    }
    if (nodes.some((n) => n.role === 'leaving' && n.o < 0.02)) nodes = nodes.filter((n) => !(n.role === 'leaving' && n.o < 0.02));
    if (comet) {
      comet.t += elapsed / 0.5;
      if (comet.t >= 1) comet = null;
      else moving = true;
    }
    if (moving) raf = requestAnimationFrame(frame);
    else raf = 0;
  }

  function kick() {
    if (typeof window === 'undefined') return;
    if (reduced) {
      for (const n of nodes) Object.assign(n, { x: n.tx, y: n.ty, r: n.tr, o: n.to });
      nodes = nodes.filter((n) => n.role !== 'leaving');
      comet = null;
      return;
    }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  // First render (including the prerendered HTML): everything in place.
  untrack(() => {
    layout(true);
    shownId = current.id;
    shownDir = direction;
  });

  $effect(() => {
    const id = current.id, dir = direction;
    void ringRadius;
    untrack(() => {
      const travelled = id !== shownId || dir !== shownDir;
      shownId = id;
      shownDir = dir;
      layout(false);
      if (travelled && !reduced && 'vibrate' in navigator) navigator.vibrate?.(8);
    });
  });

  onMount(() => {
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      // Bloom in from the centre on first load.
      for (const n of nodes) {
        if (n.role === 'ring') Object.assign(n, { x: 0, y: 0, r: 0, o: 0 });
        else Object.assign(n, { r: CENTER_R * 0.6 });
      }
      kick();
    }
    return () => cancelAnimationFrame(raf);
  });

  const centreNode = $derived(nodes.find((n) => n.role === 'center'));

  /** Techniques with several neighbours get one shared label under the group. */
  const shared = $derived.by(() => {
    const by = new Map<string, GNode[]>();
    for (const n of nodes) {
      if (n.role !== 'ring' || !n.edge) continue;
      const k = n.edge.template;
      if (!by.has(k)) by.set(k, []);
      by.get(k)!.push(n);
    }
    return [...by.values()].filter((g) => g.length > 1);
  });
  const sharedIds = $derived(new Set(shared.flat().map((n) => n.id)));
  function groupLabel(g: GNode[]) {
    const x = g.reduce((a, n) => a + n.x, 0) / g.length;
    const above = g[0].ty < -ringRadius * 0.2;
    const lines = Math.max(...g.map((n) => n.lines.length));
    const r = Math.max(...g.map((n) => n.r));
    const y = above
      ? Math.min(...g.map((n) => n.y)) - r - 10 - lines * 14
      : Math.max(...g.map((n) => n.y)) + r + 15 + lines * 14;
    return { x, y, o: Math.min(...g.map((n) => n.o)), text: g[0].sub };
  }

  function trim(a: GNode, b: GNode) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    return { x1: a.x + ux * (a.r + 4), y1: a.y + uy * (a.r + 4), x2: b.x - ux * (b.r + 6), y2: b.y - uy * (b.r + 6) };
  }

  function cometPos(c: { from: string; to: string; t: number }) {
    const a = nodes.find((n) => n.id === c.from);
    const b = nodes.find((n) => n.id === c.to);
    if (!a || !b) return null;
    const e = 1 - Math.pow(1 - c.t, 3);
    return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, o: 1 - c.t };
  }

  function activate(n: GNode) {
    if (n.role === 'center') return onselect(null);
    if (n.role !== 'ring') return;
    if (selected === n.id) ontravel(n.id);
    else {
      onselect(n.id);
      if (!reduced && 'vibrate' in navigator) navigator.vibrate?.(4);
    }
  }
</script>

<div class="graph" bind:clientWidth={width}>
  <svg viewBox="{-width / 2} {-height / 2} {width} {height}" width={width} height={height} role="group" aria-label="Moves connected to {graph.family.get(current.family)?.name}">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 1 L9 5 L0 9 z" fill="context-stroke" />
      </marker>
    </defs>

    <circle class="halo" r={ringRadius} />

    {#if centreNode}
      {#each nodes as n (n.id)}
        {#if n.role !== 'center' && n.r > 0.5}
          {@const l = direction === 'out' ? trim(centreNode, n) : trim(n, centreNode)}
          <line
            {...l}
            class="edge"
            class:sel={selected === n.id}
            style:stroke={selected === n.id ? 'var(--accent)' : n.color}
            opacity={n.o * (selected && selected !== n.id ? 0.35 : 0.9)}
            marker-end="url(#arrow)"
          />
        {/if}
      {/each}
    {/if}

    {#each nodes as n (n.id)}
      <g
        class="node {n.role}"
        class:sel={selected === n.id}
        transform="translate({n.x} {n.y})"
        opacity={n.o * (selected !== null && selected !== n.id && n.role === 'ring' ? 0.45 : 1)}
        role="button"
        tabindex={n.role === 'leaving' ? -1 : 0}
        aria-label={n.role === 'center' ? `Current move: ${graph.variant.get(n.id)?.displayName}` : `${n.sub}: ${n.lines.join(', ')}${cameFrom === n.id ? ' (you came from here)' : visitedSet.has(n.id) ? ' (visited)' : ''}`}
        aria-pressed={n.role === 'ring' ? selected === n.id : undefined}
        onclick={() => activate(n)}
        onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), activate(n))}
      >
        <circle class="hit" r={Math.max(n.r, 30)} />
        {#if selected === n.id}<circle class="pulse" r={n.r + 6} style:stroke={n.color} />{/if}
        {#if n.role === 'ring' && visitedSet.has(n.id)}
          <circle class="visited" class:from={cameFrom === n.id} r={n.r + 5} />
        {/if}
        <circle class="disc" r={n.r} style:fill={n.color} />
        {#if n.role === 'center'}
          {#each n.lines as line, i}
            <text class="clabel" y={(i - (n.lines.length - 1) / 2) * 15 + 5}>{line}</text>
          {/each}
        {:else}
          {@const above = n.ty < -ringRadius * 0.2}
          {@const total = n.lines.length + (sharedIds.has(n.id) ? 0 : 1)}
          {@const y0 = above ? -n.r - 10 - (total - 1) * 14 : n.r + 15}
          <circle class="core" r={n.r * 0.38} />
          {#if cameFrom === n.id}
            <g class="badge" transform="translate(-25 {above ? n.r + 14 : -n.r - 13})">
              <rect x="-6" y="-9" width="62" height="17" rx="8.5" />
              <text x="25" y="3.5">came from</text>
            </g>
          {/if}
          {#each n.lines as line, i}
            <text class="rlabel" y={y0 + i * 14}>{line}</text>
          {/each}
          {#if !sharedIds.has(n.id)}<text class="sublabel" y={y0 + n.lines.length * 14}>{n.sub}</text>{/if}
        {/if}
      </g>
    {/each}

    {#each shared as g (g[0].edge?.template)}
      {@const l = groupLabel(g)}
      <text class="sublabel group" x={l.x} y={l.y} opacity={l.o}>{l.text}</text>
    {/each}

    {#if comet}
      {@const p = cometPos(comet)}
      {#if p}<circle class="comet" cx={p.x} cy={p.y} r="7" opacity={p.o} />{/if}
    {/if}
  </svg>
</div>

<style>
  .graph { width: 100%; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
  svg { display: block; overflow: visible; }
  .halo { fill: none; stroke: var(--border); stroke-dasharray: 2 6; }
  .edge { stroke-width: 2; stroke-dasharray: 6 5; fill: none; transition: stroke-width 0.2s; }
  .edge.sel { stroke-width: 3.5; animation: flow 0.6s linear infinite; }
  @keyframes flow { to { stroke-dashoffset: -22; } }
  .node { cursor: pointer; outline: none; }
  .node.leaving { pointer-events: none; }
  .hit { fill: transparent; }
  .disc { stroke: var(--bg); stroke-width: 3; filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.18)); transition: filter 0.2s; }
  .node.ring:hover .disc, .node.ring:focus-visible .disc { filter: drop-shadow(0 0 10px currentColor) brightness(1.08); }
  .node.ring:focus-visible .disc { stroke: var(--text); }
  .core { fill: var(--bg); opacity: 0.85; pointer-events: none; }
  .node.sel .core { fill: var(--accent-text); opacity: 1; }
  .pulse { fill: none; stroke-width: 2; animation: pulse 1.4s ease-out infinite; transform-box: fill-box; transform-origin: center; }
  @keyframes pulse { from { opacity: 0.9; transform: scale(0.9); } to { opacity: 0; transform: scale(1.5); } }
  text { text-anchor: middle; pointer-events: none; }
  .clabel { fill: var(--accent-text); font-weight: 700; font-size: 13px; }
  .rlabel { fill: var(--text); font-size: 12px; font-weight: 600; }
  .sublabel { fill: var(--muted); font-size: 10.5px; }
  .visited { fill: none; stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 3 3; opacity: 0.6; }
  .visited.from { stroke-dasharray: none; stroke-width: 2; opacity: 0.9; }
  .badge rect { fill: var(--accent); }
  .badge text { fill: var(--accent-text); font-size: 10px; font-weight: 650; }
  .comet { fill: var(--accent); filter: drop-shadow(0 0 8px var(--accent)); }
  @media (prefers-reduced-motion: reduce) {
    .edge.sel, .pulse { animation: none; }
  }
</style>
