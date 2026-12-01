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
