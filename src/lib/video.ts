// Helpers for embedded clips. Only URLs are stored; video is never hosted.

export type Platform = 'youtube' | 'vimeo' | 'instagram' | 'tiktok' | 'other';

export function platform(url: string): Platform {
  const h = (() => { try { return new URL(url).hostname.replace(/^www\.|^m\./, ''); } catch { return ''; } })();
  if (h === 'youtube.com' || h === 'youtu.be' || h === 'youtube-nocookie.com') return 'youtube';
  if (h.endsWith('vimeo.com')) return 'vimeo';
  if (h.endsWith('instagram.com')) return 'instagram';
  if (h.endsWith('tiktok.com')) return 'tiktok';
  return 'other';
}

export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('youtu.be')) return u.pathname.slice(1) || null;
    const v = u.searchParams.get('v');
    if (v) return v;
    const m = u.pathname.match(/\/(shorts|embed|live)\/([\w-]{6,})/);
    return m ? m[2] : null;
  } catch {
    return null;
  }
}

export function formatTime(s: number | null | undefined): string {
  if (s == null || !isFinite(s)) return '--:--';
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

/** Parses "1:23.5", "83.5" or "83". */
export function parseTime(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const parts = t.split(':').map(Number);
  if (parts.some((p) => !isFinite(p) || p < 0)) return null;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytPromise: Promise<any> | null = null;

/** Loads the YouTube IFrame Player API once. Rejects if it can't load. */
export function loadYouTube(timeoutMs = 10000): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!ytPromise) {
    ytPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => { ytPromise = null; reject(new Error('YouTube could not be loaded')); };
      document.head.append(s);
      setTimeout(() => { if (!window.YT?.Player) { ytPromise = null; reject(new Error('YouTube took too long to load')); } }, timeoutMs);
    });
  }
  return ytPromise;
}

export function vimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d{5,})/);
  return m ? m[1] : null;
}

declare global {
  interface Window {
    Vimeo?: any;
  }
}

let vimeoPromise: Promise<any> | null = null;

/** Loads the Vimeo Player SDK once. Rejects if it can't load. */
export function loadVimeo(timeoutMs = 10000): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.Vimeo?.Player) return Promise.resolve(window.Vimeo);
  if (!vimeoPromise) {
    vimeoPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://player.vimeo.com/api/player.js';
      s.async = true;
      s.onload = () => (window.Vimeo?.Player ? resolve(window.Vimeo) : reject(new Error('Vimeo missing')));
      s.onerror = () => { vimeoPromise = null; reject(new Error('Vimeo could not be loaded')); };
      document.head.append(s);
      setTimeout(() => { if (!window.Vimeo?.Player) { vimeoPromise = null; reject(new Error('Vimeo took too long to load')); } }, timeoutMs);
    });
  }
  return vimeoPromise;
}

/** The small set of controls the clip component needs from any player. */
export interface PlayerAdapter {
  time(): number;
  duration(): number;
  seek(t: number): void;
  play(): void;
  pause(): void;
  setRate(r: number): void;
  destroy(): void;
}

interface Callbacks {
  onReady: () => void;
  onEnded: () => void;
  onError: () => void;
}

export async function createPlayer(url: string, el: HTMLElement, start: number, cb: Callbacks): Promise<PlayerAdapter> {
  const kind = platform(url);
  if (kind === 'youtube') {
    const YT = await loadYouTube();
    const div = document.createElement('div');
    el.append(div);
    let p: any;
    await new Promise<void>((resolve) => {
      p = new YT.Player(div, {
        videoId: youtubeId(url),
        width: '100%',
        height: '100%',
        playerVars: { start: Math.floor(start), playsinline: 1, rel: 0, mute: 1, autoplay: 1, controls: 1, modestbranding: 1 },
        events: {
          onReady: () => { resolve(); cb.onReady(); },
          onStateChange: (e: any) => { if (e.data === 0) cb.onEnded(); },
          onError: () => { resolve(); cb.onError(); },
        },
      });
    });
    return {
      time: () => p.getCurrentTime?.() ?? 0,
      duration: () => p.getDuration?.() ?? 0,
      seek: (t) => p.seekTo?.(t, true),
      play: () => p.playVideo?.(),
      pause: () => p.pauseVideo?.(),
      setRate: (r) => p.setPlaybackRate?.(r),
      destroy: () => { try { p.destroy?.(); } catch {} },
    };
  }
  if (kind === 'vimeo') {
    const Vimeo = await loadVimeo();
    const p = new Vimeo.Player(el, { id: Number(vimeoId(url)), muted: true, autoplay: true, playsinline: true, dnt: true });
    let t = start;
    let d = 0;
    p.on('timeupdate', (e: any) => { t = e.seconds; d = e.duration; });
    p.on('ended', () => cb.onEnded());
    p.on('error', () => cb.onError());
    await p.ready().catch(() => cb.onError());
    d = await p.getDuration().catch(() => 0);
    if (start) await p.setCurrentTime(start).catch(() => {});
    cb.onReady();
    return {
      time: () => t,
      duration: () => d,
      seek: (x) => { t = x; p.setCurrentTime(x).catch(() => {}); },
      play: () => p.play().catch(() => {}),
      pause: () => p.pause().catch(() => {}),
      // Speed only works when the video's owner has a paid Vimeo plan.
      setRate: (r) => p.setPlaybackRate(r).catch(() => {}),
      destroy: () => { p.destroy().catch(() => {}); },
    };
  }
  throw new Error('This platform has no controllable player');
}
