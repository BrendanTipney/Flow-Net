<script lang="ts">
  // One embedded clip. YouTube and Vimeo get trimming, looping, speed and mirroring;
  // other platforms get a link card.
  import { onMount } from 'svelte';
  import { createPlayer, platform, youtubeId, type PlayerAdapter } from '$lib/video.ts';
  import type { Media } from '$lib/model/types.ts';

  interface Props {
    media: Media;
    start?: number | null;
    end?: number | null;
    loop?: boolean;
    speed?: number;
    mirror?: boolean;
    time?: number;
    duration?: number;
    ready?: boolean;
  }
  let {
    media,
    start = null,
    end = null,
    loop = true,
    speed = 1,
    mirror = false,
    time = $bindable(0),
    duration = $bindable(0),
    ready = $bindable(false),
  }: Props = $props();

  const kind = $derived(platform(media.url));
  const controllable = $derived(kind === 'youtube' || kind === 'vimeo');
  const vid = $derived(youtubeId(media.url));
  let host: HTMLDivElement | undefined = $state();
  let player: PlayerAdapter | null = null;
  let failed = $state(false);
  let timer = 0;

  export function seek(t: number) {
    player?.seek(t);
    time = t;
  }
  export function play() { player?.play(); }
  export function pause() { player?.pause(); }

  onMount(() => {
    if (!controllable || !host) return;
    let destroyed = false;
    createPlayer(media.url, host, start ?? 0, {
      onReady: () => { ready = true; },
      onEnded: () => { if (loop) { player?.seek(start ?? 0); player?.play(); } },
      onError: () => { failed = true; },
    })
      .then((p) => {
        if (destroyed) return p.destroy();
        player = p;
        duration = p.duration();
        p.setRate(speed);
        if (start) p.seek(start);
        timer = window.setInterval(() => {
          if (!player) return;
          time = player.time();
          if (!duration) duration = player.duration();
          if (loop && end != null && time >= end - 0.05) player.seek(start ?? 0);
          else if (loop && start != null && time < start - 0.5) player.seek(start);
        }, 100);
      })
      .catch(() => { failed = true; });
    return () => {
      destroyed = true;
      clearInterval(timer);
      player?.destroy();
    };
  });

  $effect(() => { if (ready) player?.setRate(speed); });

  const thumb = $derived(vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : null);
  const site = $derived({ youtube: 'YouTube', vimeo: 'Vimeo', instagram: 'Instagram', tiktok: 'TikTok', other: 'the original site' }[kind]);
</script>

{#if controllable && !failed}
  <div class="frame" class:mirror bind:this={host}>
    {#if !ready}<div class="loading">Loading clip</div>{/if}
  </div>
{:else}
  <a class="card-link" href={media.url} target="_blank" rel="noopener noreferrer">
    {#if thumb}<img src={thumb} alt="" loading="lazy" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')} />{/if}
    <span>
      <strong>Watch on {site}</strong>
      {#if media.title}<span class="t">{media.title}</span>{/if}
      {#if kind === 'instagram' || kind === 'tiktok'}
        <span class="t">{site} clips can't loop or slow down inside other sites.</span>
      {:else if failed}
        <span class="t">The player couldn't load here.</span>
      {/if}
    </span>
  </a>
{/if}

<style>
  .frame {
    position: relative; aspect-ratio: 16 / 9; border-radius: var(--radius); overflow: hidden;
    background: #000; transition: transform 0.35s cubic-bezier(0.3, 1.4, 0.5, 1);
  }
  .frame.mirror { transform: scaleX(-1); }
  .frame :global(iframe) { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
  .loading { position: absolute; inset: 0; display: grid; place-items: center; color: #bbb; font-size: 14px; }
  .card-link {
    display: flex; gap: 12px; align-items: center; padding: 12px; border-radius: var(--radius);
    border: 1px solid var(--border); background: var(--surface); text-decoration: none;
  }
  .card-link img { width: 120px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 10px; background: var(--surface-2); }
  .card-link span { display: flex; flex-direction: column; gap: 2px; }
  .t { font-size: 13px; color: var(--muted); }
</style>
