// Flow-Net explorer: a read-only viewer for the expanded move graph.
// Data is inlined at build time by scripts/build-site.ts.
(() => {
  const G = JSON.parse(document.getElementById('graph-data').textContent);
  const app = document.getElementById('app');
  const trailEl = document.getElementById('trail');

  const families = new Map(G.families.map((f) => [f.slug, f]));
  const templates = new Map(G.templates.map((t) => [t.slug, t]));
  const variants = new Map(G.variants.map((v) => [v.id, v]));
  const byFamily = new Map();
  for (const v of G.variants) {
    if (!byFamily.has(v.family)) byFamily.set(v.family, []);
    byFamily.get(v.family).push(v);
  }
  const outEdges = new Map();
  const inEdges = new Map();
  for (const e of G.edges) {
    if (!outEdges.has(e.from)) outEdges.set(e.from, []);
    if (!inEdges.has(e.to)) inEdges.set(e.to, []);
    outEdges.get(e.from).push(e);
    inEdges.get(e.to).push(e);
  }

  let direction = 'out';

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const familyAttrs = (fam) => G.prop.attributes.filter((a) => a.key in fam.attribute_space);

  function vocab(attr, attrs) {
    if (attr.depends_on) return (attr.values_by && attr.values_by[attrs[attr.depends_on]]) || [];
    return attr.values || [];
  }
  function valueLabel(key, attrs) {
    const attr = G.prop.attributes.find((a) => a.key === key);
    const v = attr && vocab(attr, attrs).find((x) => x.value === attrs[key]);
    return v ? v.label : attrs[key];
  }
  const href = (v) => '#/m/' + encodeURIComponent(v.id);

  function dots(n) {
    let s = '';
    for (let i = 1; i <= 5; i++) s += i <= n ? '●' : '<span class="off">●</span>';
    return `<span class="dots" title="Difficulty ${n} of 5">${s}</span>`;
  }

  // Closest variant in the same family with attrs[key] === value.
  function sibling(v, key, value) {
    let best = null;
    let bestDiff = Infinity;
    for (const c of byFamily.get(v.family) || []) {
      if (c.attrs[key] !== value) continue;
      let diff = 0;
      for (const k in v.attrs) if (c.attrs[k] !== v.attrs[k]) diff++;
      if (diff < bestDiff) { best = c; bestDiff = diff; }
    }
    return best;
  }

  // What changes from a to b, in plain words.
  function describeChange(a, b) {
    const parts = [];
    if (a.family !== b.family) parts.push(`<b>${esc(families.get(b.family).name)}</b>`);
    const keys = new Set([...Object.keys(a.attrs), ...Object.keys(b.attrs)]);
    for (const attr of G.prop.attributes) {
      if (!keys.has(attr.key) || a.attrs[attr.key] === b.attrs[attr.key]) continue;
      parts.push(`${esc(attr.label)}: <b>${esc(valueLabel(attr.key, b.attrs))}</b>`);
    }
    return parts.join(' · ') || 'Same move';
  }

  // ---- trail ----
  const TRAIL_KEY = 'flownet-trail';
  function getTrail() {
    try { return JSON.parse(sessionStorage.getItem(TRAIL_KEY)) || []; } catch { return []; }
  }
  function setTrail(t) {
    try { sessionStorage.setItem(TRAIL_KEY, JSON.stringify(t)); } catch {}
  }
  function pushTrail(id) {
    const t = getTrail();
    if (t[t.length - 1] !== id) t.push(id);
    setTrail(t.slice(-12));
  }
  function renderTrail(current) {
    const t = getTrail().filter((id) => variants.has(id));
    if (t.length < 2) { trailEl.innerHTML = ''; return; }
    trailEl.innerHTML =
      t.map((id, i) => {
        const v = variants.get(id);
        const short = families.get(v.family).name;
        const cls = id === current && i === t.length - 1 ? 'here' : '';
        return (i ? '<span class="sep">›</span>' : '') +
          `<a class="${cls}" href="${href(v)}" title="${esc(v.displayName)}">${esc(short)}</a>`;
      }).join('') + '<button id="clear-trail" type="button">Clear</button>';
    document.getElementById('clear-trail').onclick = () => { setTrail([current]); renderTrail(current); };
    trailEl.scrollLeft = trailEl.scrollWidth;
  }

  // ---- views ----
  function home(query = '') {
    trailEl.innerHTML = '';
    const q = query.trim().toLowerCase();
    const list = G.families.filter((f) =>
      !q || [f.name, ...(f.aliases || [])].some((n) => n.toLowerCase().includes(q)));
    app.innerHTML = `
      <div class="stats">
        <div class="stat"><b>${G.families.length}</b><span>moves</span></div>
        <div class="stat"><b>${G.variants.length}</b><span>variants</span></div>
        <div class="stat"><b>${G.edges.length}</b><span>transitions</span></div>
      </div>
      <input class="search" id="search" type="search" placeholder="Search moves and other names" value="${esc(query)}" autocomplete="off">
      <div id="families">
        ${list.map((f) => `
          <a class="card family" href="#/f/${encodeURIComponent(f.slug)}">
            <div class="row"><h3>${esc(f.name)}</h3>${dots(f.difficulty)}</div>
            ${f.aliases?.length ? `<div class="aliases">Also called ${f.aliases.map(esc).join(', ')}</div>` : ''}
            <p class="small">${esc(f.description)}</p>
            <div class="muted small">${(byFamily.get(f.slug) || []).length} variants</div>
          </a>`).join('') || '<p class="muted">No moves match that search.</p>'}
      </div>`;
    const s = document.getElementById('search');
    s.oninput = () => {
      const pos = s.selectionStart;
      home(s.value);
      const n = document.getElementById('search');
      n.focus();
      n.setSelectionRange(pos, pos);
    };
  }

  function move(v) {
    const fam = families.get(v.family);
    pushTrail(v.id);
    renderTrail(v.id);

    const attrRows = familyAttrs(fam).map((attr) => {
      const opts = vocab(attr, v.attrs);
      const current = opts.find((o) => o.value === v.attrs[attr.key]);
      const buttons = opts.map((o) => {
        const target = o.value === v.attrs[attr.key] ? v : sibling(v, attr.key, o.value);
        return `<button type="button" aria-pressed="${o.value === v.attrs[attr.key]}"
          ${target ? `data-go="${esc(target.id)}"` : 'disabled'}
          title="${esc(o.help || '')}">${esc(o.label)}</button>`;
      }).join('');
      return `<div class="attr">
        <div class="attr-label">${esc(attr.question || attr.label)}</div>
        <div class="seg">${buttons}</div>
        ${current?.help ? `<div class="help">${esc(current.help)}</div>` : ''}
      </div>`;
    }).join('');

    const edges = (direction === 'out' ? outEdges.get(v.id) : inEdges.get(v.id)) || [];
    const groups = new Map();
    for (const e of edges) {
      if (!groups.has(e.template)) groups.set(e.template, []);
      groups.get(e.template).push(e);
    }
    const exits = [...groups.entries()].map(([slug, es]) => {
      const t = templates.get(slug);
      const dests = es.map((e) => {
        const other = variants.get(direction === 'out' ? e.to : e.from);
        const change = direction === 'out' ? describeChange(v, other) : describeChange(v, other);
        return `<a class="dest" href="${href(other)}" title="${esc(other.displayName)}">
          <span class="arrow">${direction === 'out' ? '→' : '←'}</span>
          <span class="change">${change}</span></a>`;
      }).join('');
      return `<div class="card exit">
        <h3><span>${esc(t.name)}</span>${dots(t.difficulty)}</h3>
        <div class="chips">${(t.technique_tags || []).map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>
        <div class="small muted">${esc(t.description)}</div>
        ${dests}
      </div>`;
    }).join('');

    app.innerHTML = `
      <div class="muted small"><a href="#/">All moves</a></div>
      <h1>${esc(fam.name)}</h1>
      <div class="muted small">${esc(v.displayName.split(', ').slice(1).join(' · '))}</div>
      <div class="clip"><div><strong>No clip yet</strong>Clips will be embedded here from YouTube, Instagram and others.</div></div>
      <p class="small">${esc(fam.description)}</p>
      ${fam.aliases?.length ? `<p class="aliases">Also called ${fam.aliases.map(esc).join(', ')}</p>` : ''}

      <h2>This version</h2>
      <div class="card">${attrRows}</div>

      <h2>Transitions</h2>
      <div class="toggle" role="group" aria-label="Transition direction">
        <button type="button" data-dir="out" aria-pressed="${direction === 'out'}">Ways out (${(outEdges.get(v.id) || []).length})</button>
        <button type="button" data-dir="in" aria-pressed="${direction === 'in'}">Ways in (${(inEdges.get(v.id) || []).length})</button>
      </div>
      <p class="note"><span class="legend"></span> Dashed means inferred from a template and not yet confirmed.</p>
      ${exits || '<p class="muted">None yet.</p>'}
    `;
    app.querySelectorAll('[data-go]').forEach((b) => {
      b.onclick = () => { location.hash = href(variants.get(b.dataset.go)); };
    });
    app.querySelectorAll('[data-dir]').forEach((b) => {
      b.onclick = () => { direction = b.dataset.dir; move(v); };
    });
  }

  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith('/m/')) {
      const v = variants.get(h.slice(3));
      if (v) { move(v); window.scrollTo(0, 0); return; }
    } else if (h.startsWith('/f/')) {
      const list = byFamily.get(h.slice(3));
      if (list?.length) { location.replace(href(list[0])); return; }
    }
    home();
  }

  document.getElementById('prop-name').textContent = G.prop.name;
  document.getElementById('foot').innerHTML =
    `Built from the seed data on ${esc(G.builtAt)}. ` +
    `<a href="https://github.com/BrendanTipney/Flow-Net">Source and spec on GitHub</a>.`;
  window.addEventListener('hashchange', route);
  route();
})();
