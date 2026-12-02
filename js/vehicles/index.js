/* Liste des véhicules, rangés par catégorie pour la roue de sélection */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRK } from '../models/rk.js';
import { buildRoadster } from '../models/roadster.js';
import { createExtraModels } from '../models/extra.js';
import { createMotoModel } from '../models/moto.js';
import { createKukirinModel } from '../models/kukirin.js';
import { createFreestyleModel } from '../models/freestyle.js';
import { createAircraftModels } from '../models/avions.js';
import { createCockpitKit } from '../models/cockpit.js';
import { Car } from './cars.js';
import { FlyCar } from './flycar.js';
import { Tesla } from './tesla.js';
import { Moto, Kukirin, Freestyle } from './bikes.js';
import { Heli } from './helis.js';
import { Plane } from './planes.js';
import { Drone } from './drone.js';

export const CATS = [
  { id: 'car', name: 'Voitures', icon: 'car', items: [
    { id: 'tesla', name: 'Tesla Roadster', desc: 'Roule sur les murs et les plafonds, propulseurs, boost et tonneaux.' },
    { id: 'super', name: 'Supercar V12', desc: '850 ch, 345 km/h, grip énorme. Frein à main pour drifter.' },
    { id: 'flycar', name: 'Voiture volante', desc: 'Style « Let There Be Flight » : O pour voler, 3 modes (Hover & Fly, Drone, Vol).' },
    { id: 'drift', name: 'Voiture de drift', desc: 'Propulsion survireuse de Face B : gaz et contre-braquage.' },
    { id: 'f1', name: 'Formule 1', desc: "Monoplace de Point de Corde : appui énorme, 340 km/h, freinage monstrueux." },
  ] },
  { id: 'bike', name: 'Deux-roues', icon: 'bike', items: [
    { id: 'moto', name: 'Ducati Panigale V4 R', desc: 'Superbike de 240 ch de Route des Cols, boîte automatique.' },
    { id: 'kukirin', name: 'Kukirin G6', desc: 'Trottinette électrique de 120 km/h : dérapages et wheelies.' },
    { id: 'freestyle', name: 'Trottinette freestyle', desc: 'Sauts, flips, tailwhips, barspins et grabs.' },
  ] },
  { id: 'heli', name: 'Hélicoptères', icon: 'heli', items: [
    { id: 'heli_small', name: 'Colibri (2 places)', desc: 'Petit hélicoptère léger et vif, bulle vitrée.' },
    { id: 'heli_big', name: 'Atlas (transport)', desc: 'Gros porteur : 2 pilotes et 12 places à l\'arrière.' },
  ] },
  { id: 'plane', name: 'Avions', icon: 'plane', items: [
    { id: 'f35', name: 'F-35B', desc: 'Chasseur à décollage vertical, post-combustion, Mach 1,6.' },
    { id: 'pv40', name: 'PV-40', desc: 'VTOL privé à aile basculante et 4 turbopropulseurs.' },
  ] },
  { id: 'drone', name: 'Drones', icon: 'drone', items: [
    { id: 'drone', name: 'Drone FPV 5"', desc: 'Freestyle 6S de Signal Faible : vue caméra, mode Angle ou Acro.' },
  ] },
];

/* Fusionne, dans chaque groupe, les pièces fixes qui partagent un matériau : beaucoup moins d'appels de dessin.
   Les groupes (roues, rotors, portes, pilote…) restent animables ; les pièces transparentes,
   à ordre de rendu particulier ou marquées userData.keep ne sont pas touchées. */
function optimizeModel(root) {
  const groups = [];
  root.traverse(o => { if (o.children.length) groups.push(o); });
  for (const g of groups) {
    const buckets = new Map();
    for (const c of g.children) {
      if (!c.isMesh || c.isInstancedMesh || c.children.length || c.userData.keep || c.renderOrder !== 0 || Array.isArray(c.material) || c.material.transparent || !c.visible) continue;
      if (!c.geometry.attributes.normal) continue;
      const k = c.material.uuid; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(c);
    }
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const geos = list.map(m => {
        m.updateMatrix();
        const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', src.attributes.position.clone());
        out.setAttribute('normal', src.attributes.normal.clone());
        out.setAttribute('uv', src.attributes.uv ? src.attributes.uv.clone() : new THREE.Float32BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
        out.applyMatrix4(m.matrix);
        if (m.matrix.determinant() < 0) { const p = out.attributes.position.array, n = out.attributes.normal.array, u = out.attributes.uv.array; for (let i = 0; i < p.length; i += 9) for (const [arr, w] of [[p, 3], [n, 3]]) for (let k = 0; k < w; k++) { const t = arr[i + 3 + k]; arr[i + 3 + k] = arr[i + 6 + k]; arr[i + 6 + k] = t; } for (let i = 0; i < u.length; i += 6) for (let k = 0; k < 2; k++) { const t = u[i + 2 + k]; u[i + 2 + k] = u[i + 4 + k]; u[i + 4 + k] = t; } }
        return out;
      });
      const merged = new THREE.Mesh(mergeGeometries(geos), list[0].material);
      merged.castShadow = list.some(m => m.castShadow); merged.receiveShadow = list.some(m => m.receiveShadow);
      for (const m of list) g.remove(m);
      g.add(merged);
    }
  }
}

/* Vrais modèles (Sketchfab, CC-BY, auteurs dans README) à la place des modèles procéduraux (supprimés au chargement). Avant du jeu = -Z.
   len : longueur (m) ; yaw : tourne les modèles dont l'avant regarde +Z ; keep : objets à garder visibles (pilote) ; parent : où ajouter le modèle. */
const PI = Math.PI;
const REAL = {
  tesla: { file: 'tesla-roadster', len: 4.3, cams: { Cockpit: [-0.36, 0.97, 0.1] } },
  super: { file: 'ferrari-458', len: 4.5, yaw: PI, cams: { Cockpit: [-0.38, 1.0, 0.25] } },
  drift: { file: 'rally-subaru-impreza', len: 4.35, yaw: PI, cams: { Cockpit: [0, 1.12, -0.7, 'Capot'] } }, // modèle sans habitacle (vitres peintes) : vue capot
  f1: { file: 'f1-lp830', len: 5.7, yaw: PI },
  f35: { file: 'f35', len: 15.5, yaw: PI, axes: true, y: 0.9, cams: { Cockpit: [0, 3.88, -3.6] } },
  pv40: { file: 'v22-osprey-tilt', len: 33, axes: true, y: 1.5, cams: { Cockpit: [0, 4.4, -12.2, 'Nez'] } }, // modèle sans habitacle : vue au-dessus du nez
  drone: { file: 'fpv-drone', len: 0.6, y: -0.15 },
  heli_small: { file: 'mh6-little-bird', len: 9.9, yaw: PI, rotors: { main: /^helicopter\.?001/, tail: /^helicopter\.?002/, k: Math.SQRT1_2 }, cams: { Cockpit: [0.33, 1.75, -1.45], 'Place passager': [-0.33, 1.75, -1.45] }, keep: (v) => [v.m.main.rot, v.m.main.disc, v.m.tail.rot, v.m.tail.disc], parent: (v) => v.m.body },
  heli_big: { file: 'bell-huey', len: 17.4, yaw: PI, glass: 'Glass', rotors: { main: /^Top_Rotor/, tail: /^Back_Rotor/ }, cams: { Cockpit: [0.55, 2.08, -3.3], 'Cabine (places arrière)': [0.45, 1.85, 0.2] },
    // habillage intérieur livré noir pur (0x000000) : gris vert kaki pour lire le cockpit et la cabine
    after: (v, wrap) => wrap.traverse((o) => { if (o.isMesh && o.material.name === 'Huey_inside_material') o.material.color.set(0x5a6152); }), keep: (v) => [v.m.main.rot, v.m.main.disc, v.m.tail.rot, v.m.tail.disc], parent: (v) => v.m.body },
  moto: { file: 'yamaha-r1', len: 2.05, yaw: PI, keep: (v) => [v.m.rider], parent: (v) => v.m.inner },
  kukirin: { file: 'tier-scooter', len: 1.3, yaw: PI, y: -0.23, rider: [-0.06, -0.9], keep: (v) => [v.m.userData.rider, v.m.userData.displayMesh], parent: (v) => v.m.userData.tilt, after: seatScooter },
};

/* Kukirin : compteur posé sur l'écran du vrai guidon et vue pilote au-dessus de la tête (les cotes de l'ancien modèle procédural mettaient l'un et l'autre devant le guidon) */
function seatScooter(v, wrap) {
  const root = v.root, ud = v.m.userData; root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), p = new THREE.Vector3(), pts = []; let top = -9;
  wrap.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 2) { p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (Math.abs(p.x) < 0.05) { pts.push(p.y, p.z); if (p.y > top) top = p.y; } } });
  let zs = 0, n = 0; for (let i = 0; i < pts.length; i += 2) if (pts[i] > top - 0.03) { zs += pts[i + 1]; n++; }
  if (!n) return; const zc = zs / n, d = ud.displayMesh;
  if (d) { d.position.copy(d.parent.worldToLocal(p.set(0, top - 0.008, zc).applyMatrix4(root.matrixWorld))); d.scale.setScalar(0.55); }
  const c = v.cams.find((c) => c.type === 'attach'); if (c) { c.off.set(0, 1.8, zc + 0.38); c.tilt = -0.5; }
}

/* Hélicos : rotors du .glb masqués ; les rotors animés du jeu sont posés sur leurs moyeux et mis à leur rayon.
   k : 0,707 quand le rotor du .glb est un carré texturé (le disque est inscrit dans le carré). */
function seatRotors(v, wrap, rs) {
  const body = v.m.body; body.updateMatrixWorld(true);
  const inv = body.matrixWorld.clone().invert(), p = new THREE.Vector3();
  for (const key of ['main', 'tail']) {
    const pts = [], box = new THREE.Box3();
    wrap.traverse((o) => { if (!o.isMesh || !rs[key].test(o.name)) return; o.visible = false; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { pts.push(p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv).clone()); box.expandByPoint(p); } });
    if (!pts.length) continue;
    const c = box.getCenter(new THREE.Vector3()); let R = 0;
    for (const q of pts) R = Math.max(R, key === 'main' ? Math.hypot(q.x - c.x, q.z - c.z) : Math.hypot(q.y - c.y, q.z - c.z));
    const rt = v.m[key], hub = key === 'main' ? rt.rot.parent : rt.rot.parent.parent; // queue : le rotor est dans un groupe tourné de 90° sous le moyeu
    if (key === 'main') c.y = box.max.y;
    hub.position.copy(c);
    const sc = R * (rs.k || 1) / rt.disc.geometry.parameters.radius; rt.rot.scale.setScalar(sc); rt.disc.scale.setScalar(sc);
  }
}

/* Articulations des avions en un bloc : voir AIRCRAFT_RIGS dans assets/glb.js (train, tuyère). v.gear et v.nozR sont animés par planes.js. */
export const RIGS = {
  f35: (m, wrap, v) => Object.assign(v, m.AIRCRAFT_RIGS.f35(wrap)),
  pv40: (m, wrap, v) => Object.assign(v, m.AIRCRAFT_RIGS.pv40(wrap)),
};
function realize(v, id) {
  const r = REAL[id]; if (!r) return;
  import('../../../../assets/glb.js').then(async (m) => {
    const f = m.fitGLB(await m.loadGLB(new URL(`../../../../assets/models/${r.file}.glb`, import.meta.url).href), r.len, r.yaw || 0, !!r.axes);
    const wrap = new THREE.Group(); wrap.add(f); (RIGS[id] || (() => {}))(m, wrap, v); wrap.position.y = r.y || 0;
    if (r.rider) { const rd = v.m.userData.rider; rd.position.y += r.rider[0]; rd.position.z += r.rider[1]; } // pilote calé sur le plateau et le guidon du vrai modèle
    m.purge(v.root, r.keep ? r.keep(v) : []); (r.parent ? r.parent(v) : v.root).add(wrap);
    if (r.after) r.after(v, wrap);
    if (r.rotors) seatRotors(v, wrap, r.rotors);
    // caméras intérieures recalées sur le vrai modèle : [x, y, z, nouveau nom]
    if (r.cams) for (const c of v.cams) { const o = r.cams[c.name]; if (o) { c.off.set(o[0], o[1], o[2]); if (o[3]) c.name = o[3]; } }
    // vitrage livré opaque (textures absentes du .glb) : rendu transparent pour voir dehors depuis la cabine
    if (r.glass) wrap.traverse((o) => { if (o.isMesh) for (const mt of [].concat(o.material)) if (mt.name === r.glass) { Object.assign(mt, { transparent: true, opacity: 0.2, depthWrite: false, needsUpdate: true }).color.set(0x9fb8c8); } });
    if (id === 'pv40') { v.nac = []; wrap.traverse((o) => { if (/^nacelle_/.test(o.name)) v.nac.push({ n: o, r: o.children.find((c) => /^rotor_/.test(c.name)), dir: o.name.endsWith('L') ? 1 : -1 }); }); }
  }).catch((e) => console.warn('Modèle réel non chargé', id, e));
}

export function createRoster(ctx, renderer) {
  const RK = createRK(THREE);
  RK.setEnv(renderer, { city: 0.6, hills: 1.2, sunU: 0.3, sunV: 0.25 });
  const X = createExtraModels(THREE, RK), K = createCockpitKit(THREE);
  // habitacle d'un modèle : instruments redessinés par main.js quand la caméra est en vue intérieure
  const fit = (m, ck) => { m.root.userData.cockpit = ck; return m; };
  let moto = null, kuk = null, rider = null, air = null;
  const makers = {
    tesla: () => new Tesla(ctx, buildRoadster(THREE)),
    super: () => { const m = X.buildSupercar(); return new Car(ctx, 'super', fit(m, K.carInterior(m.body || m.root, m.cockpit))); },
    flycar: () => { const m = X.buildFlyingCar(); return new FlyCar(ctx, fit(m, K.carInterior(m.body || m.root, m.cockpit))); },
    f1: () => { const m = X.buildSupercar(); m.cockpit = new THREE.Vector3(0, 0.95, 0.1); return new Car(ctx, 'f1', fit(m, K.carInterior(m.body || m.root, m.cockpit))); },
    drift: () => { const m = X.buildDriftCar(); return new Car(ctx, 'drift', fit(m, K.carInterior(m.body || m.root, m.cockpit))); },
    moto: () => new Moto(ctx, moto || (moto = createMotoModel(THREE, RK)), 1),
    kukirin: () => new Kukirin(ctx, kuk || (kuk = createKukirinModel(THREE, RK))),
    freestyle: () => new Freestyle(ctx, rider || (rider = createFreestyleModel(THREE))),
    heli_small: () => { const m = X.buildHeliSmall(); return new Heli(ctx, 'small', fit(m, K.heliInterior(m.body || m.root, m.cockpit, { width: 1.1 }))); },
    heli_big: () => { const m = X.buildHeliBig(); return new Heli(ctx, 'big', fit(m, K.heliInterior(m.body || m.root, m.cockpit, { width: 1.8 }))); },
    f35: () => { const m = (air || (air = createAircraftModels(THREE, RK))).buildF35(); return new Plane(ctx, 'f35', fit(m, K.planeInterior(m.root, new THREE.Vector3(0, 1.03, -2.48), { width: 0.95 }))); },
    pv40: () => { const m = (air || (air = createAircraftModels(THREE, RK))).buildPV40(); return new Plane(ctx, 'pv40', fit(m, K.planeInterior(m.root, new THREE.Vector3(-0.62, 1.12, -13.6), { width: 1.3, screenW: 0.3 }))); },
    drone: () => new Drone(ctx, X.buildDrone()),
  };
  const cache = {}, info = {};
  for (const c of CATS) for (const it of c.items) info[it.id] = { ...it, cat: c.id, catName: c.name };
  return {
    RK, info,
    ids: Object.keys(makers).filter(id => info[id]),
    get(id) {
      if (!cache[id]) { const v = makers[id](); optimizeModel(v.root); realize(v, id); v.id = id; v.name = info[id].name; v.cat = info[id].cat; cache[id] = v; }
      return cache[id];
    },
  };
}
