/* Menu : cartouche de carte marine (accueil ou pause). Réglages partagés avec assets/quality.js (Q, save, événement gamesettings). */
import { Q, save } from '../../../assets/quality.js';
import { chartFrom } from './chart.js';

const $ = id => document.getElementById(id);
const PAGES = { home: 'p-home', set: 'p-set', keys: 'p-keys' };
const TEXT = {
  home: { kicker: 'Carte de l’île', title: 'Cap Libre', lead: 'Une île de 8 km : ville, aéroport, campagne et lac, forêt, désert, montagnes et une île reliée par un pont. Voitures, motos, trottinettes, hélicoptères, avions et drone.', go: 'Jouer' },
  pause: { kicker: 'Pause', title: 'Pause', lead: 'Le jeu est suspendu. Tu peux régler l’image ou revoir les commandes avant de repartir.', go: 'Continuer la route' },
};

export function initMenu({ onSound, soundOn, map }) {
  const menu = $('menu');

  // fond d'accueil : la carte du jeu en trait fin (même tracé que la carte M)
  const chartCanvas = $('chart');
  if (chartCanvas && map) {
    const src = chartFrom(map, 1024, { labels: true });
    chartCanvas.width = src.width; chartCanvas.height = src.height;
    chartCanvas.getContext('2d').drawImage(src, 0, 0);
  }

  function goto(name) {
    for (const [k, id] of Object.entries(PAGES)) $(id).hidden = k !== name;
    const first = document.querySelector(`#${PAGES[name]} button, #${PAGES[name]} input`);
    if (first && document.activeElement && menu.contains(document.activeElement)) first.focus({ preventScroll: true });
  }
  document.querySelectorAll('#menu [data-goto]').forEach(b => b.addEventListener('click', () => goto(b.dataset.goto)));

  // réglages : valeurs courantes puis écriture dans Q (partagé avec les autres jeux)
  const current = { 'q-mode': Q.mode, 'q-shadows': +Q.shadows, 'q-dist': Q.dist, 'q-small': +Q.small, 'q-fps': +Q.fps30, 'q-sound': soundOn() ? 1 : 0 };
  for (const [name, val] of Object.entries(current)) {
    const r = document.querySelector(`input[name="${name}"][value="${val}"]`);
    if (r) r.checked = true;
  }
  document.querySelectorAll('#menu .pick input').forEach(inp => inp.addEventListener('change', () => {
    const v = inp.value;
    if (inp.name === 'q-sound') return onSound(v === '1');
    if (inp.name === 'q-mode') Q.mode = v;
    if (inp.name === 'q-shadows') Q.shadows = v === '1';
    if (inp.name === 'q-dist') Q.dist = v;
    if (inp.name === 'q-small') Q.small = v === '1';
    if (inp.name === 'q-fps') Q.fps30 = v === '1';
    save();
    dispatchEvent(new CustomEvent('gamesettings', { detail: { ...Q } }));
  }));

  // accueil (titre, bouton de départ) ou pause (« Continuer la route » : aucun bouton ne commence par « Reprendre »)
  function setMode(paused) {
    const t = TEXT[paused ? 'pause' : 'home'];
    menu.classList.toggle('pause', paused);
    $('book-kicker').textContent = t.kicker;
    $('book-title').textContent = t.title;
    $('book-lead').textContent = t.lead;
    $('go').textContent = t.go;
    document.querySelector('#p-home .wheelhint').hidden = paused;
    goto('home');
  }
  setMode(false);
  return { setMode, goto };
}
