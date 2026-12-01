<script lang="ts">
  import { base } from '$app/paths';
  import { getContext } from 'svelte';
  import type { FlowGraph } from '$lib/graph.ts';

  const graph = getContext<FlowGraph>('graph');
  let query = $state('');

  const results = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return graph.families.filter(
      (f) => !q || [f.name, ...f.aliases].some((n) => n.toLowerCase().includes(q)),
    );
  });

  const href = (slug: string) => {
    const v = graph.defaultVariant(slug);
    return v ? `${base}/m/${v.family}/${v.slug}` : `${base}/`;
  };
</script>

<svelte:head>
  <title>Flow-Net</title>
  <meta name="description" content="A map of {graph.prop.name.toLowerCase()} moves and the transitions between them." />
</svelte:head>

<main class="wrap">
  <section class="hero">
    <h1>Every move, and every way out of it.</h1>
    <p class="muted">
      A map of {graph.prop.name.toLowerCase()} moves. Stand on any move, see where you can go next,
      and follow the path.
    </p>
    {#if graph.families.length}
      <a class="btn primary" href={href(graph.families[0].slug)}>Start exploring</a>
    {/if}
  </section>

  <div class="stats">
    <div><b>{graph.families.length}</b><span>moves</span></div>
    <div><b>{graph.variants.length}</b><span>variants</span></div>
    <div><b>{graph.edges.length}</b><span>transitions</span></div>
  </div>

  <input class="search" type="search" bind:value={query} placeholder="Search moves and other names" autocomplete="off" />

  {#each results as f (f.slug)}
    <a class="card family" href={href(f.slug)}>
      <div class="row">
        <h3>{f.name}</h3>
        <span class="dots" title="Difficulty {f.difficulty} of 5">
          {#each [1, 2, 3, 4, 5] as i}<span class:off={i > f.difficulty}>●</span>{/each}
        </span>
      </div>
      {#if f.aliases.length}<div class="small muted">Also called {f.aliases.join(', ')}</div>{/if}
      <p class="small">{f.description}</p>
      <div class="small muted">{graph.byFamily.get(f.slug)?.length ?? 0} variants</div>
    </a>
  {:else}
    <p class="muted">No moves match that search.</p>
  {/each}
</main>

<style>
  .hero { padding: 18px 0 8px; }
  .hero p { margin: 10px 0 18px; }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 22px 0 14px; }
  .stats div { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px; text-align: center; }
  .stats b { display: block; font-size: 22px; }
  .stats span { font-size: 12px; color: var(--muted); }
  .search {
    width: 100%; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--border);
    background: var(--surface); color: var(--text); font: inherit; margin-bottom: 14px;
  }
  .family { display: block; text-decoration: none; transition: border-color 0.15s, transform 0.15s; }
  .family:hover { border-color: var(--accent); transform: translateY(-1px); }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
</style>
