<script lang="ts">
  import Clip from './Clip.svelte';
  import ClipEditor from './ClipEditor.svelte';
  import { clipEdits, prefs } from '$lib/stores.svelte.ts';
  import { platform } from '$lib/video.ts';
  import type { Media } from '$lib/model/types.ts';

  interface Props {
    media: Media | null;
    exact?: boolean;
    emptyText?: string;
  }
  let { media, exact = true, emptyText = 'No clip yet' }: Props = $props();

  const trim = $derived(media ? (clipEdits.edits[media.id] ?? { start: media.start, end: media.end }) : null);
  const controllable = $derived(media ? ['youtube', 'vimeo'].includes(platform(media.url)) : false);
  let practice = $state(false);
  let editing = $state(false);
  let wakeLock: any = null;

  const speeds = [0.25, 0.5, 0.75, 1];

  async function setPractice(on: boolean) {
    practice = on;
    try {
      if (on) wakeLock = await (navigator as any).wakeLock?.request('screen');
      else { await wakeLock?.release(); wakeLock = null; }
    } catch {}
  }
  function setSpeed(s: number) { prefs.speed = s; prefs.save(); }
  function toggleMirror() { prefs.mirror = !prefs.mirror; prefs.save(); }
</script>

{#snippet controls(big: boolean)}
  <div class="controls" class:big>
    <div class="seg" role="group" aria-label="Playback speed">
      {#each speeds as s}
        <button type="button" aria-pressed={prefs.speed === s} onclick={() => setSpeed(s)}>{s === 1 ? '1x' : `${s}x`}</button>
      {/each}
    </div>
    <button type="button" class="btn" aria-pressed={prefs.mirror} class:on={prefs.mirror} onclick={toggleMirror} title="Flip the video left to right">
      ⇋ Mirror
    </button>
  </div>
{/snippet}

{#if media && trim}
  <div class="panel">
    {#key media.id + (practice ? 'p' : '')}
      {#if !practice}
        <Clip {media} start={trim.start} end={trim.end} speed={prefs.speed} mirror={prefs.mirror} />
      {/if}
    {/key}
    {#if !exact}
      <p class="note">This clip shows the move in general. The exact version you're on may look a little different.</p>
    {/if}
    <div class="meta small muted">
      {#if media.credit}Clip: {media.credit}.{/if}
      {#if !media.verified}<span class="chip">placeholder</span>{/if}
    </div>
    {#if controllable}
      {@render controls(false)}
      <div class="actions">
        <button type="button" class="btn" onclick={() => setPractice(true)}>▶ Practice mode</button>
        <button type="button" class="btn" onclick={() => (editing = true)}>✂ Edit clip</button>
      </div>
    {/if}
  </div>

  {#if practice}
    <div class="practice" role="dialog" aria-modal="true" aria-label="Practice mode">
      <Clip {media} start={trim.start} end={trim.end} speed={prefs.speed} mirror={prefs.mirror} />
      {@render controls(true)}
      <button type="button" class="btn primary close" onclick={() => setPractice(false)}>Done</button>
      <p class="small muted">The screen stays on while practice mode is open.</p>
    </div>
  {/if}

  {#if editing}
    <ClipEditor {media} onclose={() => (editing = false)} />
  {/if}
{:else}
  <div class="empty"><div><strong>{emptyText}</strong>Clips are embedded from YouTube, Vimeo and others.</div></div>
{/if}

<style>
  .panel { display: flex; flex-direction: column; gap: 10px; }
  .note { font-size: 13px; color: var(--muted); margin: 0; }
  .meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .controls { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .controls .btn { min-height: 42px; padding: 6px 14px; }
  .controls .btn.on { border-color: var(--accent); color: var(--accent); }
  .controls.big .seg button { min-height: 52px; min-width: 64px; font-size: 18px; }
  .controls.big .btn { min-height: 60px; font-size: 18px; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .empty {
    aspect-ratio: 16 / 9; border-radius: var(--radius); border: 1px dashed var(--border);
    background: repeating-linear-gradient(135deg, var(--surface-2) 0 12px, var(--surface) 12px 24px);
    display: grid; place-items: center; text-align: center; color: var(--muted); padding: 16px; font-size: 14px;
  }
  .empty strong { display: block; color: var(--text); font-size: 16px; }
  .practice {
    position: fixed; inset: 0; z-index: 50; background: var(--bg); padding: 16px;
    display: flex; flex-direction: column; gap: 16px; justify-content: center; overflow: auto;
  }
  .practice .close { min-height: 60px; font-size: 18px; }
  .practice :global(.frame) { max-height: 70vh; }
</style>
