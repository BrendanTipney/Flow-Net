<script lang="ts">
  // Trim a clip to the part that matters. Until accounts and the database
  // arrive (Phase 2), edits are saved in this browser and shown as a snippet
  // to paste into the seed file.
  import { untrack } from 'svelte';
  import Clip from './Clip.svelte';
  import { clipEdits } from '$lib/stores.svelte.ts';
  import { formatTime, parseTime } from '$lib/video.ts';
  import type { Media } from '$lib/model/types.ts';

  let { media, onclose }: { media: Media; onclose: () => void } = $props();

  const saved = untrack(() => clipEdits.edits[media.id] ?? { start: media.start, end: media.end });
  let start = $state<number>(saved.start ?? 0);
  let end = $state<number | null>(saved.end);
  let time = $state(0);
  let duration = $state(0);
  let ready = $state(false);
  let player: ReturnType<typeof Clip> | undefined = $state();
  let copied = $state(false);
  let startText = $state(formatTime(saved.start ?? 0));
  let endText = $state(saved.end == null ? '' : formatTime(saved.end));

  // Slider range: the video length once known, otherwise a guess that fits the times typed in.
  const max = $derived(duration > 0 ? duration : Math.max(120, (end ?? 0) + 30, start + 30));
  const limit = () => (duration > 0 ? duration : Infinity);
  const effEnd = $derived(end ?? max);

  function setStart(t: number) {
    start = Math.max(0, end == null ? Math.min(t, limit()) : Math.min(t, end - 0.2));
    startText = formatTime(start);
    player?.seek(start);
  }
  function setEnd(t: number) {
    end = Math.min(Math.max(t, start + 0.2), limit());
    endText = formatTime(end);
    player?.seek(Math.max(start, end - 1.5));
  }
  const round = (n: number) => Math.round(n * 10) / 10;

  function save() {
    clipEdits.set(media.id, { start: round(start), end: end == null ? null : round(end) });
    onclose();
  }
  function reset() {
    clipEdits.reset(media.id);
    onclose();
  }

  const snippet = $derived(`  start: ${round(start)}\n  end: ${end == null ? 'null' : round(end)}`);
  async function copy() {
    try { await navigator.clipboard.writeText(snippet); copied = true; setTimeout(() => (copied = false), 1500); } catch {}
  }
  const editUrl = 'https://github.com/BrendanTipney/Flow-Net/edit/main/seed/rope-dart/media.yaml';
</script>

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="edit-title">
  <div class="sheet">
    <div class="head">
      <h3 id="edit-title">Edit clip</h3>
      <button type="button" class="btn" onclick={onclose}>Cancel</button>
    </div>
    <p class="small muted">Drag the handles or use the buttons to loop just the part that shows the move.</p>

    <Clip bind:this={player} {media} {start} end={effEnd} bind:time bind:duration bind:ready />

    <div class="timeline" style="--s:{(start / max) * 100}%; --e:{(effEnd / max) * 100}%; --t:{(time / max) * 100}%">
      <div class="track"><div class="range"></div><div class="playhead"></div></div>
      <input type="range" min="0" max={max} step="0.1" value={start} aria-label="Loop start" oninput={(e) => setStart(+e.currentTarget.value)} />
      <input type="range" min="0" max={max} step="0.1" value={effEnd} aria-label="Loop end" oninput={(e) => setEnd(+e.currentTarget.value)} />
    </div>

    <div class="times">
      <label>
        <span>Start</span>
        <input type="text" inputmode="decimal" bind:value={startText} onchange={() => { const t = parseTime(startText); if (t != null) setStart(t); }} />
      </label>
      <span class="muted now">Now {formatTime(time)}</span>
      <label>
        <span>End</span>
        <input type="text" inputmode="decimal" bind:value={endText} placeholder="end of video" onchange={() => { const t = parseTime(endText); if (t != null) setEnd(t); else end = null; }} />
      </label>
    </div>

    <div class="row">
      <button type="button" class="btn" onclick={() => setStart(start - 0.5)}>−½s</button>
      <button type="button" class="btn" disabled={!ready} onclick={() => setStart(time)}>Start here</button>
      <button type="button" class="btn" onclick={() => setStart(start + 0.5)}>+½s</button>
    </div>
    <div class="row">
      <button type="button" class="btn" onclick={() => setEnd(effEnd - 0.5)}>−½s</button>
      <button type="button" class="btn" disabled={!ready} onclick={() => setEnd(time)}>End here</button>
      <button type="button" class="btn" onclick={() => setEnd(effEnd + 0.5)}>+½s</button>
    </div>
    {#if !ready}
      <p class="small muted">If the video doesn't load, you can still type the times in.</p>
    {/if}

    <div class="row end">
      <button type="button" class="btn" onclick={reset}>Reset</button>
      <button type="button" class="btn primary" onclick={save}>Save loop</button>
    </div>

    <details class="share">
      <summary class="small">Make it permanent for everyone</summary>
      <p class="small muted">
        For now, saved loops live only in this browser. To update the site for everyone, paste these lines
        into this clip's entry in <a href={editUrl} target="_blank" rel="noopener noreferrer">media.yaml on GitHub</a>,
        or send them to Claude. Accounts in Phase 2 will make this automatic.
      </p>
      <pre>{snippet}</pre>
      <button type="button" class="btn" onclick={copy}>{copied ? 'Copied' : 'Copy'}</button>
    </details>
  </div>
</div>

<style>
  .overlay { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.45); display: flex; align-items: flex-end; justify-content: center; }
  .sheet {
    background: var(--bg); width: 100%; max-width: 760px; max-height: 94vh; overflow: auto;
    border-radius: 20px 20px 0 0; padding: 16px; display: flex; flex-direction: column; gap: 12px;
    animation: up 0.35s cubic-bezier(0.2, 1.2, 0.4, 1);
  }
  .sheet > :global(*) { flex-shrink: 0; }
  @keyframes up { from { transform: translateY(40%); opacity: 0; } }
  .head { display: flex; justify-content: space-between; align-items: center; }
  .head .btn { min-height: 36px; padding: 4px 12px; }
  p { margin: 0; }
  .timeline { position: relative; height: 44px; }
  .track { position: absolute; left: 0; right: 0; top: 18px; height: 8px; border-radius: 4px; background: var(--surface-2); }
  .range { position: absolute; top: 0; bottom: 0; left: var(--s); width: calc(var(--e) - var(--s)); background: var(--accent); border-radius: 4px; }
  .playhead { position: absolute; top: -6px; bottom: -6px; left: var(--t); width: 2px; background: var(--text); }
  .timeline input {
    position: absolute; inset: 0; width: 100%; margin: 0; background: none; pointer-events: none;
    -webkit-appearance: none; appearance: none; height: 44px;
  }
  .timeline input::-webkit-slider-thumb {
    -webkit-appearance: none; pointer-events: auto; width: 26px; height: 26px; border-radius: 50%;
    background: var(--surface); border: 3px solid var(--accent); cursor: grab; box-shadow: var(--shadow);
  }
  .timeline input::-moz-range-thumb {
    pointer-events: auto; width: 22px; height: 22px; border-radius: 50%;
    background: var(--surface); border: 3px solid var(--accent); cursor: grab;
  }
  .timeline input::-webkit-slider-runnable-track { background: none; }
  .timeline input::-moz-range-track { background: none; }
  .times { display: flex; justify-content: space-between; align-items: end; gap: 8px; }
  .times label { display: flex; flex-direction: column; font-size: 12px; color: var(--muted); gap: 2px; }
  .times input { width: 96px; padding: 8px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; }
  .now { font-size: 13px; padding-bottom: 10px; }
  .row { display: grid; grid-template-columns: 1fr 1.6fr 1fr; gap: 8px; }
  .row.end { grid-template-columns: 1fr 2fr; }
  pre { background: var(--surface-2); padding: 10px; border-radius: 10px; font-size: 13px; overflow-x: auto; }
  .share summary { cursor: pointer; color: var(--muted); }
</style>
