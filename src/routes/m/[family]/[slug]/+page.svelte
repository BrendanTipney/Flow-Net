<script lang="ts">
  import { base } from '$app/paths';
  import { goto } from '$app/navigation';
  import { getContext } from 'svelte';
  import type { FlowGraph } from '$lib/graph.ts';
  import GraphView from '$lib/components/GraphView.svelte';
  import ClipPanel from '$lib/components/ClipPanel.svelte';
  import { prefs, trail } from '$lib/stores.svelte.ts';

  let { data } = $props();
  const graph = getContext<FlowGraph>('graph');

  const v = $derived(graph.variant.get(data.id)!);
  const fam = $derived(graph.family.get(v.family)!);
  const clips = $derived(graph.clipsFor(v));
  let selected = $state<string | null>(null);
  let showSwitches = $state(false);

  const href = (id: string) => {
    const x = graph.variant.get(id)!;
    return `${base}/m/${x.family}/${x.slug}`;
  };
  const travel = (id: string) => goto(href(id), { noScroll: true, keepFocus: true });

  $effect(() => {
    const id = data.id;
    selected = null;
    trail.push(id);
  });

  const edges = $derived((prefs.direction === 'out' ? graph.out.get(v.id) : graph.in.get(v.id)) ?? []);
  const groups = $derived.by(() => {
    const m = new Map<string, string[]>();
    for (const e of edges) {
      const other = prefs.direction === 'out' ? e.to : e.from;
      if (!m.has(e.template)) m.set(e.template, []);
      m.get(e.template)!.push(other);
    }
    return [...m.entries()].sort((a, b) => graph.templateIndex.get(a[0])! - graph.templateIndex.get(b[0])!);
  });

  const selEdge = $derived(selected ? edges.find((e) => (prefs.direction === 'out' ? e.to : e.from) === selected) : undefined);
  const selTemplate = $derived(selEdge ? graph.template.get(selEdge.template) : undefined);
  const selVariant = $derived(selected ? graph.variant.get(selected) : undefined);

  const trailVariants = $derived(trail.ids.map((id) => graph.variant.get(id)).filter((x) => !!x));

  function setView(view: 'graph' | 'list') { prefs.view = view; prefs.save(); }
  function setDir(d: 'out' | 'in') { prefs.direction = d; selected = null; }

  const changeText = (otherId: string) =>
    graph.changes(v, graph.variant.get(otherId)!).map((c) => (c.key === 'family' ? c.value : `${c.label}: ${c.value}`)).join(' · ') || 'Same move';
</script>

<svelte:head>
  <title>{fam.name} · Flow-Net</title>
  <meta name="description" content="{v.displayName}. {fam.description}" />
</svelte:head>

{#if trailVariants.length > 1}
  <nav class="trail wrap" aria-label="Moves you've visited">
    {#each trailVariants as t, i (i)}
      {#if i}<span class="sep">›</span>{/if}
      <a href={href(t.id)} class:here={i === trailVariants.length - 1} title={t.displayName}>{graph.family.get(t.family)?.name}</a>
    {/each}
    <button type="button" onclick={() => trail.clear(v.id)}>Clear</button>
  </nav>
{/if}

<main class="wrap">
  <div class="title">
    <a class="small muted" href="{base}/">All moves</a>
    <h1>{fam.name}</h1>
    <button type="button" class="summary" aria-expanded={showSwitches} onclick={() => (showSwitches = !showSwitches)}>
      <span>{graph.summary(v)}</span>
      <span class="caret" class:open={showSwitches}>▾</span>
    </button>
  </div>

  {#if showSwitches}
    <div class="card switches">
      {#each graph.attributesOf(v.family) as attr (attr.key)}
        {@const opts = graph.vocab(attr.key, v.attrs)}
        {@const cur = opts.find((o) => o.value === v.attrs[attr.key])}
        <div class="attr">
          <div class="q">{attr.question ?? attr.label}</div>
          <div class="opts">
            {#each opts as o (o.value)}
              {@const target = o.value === v.attrs[attr.key] ? v : graph.sibling(v, attr.key, o.value)}
              <button type="button" aria-pressed={o.value === v.attrs[attr.key]} disabled={!target} title={o.help} onclick={() => target && target !== v && travel(target.id)}>
                {o.label}
              </button>
            {/each}
          </div>
          {#if cur?.help}<div class="help">{cur.help}</div>{/if}
        </div>
      {/each}
    </div>
  {/if}

  <div class="bar">
    <div class="seg" role="group" aria-label="View">
      <button type="button" aria-pressed={prefs.view === 'graph'} onclick={() => setView('graph')}>Graph</button>
      <button type="button" aria-pressed={prefs.view === 'list'} onclick={() => setView('list')}>List</button>
    </div>
    <div class="seg" role="group" aria-label="Show ways out of this move or ways into it">
      <button type="button" aria-pressed={prefs.direction === 'out'} onclick={() => setDir('out')}>Out <span class="n">{graph.out.get(v.id)?.length ?? 0}</span></button>
      <button type="button" aria-pressed={prefs.direction === 'in'} onclick={() => setDir('in')}>In <span class="n">{graph.in.get(v.id)?.length ?? 0}</span></button>
    </div>
  </div>

  {#if prefs.view === 'graph'}
    <GraphView {graph} current={v} direction={prefs.direction} {selected} visited={trail.ids} onselect={(id) => (selected = id)} ontravel={travel} />

    {#if selTemplate && selVariant}
      {#key selected}
        <div class="card picked">
          <div class="row">
            <h3>{selTemplate.name}</h3>
            <span class="dots" title="Difficulty {selTemplate.difficulty} of 5">
              {#each [1, 2, 3, 4, 5] as i}<span class:off={i > selTemplate.difficulty}>●</span>{/each}
            </span>
          </div>
          <p class="small">{prefs.direction === 'out' ? 'To' : 'From'}: <b>{changeText(selVariant.id)}</b></p>
          <p class="small muted">{selTemplate.description}</p>
          <ClipPanel media={graph.clipsForTemplate(selTemplate.slug)[0] ?? null} emptyText="No clip of this transition yet" />
          <button type="button" class="btn primary go" onclick={() => travel(selVariant.id)}>
            Go to this move →
          </button>
        </div>
      {/key}
    {:else}
      <p class="hint small muted">Tap a move to see the transition. Tap it again to go there. Dashed lines are inferred and not yet confirmed. Circled moves are ones you've already visited.</p>
    {/if}
  {:else}
    {#each groups as [slug, ids] (slug)}
      {@const t = graph.template.get(slug)!}
      <div class="card exit">
        <div class="row">
          <h3>{t.name}</h3>
          <span class="dots">{#each [1, 2, 3, 4, 5] as i}<span class:off={i > t.difficulty}>●</span>{/each}</span>
        </div>
        <div class="chips">{#each t.technique_tags as tag}<span class="chip">{tag}</span>{/each}</div>
        <p class="small muted">{t.description}</p>
        {#each ids as id (id)}
          <a class="dest" href={href(id)} data-sveltekit-noscroll>
            <span class="arrow">{prefs.direction === 'out' ? '→' : '←'}</span>
            <span>{changeText(id)}</span>
          </a>
        {/each}
      </div>
    {:else}
      <p class="muted">None yet.</p>
    {/each}
  {/if}

  <h2>This move</h2>
  <ClipPanel media={clips[0]?.media ?? null} exact={clips[0]?.exact ?? true} />
  <p>{fam.description}</p>
  {#if fam.aliases.length}<p class="small muted">Also called {fam.aliases.join(', ')}</p>{/if}
</main>

<style>
  .trail { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 8px; scrollbar-width: none; align-items: center; }
  .trail a, .trail button {
    flex: none; font-size: 13px; padding: 4px 10px; border-radius: 99px; background: var(--surface);
    border: 1px solid var(--border); text-decoration: none; white-space: nowrap; cursor: pointer;
  }
  .trail .here { border-color: var(--accent); color: var(--accent); }
  .sep { color: var(--muted); font-size: 12px; flex: none; }
  .title { padding: 4px 0 8px; }
  .title h1 { margin-top: 2px; }
  .summary {
    display: flex; gap: 8px; align-items: center; text-align: left; margin-top: 6px; padding: 6px 10px;
    border-radius: 10px; border: 1px solid var(--border); background: var(--surface); cursor: pointer; font-size: 14px; color: var(--muted);
  }
  .caret { transition: transform 0.25s; color: var(--accent); }
  .caret.open { transform: rotate(180deg); }
  .switches { animation: drop 0.3s cubic-bezier(0.2, 1.2, 0.4, 1); }
  @keyframes drop { from { opacity: 0; transform: translateY(-8px); } }
  .attr { padding: 10px 0; border-top: 1px solid var(--border); }
  .attr:first-child { border-top: 0; padding-top: 0; }
  .q { font-size: 13px; color: var(--muted); margin-bottom: 6px; }
  .opts { display: flex; flex-wrap: wrap; gap: 6px; }
  .opts button { padding: 8px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface-2); cursor: pointer; min-height: 40px; }
  .opts button[aria-pressed="true"] { background: var(--accent); color: var(--accent-text); border-color: var(--accent); font-weight: 600; }
  .opts button:disabled { opacity: 0.35; cursor: not-allowed; }
  .help { font-size: 13px; color: var(--muted); margin-top: 6px; }
  .bar { display: flex; gap: 8px; justify-content: space-between; margin: 10px 0 0; }
  .bar .seg button { font-size: 14px; padding: 4px 12px; }
  .n { font-size: 12px; color: var(--muted); margin-left: 2px; }
  .summary span:first-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .summary { max-width: 100%; }
  .hint { text-align: center; margin: 0 0 8px; }
  .picked { animation: rise 0.35s cubic-bezier(0.2, 1.3, 0.4, 1); display: flex; flex-direction: column; gap: 8px; }
  .picked p { margin: 0; }
  @keyframes rise { from { opacity: 0; transform: translateY(14px) scale(0.98); } }
  .go { width: 100%; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; margin: 6px 0; }
  .dest {
    display: flex; gap: 10px; align-items: center; padding: 10px 12px; margin-top: 8px; border-radius: 10px;
    border: 1.5px dashed var(--edge); text-decoration: none;
  }
  .dest:hover { border-color: var(--accent); background: var(--accent-soft); }
  .arrow { color: var(--accent); font-weight: 700; }
  @media (prefers-reduced-motion: reduce) {
    .picked, .switches { animation: none; }
  }
</style>
