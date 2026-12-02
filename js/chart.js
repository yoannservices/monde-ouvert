/* Carte marine : la carte du jeu (world.mapCanvas, 1024 px) redessinée à l'encre fine.
   Terre en sable très pâle, mer bleu-gris avec isobathes douces, côte lissée (champ flou puis seuil),
   routes en trait fin, noms de lieux en petites capitales. Même cadrage que la carte M. */
const SIZE = 8000, HALF = SIZE / 2; // comme js/world/terrain.js

const SEA = [196, 211, 221], LAND = [239, 233, 220], DEPTH = [122, 143, 162], INK = [27, 43, 75], ROAD = [86, 92, 104];
const LABELS = [['Ville', 0, -40], ['Aéroport', 1700, 640], ['Parc de cascades', 1255, 1180], ['Désert', 1900, -1000], ['Montagnes', 0, -2550], ['Col des Aigles', 0, -2010], ['Forêt', -2100, -500], ['Campagne', 300, 1500], ['Lac', -1250, 1620], ['Plage', 0, 2850], ['Île aux Palmiers', 2950, 2950], ['Îlot du Phare', -3450, 380]];
const cache = new Map();

// flou en boîte, séparable, sur une grille carrée N x N (tableau Float32Array)
function blur(f, N, r, passes) {
  let a = f, b = new Float32Array(N * N);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0, c = 0;
      for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < N) { s += a[y * N + xx]; c++; } }
      b[y * N + x] = s / c;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0, c = 0;
      for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < N) { s += b[yy * N + x]; c++; } }
      a[y * N + x] = s / c;
    }
  }
  return a;
}

export function chartFrom(src, S = 1024, opts = {}) {
  const key = S + (opts.labels ? 'L' : '');
  if (cache.has(key)) return cache.get(key);
  const G = src.width, N = 256, F = G / N; // grille de travail 256 x 256
  const sd = src.getContext ? src.getContext('2d') : null;
  const px = sd.getImageData(0, 0, G, G).data;
  // masques au pas de la source : eau, routes
  const water = new Uint8Array(G * G), road = new Uint8Array(G * G);
  for (let k = 0, i = 0; k < G * G; k++, i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    water[k] = b > r + 30 ? 1 : 0;
    road[k] = !water[k] && r >= 236 && g >= 222 && b <= 190 ? 1 : 0; // bande jaune centrale des routes
  }
  // terre au pas 256 (moyenne 4x4), puis flou : champ continu pour la côte
  const land = new Float32Array(N * N), deep = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0;
    for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) s += 1 - water[(y * F + j) * G + x * F + i];
    land[y * N + x] = s / (F * F);
    deep[y * N + x] = land[y * N + x];
  }
  const A = blur(land, N, 2, 2);   // côte : lissée
  const B = blur(deep, N, 6, 3);   // isobathes : très douces, en mer
  const base = document.createElement('canvas'); base.width = base.height = S;
  const bg = base.getContext('2d');
  const out = bg.createImageData(S, S), q = out.data;
  const sample = (f, x, y) => { // bilinéaire sur la grille 256
    const u = Math.min(N - 1.001, Math.max(0, (x + 0.5) / S * N - 0.5)), v = Math.min(N - 1.001, Math.max(0, (y + 0.5) / S * N - 0.5));
    const u0 = Math.floor(u), v0 = Math.floor(v), du = u - u0, dv = v - v0, k = v0 * N + u0;
    return (f[k] * (1 - du) + f[k + 1] * du) * (1 - dv) + (f[k + N] * (1 - du) + f[k + N + 1] * du) * dv;
  };
  const mixIn = (i, c, a) => { q[i] = q[i] * (1 - a) + c[0] * a; q[i + 1] = q[i + 1] * (1 - a) + c[1] * a; q[i + 2] = q[i + 2] * (1 - a) + c[2] * a; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, a = sample(A, x, y), d = sample(B, x, y);
    const isLand = a >= 0.5;
    q[i] = isLand ? LAND[0] : SEA[0]; q[i + 1] = isLand ? LAND[1] : SEA[1]; q[i + 2] = isLand ? LAND[2] : SEA[2]; q[i + 3] = 255;
    // isobathes en mer, côte en trait fin (antialiasé)
    if (!isLand) for (const lev of [0.1, 0.24]) { const w = Math.abs(d - lev); if (w < 0.012) mixIn(i, DEPTH, 0.8 * (1 - w / 0.012)); }
    const wc = Math.abs(a - 0.5); if (wc < 0.03) mixIn(i, INK, 0.9 * (1 - wc / 0.03));
  }
  bg.putImageData(out, 0, 0);
  // routes : pixels de la source ramenés au pas du rendu, trait fin régulier
  const sx = S / G;
  bg.fillStyle = `rgba(${ROAD[0]},${ROAD[1]},${ROAD[2]},.8)`;
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (road[y * G + x]) bg.fillRect(x * sx, y * sx, Math.max(1, sx), Math.max(1, sx));
  if (opts.labels) {
    bg.fillStyle = `rgb(${INK.join(',')})`; bg.textAlign = 'center'; bg.textBaseline = 'middle';
    bg.font = '600 12px "Source Sans 3", Arial, sans-serif';
    if ('letterSpacing' in bg) bg.letterSpacing = '1.5px';
    for (const [n, lx, lz] of LABELS) bg.fillText(n.toUpperCase(), (lx + HALF) / SIZE * S, (lz + HALF) / SIZE * S);
    if ('letterSpacing' in bg) bg.letterSpacing = '0px';
  }
  cache.set(key, base);
  return base;
}
