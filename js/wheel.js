/* Roue de sélection des véhicules : disque de papier à fenêtres découpées.
   Maintenir Tab : le disque tourne à l'ouverture. Survoler une catégorie fait apparaître
   ses véhicules en cartes de papier autour ; relâcher Tab (ou cliquer) prend le véhicule survolé. */
const ICONS = {
  car: '<path d="M6 30l5-11c1-2 3-3 5-3h20c2 0 4 1 5 3l5 11h3c1 0 2 1 2 2v7c0 1-1 2-2 2h-3a6 6 0 0 1-12 0H22a6 6 0 0 1-12 0H6c-1 0-2-1-2-2v-7c0-1 1-2 2-2zm9-1h28l-4-8c0-1-1-1-2-1H19c-1 0-2 0-2 1z"/>',
  bike: '<path d="M13 40a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm0-4a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm38 4a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm0-4a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM13 32l9-12h12l6-6h8l-3 4h-3l-5 6 8 8h-4l-7-7-8 7H22l5-8h-4z"/>',
  heli: '<path d="M8 10h48v3H34v4h3c7 0 12 5 13 10l1 6c0 2-1 3-3 3H24c-3 0-5-2-6-4l-1-2H6l-2-6h12l2-3c2-3 6-4 10-4h3v-4H8zm22 10c-3 0-5 2-5 5v3h12v-8zM20 42h30v3H20z"/>',
  plane: '<path d="M30 6c2 0 3 2 3 5v12l21 11v5l-21-6v11l7 5v4l-10-3-10 3v-4l7-5V33l-21 6v-5l21-11V11c0-3 1-5 3-5z"/>',
  drone: '<path d="M10 14a6 6 0 1 1 0 .1zM54 14a6 6 0 1 1 0 .1zM10 50a6 6 0 1 1 0 .1zM54 50a6 6 0 1 1 0 .1zM14 18l12 10h12l12-10 2 2-11 10v4l11 10-2 2-12-10H26L14 46l-2-2 11-10v-4L12 20z"/>',
};

export function createWheel(cats, onPick) {
  const el = document.getElementById('wheel'), svg = el.querySelector('svg'), center = el.querySelector('.wcenter'), cards = el.querySelector('.wcards');
  const N = cats.length, segA = Math.PI * 2 / N;
  let open = false, hoverCat = -1, hoverVeh = -1, current = null, R_IN = 90, R_OUT = 220, cx = 0, cy = 0;
  const lastPick = cats.map(() => 0);
  let mx = innerWidth / 2, my = innerHeight / 2;

  function layout() {
    const W = innerWidth, H = innerHeight, s = Math.min(W, H);
    R_OUT = Math.max(150, Math.min(230, s * 0.28)); R_IN = R_OUT * 0.5;
    cx = W / 2; cy = H / 2;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const p = (r, a) => `${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r}`;
    const sector = (r0, r1, a0, a1) => `M${p(r0, a0)} L${p(r1, a0)} A${r1} ${r1} 0 0 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
    let holes = '', disc = '', wins = '';
    cats.forEach((c, i) => {
      const a0 = -Math.PI / 2 - segA / 2 + i * segA + 0.03, a1 = a0 + segA - 0.06;
      disc += `<path class="seg" data-i="${i}" d="${sector(R_IN, R_OUT, a0, a1)}"/>`;
      // fenêtre découpée : trou dans le disque, papier clair dessous, silhouette en aplat
      const w0 = a0 + 0.08, w1 = a1 - 0.08, r0 = R_IN + 12, r1 = R_OUT - 14, wd = sector(r0, r1, w0, w1);
      holes += `<path d="${wd}" fill="#000"/>`;
      const am = (w0 + w1) / 2, rm = (r0 + r1) / 2, ix = cx + Math.cos(am) * rm, iy = cy + Math.sin(am) * rm, sc = R_OUT / 240;
      wins += `<path class="win" data-i="${i}" d="${wd}"/>`;
      wins += `<g class="ico" data-i="${i}" transform="translate(${ix - 26 * sc} ${iy - 40 * sc}) scale(${0.8 * sc})">${ICONS[c.icon]}</g>`;
      wins += `<text class="lbl" data-i="${i}" x="${ix}" y="${iy + 30 * sc}" text-anchor="middle">${c.name}</text>`;
    });
    svg.innerHTML = `<defs>
        <mask id="wdm" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${holes}</mask>
      </defs>
      <circle cx="${cx}" cy="${cy}" r="${R_OUT + 18}" fill="#0f1826" stroke="#4a5d75" stroke-width="1"/>
      <g id="wdisc"><g mask="url(#wdm)">${disc}</g>${wins}</g>`;
  }
  function vehAngles(ci) {
    const n = cats[ci].items.length, am = -Math.PI / 2 + ci * segA, step = Math.min(0.36, (segA * 1.6) / Math.max(1, n));
    return cats[ci].items.map((_, k) => am + (k - (n - 1) / 2) * step);
  }
  // cartes en rangée au-dessus du disque, espacées : jamais l'une sur l'autre
  const cardY = () => Math.max(80, cy - R_OUT - 80);
  const cardGap = n => Math.min(176, (innerWidth - 32) / Math.max(1, n));
  function renderCards() {
    cards.innerHTML = '';
    if (hoverCat < 0) return;
    const n = cats[hoverCat].items.length, gap = cardGap(n);
    cats[hoverCat].items.forEach((v, k) => {
      const d = document.createElement('button');
      d.className = 'wcard' + (k === hoverVeh ? ' on' : '') + (current === v.id ? ' cur' : '');
      d.style.left = (cx + (k - (n - 1) / 2) * gap) + 'px'; d.style.top = cardY() + 'px';
      d.style.animationDelay = (k * 40) + 'ms';
      d.innerHTML = `${v.thumb ? `<img src="${v.thumb}" alt="">` : '<i></i>'}<span>${v.name}</span>`;      d.addEventListener('pointerenter', () => { hoverVeh = k; lastPick[hoverCat] = k; refresh(false); });
      d.addEventListener('click', e => { e.stopPropagation(); hoverVeh = k; close(true); });
      cards.appendChild(d);
    });
  }
  function refresh(rebuild = true) {
    svg.querySelectorAll('.seg,.win,.ico,.lbl').forEach(n => n.classList.toggle('on', +n.dataset.i === hoverCat));
    if (rebuild) renderCards();
    else cards.querySelectorAll('.wcard').forEach((c, k) => c.classList.toggle('on', k === hoverVeh));
    const v = hoverCat >= 0 ? cats[hoverCat].items[hoverVeh >= 0 ? hoverVeh : lastPick[hoverCat]] : null;
    center.innerHTML = v ? `<b>${v.name}</b><small>${v.desc}</small>${current === v.id ? '<em>Véhicule actuel</em>' : ''}` : '<b>Véhicules</b><small>Survole une catégorie</small>';
  }
  function track(x, y) {
    mx = x; my = y;
    if (!open) return;
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d < R_IN * 0.55) return;
    const a = Math.atan2(dy, dx);
    if (d < R_OUT + 10) {
      let i = Math.round((a + Math.PI / 2) / segA); i = ((i % N) + N) % N;
      if (i !== hoverCat) { hoverCat = i; hoverVeh = -1; refresh(true); }
    } else if (hoverCat >= 0 && y < cardY() + 70) {
      const n = cats[hoverCat].items.length, gap = cardGap(n);
      const k = Math.round((x - cx) / gap + (n - 1) / 2);
      if (k >= 0 && k < n && Math.abs(x - (cx + (k - (n - 1) / 2) * gap)) < gap / 2 && k !== hoverVeh) { hoverVeh = k; lastPick[hoverCat] = k; refresh(false); }
    }
  }
  function show() {
    if (open) return;
    open = true; layout(); el.classList.add('on');
    const ci = cats.findIndex(c => c.items.some(v => v.id === current));
    hoverCat = ci; hoverVeh = ci >= 0 ? cats[ci].items.findIndex(v => v.id === current) : -1;
    if (ci >= 0) lastPick[ci] = hoverVeh;
    refresh(true);
  }
  function close(confirm) {
    if (!open) return;
    open = false; el.classList.remove('on');
    if (confirm && hoverCat >= 0) {
      const v = cats[hoverCat].items[hoverVeh >= 0 ? hoverVeh : lastPick[hoverCat]];
      if (v && v.id !== current) onPick(v.id);
    }
    cards.innerHTML = '';
  }
  addEventListener('pointermove', e => track(e.clientX, e.clientY));
  addEventListener('resize', () => { if (open) { layout(); refresh(true); } });
  el.addEventListener('click', e => { if (e.target.closest('.seg,.win')) close(true); });
  el.addEventListener('wheel', e => {
    if (!open || hoverCat < 0) return;
    const n = cats[hoverCat].items.length, cur = hoverVeh >= 0 ? hoverVeh : lastPick[hoverCat];
    hoverVeh = (cur + (e.deltaY > 0 ? 1 : -1) + n) % n; lastPick[hoverCat] = hoverVeh; refresh(false);
  }, { passive: true });
  return {
    show, close, get isOpen() { return open; },
    setCurrent(id) { current = id; },
    setThumb(id, url) { for (const c of cats) for (const v of c.items) if (v.id === id) v.thumb = url; },
  };
}
