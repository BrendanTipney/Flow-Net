<script lang="ts">
  // One embedded clip. YouTube gets trimming, looping, speed and mirroring;
  // other platforms get a link card.
  import { onMount } from 'svelte';
  import { loadYouTube, platform, youtubeId } from '$lib/video.ts';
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
  const vid = $derived(youtubeId(media.url));
  let host: HTMLDivElement | undefined = $state();
  let player: any = null;
  let failed = $state(false);
  let timer = 0;

  export function seek(t: number) {
    player?.seekTo?.(t, true);
    time = t;
  }
  export function play() { player?.playVideo?.(); }
  export function pause() { player?.pauseVideo?.(); }

  onMount(() => {
    if (kind !== 'youtube' || !vid || !host) return;
    let destroyed = false;
    loadYouTube()
      .then((YT) => {
        if (destroyed || !host) return;
        const el = document.createElement('div');
        host.append(el);
        player = new YT.Player(el, {
          videoId: vid,
          width: '100%',
          height: '100%',
          playerVars: { start: Math.floor(start ?? 0), playsinline: 1, rel: 0, mute: 1, autoplay: 1, controls: 1, modestbranding: 1 },
          events: {
            onReady: () => {
              ready = true;
              duration = player.getDuration?.() ?? 0;
              player.setPlaybackRate?.(speed);
              if (start) player.seekTo(start, true);
            },
            onStateChange: (e: any) => {
              if (e.data === 0 && loop) { player.seekTo(start ?? 0, true); player.playVideo(); }
              if (!duration) duration = player.getDuration?.() ?? 0;
            },
            onError: () => { failed = true; },
          },
        });
        timer = window.setInterval(() => {
          if (!player?.getCurrentTime) return;
          time = player.getCurrentTime();
          if (loop && end != null && time >= end - 0.05) player.seekTo(start ?? 0, true);
          else if (loop && start != null && time < start - 0.5) player.seekTo(start, true);
        }, 100);
      })
      .catch(() => { failed = true; });
    return () => {
      destroyed = true;
      clearInterval(timer);
      try { player?.destroy?.(); } catch {}
    };
  });

  $effect(() => { if (ready) player?.setPlaybackRate?.(speed); });

  const thumb = $derived(vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : null);
  const site = $derived({ youtube: 'YouTube', vimeo: 'Vimeo', instagram: 'Instagram', tiktok: 'TikTok', other: 'the original site' }[kind]);
</script>

{#if kind === 'youtube' && vid && !failed}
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
