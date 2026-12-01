// Small per-browser state. Everything here is a convenience and must cope
// with storage being unavailable.

function read<T>(store: 'local' | 'session', key: string, fallback: T): T {
  try {
    const s = store === 'local' ? localStorage : sessionStorage;
    const raw = s.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(store: 'local' | 'session', key: string, value: unknown) {
  try {
    (store === 'local' ? localStorage : sessionStorage).setItem(key, JSON.stringify(value));
  } catch {}
}

class Trail {
  ids = $state<string[]>([]);
  load() { this.ids = read('session', 'flownet-trail', []); }
  push(id: string) {
    if (this.ids[this.ids.length - 1] === id) return;
    this.ids = [...this.ids, id].slice(-12);
    write('session', 'flownet-trail', this.ids);
  }
  clear(keep?: string) {
    this.ids = keep ? [keep] : [];
    write('session', 'flownet-trail', this.ids);
  }
}
export const trail = new Trail();

export interface ClipTrim { start: number | null; end: number | null }

/** Local clip trims made in the editor, until Phase 2 saves them for real. */
class ClipEdits {
  edits = $state<Record<string, ClipTrim>>({});
  load() { this.edits = read('local', 'flownet-clip-edits', {}); }
  set(id: string, t: ClipTrim) {
    this.edits = { ...this.edits, [id]: t };
    write('local', 'flownet-clip-edits', this.edits);
  }
  reset(id: string) {
    const { [id]: _, ...rest } = this.edits;
    this.edits = rest;
    write('local', 'flownet-clip-edits', this.edits);
  }
}
export const clipEdits = new ClipEdits();

class Prefs {
  view = $state<'graph' | 'list'>('graph');
  direction = $state<'out' | 'in'>('out');
  mirror = $state(false);
  speed = $state(1);
  load() {
    const p = read('local', 'flownet-prefs', {} as Partial<Prefs>);
    if (p.view) this.view = p.view;
    if (p.mirror !== undefined) this.mirror = p.mirror;
    if (p.speed) this.speed = p.speed;
  }
  save() { write('local', 'flownet-prefs', { view: this.view, mirror: this.mirror, speed: this.speed }); }
}
export const prefs = new Prefs();
