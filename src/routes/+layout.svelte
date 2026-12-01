<script lang="ts">
  import '../app.css';
  import { base } from '$app/paths';
  import { setContext, onMount, untrack } from 'svelte';
  import { FlowGraph } from '$lib/graph.ts';
  import { trail, clipEdits, prefs } from '$lib/stores.svelte.ts';

  let { data, children } = $props();
  const graph = untrack(() => new FlowGraph(data.graph));
  setContext('graph', graph);

  onMount(() => {
    trail.load();
    clipEdits.load();
    prefs.load();
  });
</script>

<header class="top wrap">
  <a class="brand" href="{base}/">
    <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 10c-3.3 0-6 2.7-6 6s2.7 6 6 6c5 0 9-12 14-12 3.3 0 6 2.7 6 6s-2.7 6-6 6c-5 0-9-12-14-12z" /></svg>
    Flow-Net
  </a>
  <span class="muted">{graph.prop.name}</span>
  <span class="chip tag">prototype</span>
</header>

{@render children()}

<footer class="wrap foot">
  Built from the seed data on {data.builtAt}.
  <a href="https://github.com/BrendanTipney/Flow-Net">Source and spec on GitHub</a>.
</footer>

<style>
  .top { display: flex; align-items: center; gap: 10px; padding-top: 14px; padding-bottom: 10px; }
  .brand { display: inline-flex; align-items: center; gap: 6px; font-weight: 750; font-size: 20px; text-decoration: none; letter-spacing: -0.01em; }
  .brand svg { width: 26px; height: 26px; fill: none; stroke: var(--accent); stroke-width: 3; stroke-linecap: round; }
  .tag { margin-left: auto; }
  .foot { color: var(--muted); font-size: 13px; padding-top: 32px; padding-bottom: 40px; }
</style>
