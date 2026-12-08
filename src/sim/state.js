import {
  BIOMES,
  CAP,
  CONQUEST_SPECIES,
  PLACE_A,
  PLACE_B,
  RES,
  SEASONS,
  SPECIES,
  SPECIES_BY_ID,
  SYLLABLES,
  TRAITS,
} from '../config/content.js';
import { createRng } from '../core/rng.js';
import { clamp } from '../core/util.js';
import { isWaterBiome, paintBrush, refreshArea } from '../world/terrain.js';

const CELL = 8;
const EATS = SPECIES.map((s) => (s.eats || []).map((id) => SPECIES_BY_ID[id]?.index).filter((n) => n != null));

const A = {
  wander: 0,
  feed: 1,
  hunt: 2,
  flee: 3,
  rest: 4,
  work: 5,
};

function makeName(rng) {
  const n = 2 + rng.int(2);
  let s = '';
  for (let i = 0; i < n; i++) s += SYLLABLES[rng.int(SYLLABLES.length)];
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function placeName(rng) {
  return rng.pick(PLACE_A) + rng.pick(PLACE_B);
}

const MOD_KEYS = ['flee', 'atk', 'faith', 'work', 'hunger', 'speed', 'sight', 'hunt', 'breed', 'rest', 'roam', 'night', 'eat', 'leash', 'life', 'size', 'hp', 'fire', 'regen'];
const scratchMods = Object.create(null);
const scratchModsB = Object.create(null);
for (const k of MOD_KEYS) {
  scratchMods[k] = 0;
  scratchModsB[k] = 0;
}

function traitMods(t0, t1, t2, out = scratchMods) {
  for (let i = 0; i < MOD_KEYS.length; i++) out[MOD_KEYS[i]] = 0;
  const a = t0 >= 0 && t0 < TRAITS.length ? TRAITS[t0] : null;
  const b = t1 >= 0 && t1 < TRAITS.length ? TRAITS[t1] : null;
  const c = t2 >= 0 && t2 < TRAITS.length ? TRAITS[t2] : null;
  for (let i = 0; i < MOD_KEYS.length; i++) {
    const k = MOD_KEYS[i];
    let v = 0;
    if (a && a[k]) v += a[k];
    if (b && b[k]) v += b[k];
    if (c && c[k]) v += c[k];
    out[k] = v;
  }
  return out;
}

export function createState(world, opts, saved) {
  const rng = createRng((opts.seed ^ 0x51ed) >>> 0 || 1);
  const creatures = {
    alive: new Uint8Array(CAP),
    x: new Float32Array(CAP),
    y: new Float32Array(CAP),
    px: new Float32Array(CAP),
    py: new Float32Array(CAP),
    tx: new Float32Array(CAP),
    ty: new Float32Array(CAP),
    hp: new Float32Array(CAP),
    hpMax: new Float32Array(CAP),
    hunger: new Float32Array(CAP),
    energy: new Float32Array(CAP),
    age: new Float32Array(CAP),
    species: new Uint8Array(CAP),
    action: new Uint8Array(CAP),
    poseT: new Float32Array(CAP),
    swing: new Float32Array(CAP),
    dir: new Int8Array(CAP),
    t0: new Int8Array(CAP),
    t1: new Int8Array(CAP),
    t2: new Int8Array(CAP),
    kills: new Uint16Array(CAP),
    target: new Int16Array(CAP),
    civ: new Int8Array(CAP),
    order: new Uint8Array(CAP),
    ox: new Float32Array(CAP),
    oy: new Float32Array(CAP),
    buff: new Float32Array(CAP),
    haste: new Float32Array(CAP),
    flash: new Float32Array(CAP),
    deadT: new Float32Array(CAP),
    mateCd: new Float32Array(CAP),
    atkCd: new Float32Array(CAP),
    parentA: new Int16Array(CAP),
    parentB: new Int16Array(CAP),
    friend: new Int16Array(CAP),
    rival: new Int16Array(CAP),
    gender: new Uint8Array(CAP),
    names: new Array(CAP).fill(''),
    kinM: new Array(CAP).fill(''),
    kinF: new Array(CAP).fill(''),
  };
  creatures.target.fill(-1);
  creatures.parentA.fill(-1);
  creatures.parentB.fill(-1);
  creatures.friend.fill(-1);
  creatures.rival.fill(-1);
  creatures.civ.fill(-1);
  creatures.t0.fill(-1);
  creatures.t1.fill(-1);
  creatures.t2.fill(-1);

  const cellsX = Math.ceil(world.w / CELL);
  const cellsY = Math.ceil(world.h / CELL);
  const state = {
    world,
    creatures,
    rng,
    mode: opts.mode || 'god',
    preview: !!opts.preview,
    simTime: saved ? 0 : 22,
    year: 1,
    season: 0,
    day: 0.35,
    light: 1,
    will: 86,
    willMax: 100,
    weather: 'clear',
    weatherT: 0,
    godless: false,
    settlements: [],
    chronicle: [],
    chronicleDirty: false,
    counts: new Uint16Array(SPECIES.length),
    ever: new Uint8Array(SPECIES.length),
    extinct: new Uint8Array(SPECIES.length),
    hi: 0,
    tick: 0,
    nextPrayer: 36,
    prayer: null,
    selected: [],
    followId: -1,
    over: null,
    aiAcc: 0,
    fogAcc: 0,
    ecoRow: 0,
    fires: [],
    hard: opts.difficulty === 'hard',
    playerSpecies: opts.species || 'human',
    fx: Array.from({ length: 96 }, () => ({ type: '', x: 0, y: 0, life: 0, extra: 0, n: 0 })),
    fxN: 0,
    flags: { blood: false, numbers: true },
    hash: { head: new Int32Array(cellsX * cellsY), next: new Int32Array(CAP), cellsX, cellsY },
    speciesCap: SPECIES.map((s) => Math.max(s.cap, Math.round(s.cap * (world.w / 160)))),
  };

  if (saved) restore(state, saved);
  else if (opts.mode === 'conquest') seedConquest(state, opts);
  else seedGod(state);

  recount(state);
  if (state.mode === 'conquest') {
    updateFog(state, true);
  }
  pairBonds(state);
  rebuildHash(state);
  syncClock(state);
  return state;
}

function restore(state, saved) {
  state.simTime = saved.simTime || 0;
  state.will = saved.will ?? 80;
  state.weather = saved.weather || 'clear';
  state.weatherT = saved.weatherT || 0;
  state.chronicle = saved.chronicle || [];
  state.settlements = saved.settlements || [];
  state.playerSpecies = saved.playerSpecies || state.playerSpecies;
  if (saved.hard != null) state.hard = !!saved.hard;
  state.nextPrayer = saved.nextPrayer ?? 40;
  const pack = saved.creatures || [];
  for (const c of pack) {
    const id = alloc(state);
    if (id < 0) break;
    const cr = state.creatures;
    cr.species[id] = c.species;
    cr.x[id] = c.x;
    cr.y[id] = c.y;
    cr.px[id] = c.x;
    cr.py[id] = c.y;
    cr.tx[id] = c.x;
    cr.ty[id] = c.y;
    cr.hp[id] = c.hp;
    cr.hpMax[id] = c.hpMax;
    cr.hunger[id] = c.hunger;
    cr.energy[id] = c.energy ?? 0.7;
    cr.age[id] = c.age;
    cr.t0[id] = c.t0 ?? -1;
    cr.t1[id] = c.t1 ?? -1;
    cr.t2[id] = c.t2 ?? -1;
    cr.kills[id] = c.kills || 0;
    cr.civ[id] = c.civ ?? -1;
    cr.gender[id] = c.gender || 0;
    cr.names[id] = c.name || 'Wanderer';
    cr.dir[id] = 1;
    cr.alive[id] = 1;
  }
  if (saved.fog && state.world.fog && saved.fog.length === state.world.fog.length) {
    state.world.fog.set(saved.fog);
  }
}

function seedGod(state) {
  const site = state.world.sites[0] || { x: (state.world.w / 2) | 0, y: (state.world.h / 2) | 0 };
  const st = makeSettlement(state, site.x, site.y, 'mortal', 'human', 0);
  st.faith = 58;
  st.fear = 12;
  st.food = 70;
  st.wood = 30;
  const scale = state.world.w / 128;
  const herds = [
    ['rabbit', 34],
    ['deer', 18],
    ['sheep', 14],
    ['boar', 10],
    ['wolf', 7],
    ['bear', 3],
    ['cat', 3],
    ['fish', 16],
    ['bird', 12],
  ];
  for (const [id, n] of herds) scatter(state, id, Math.max(2, Math.round(n * scale)), -1);
  for (let i = 0; i < 14; i++) spawn(state, 'human', site.x + state.rng.range(-3, 3), site.y + state.rng.range(-3, 3), { civ: 0 });
  if (state.rng.chance(0.55)) {
    const lair = findBiome(state, (b) => b === 11 || b === 12);
    if (lair) spawn(state, 'dragon', lair.x, lair.y, { civ: -1 });
  }
  logEvent(state, `The world wakes. ${st.name} keeps its first fires.`, st.x, st.y);
}

function seedConquest(state, opts) {
  const play = CONQUEST_SPECIES.find((s) => s.id === opts.species) || CONQUEST_SPECIES[0];
  const others = CONQUEST_SPECIES.filter((s) => s.id !== play.id);
  const sites = state.world.sites.length >= 3 ? state.world.sites : fallbackSites(state);
  const factions = [play, others[0], others[1]];
  const personas = ['Conqueror', 'Isolationist'];
  factions.forEach((sp, i) => {
    const site = sites[i] || sites[0];
    const st = makeSettlement(state, site.x, site.y, i === 0 ? 'player' : 'ai', sp.unit, i);
    st.faith = 40;
    st.fear = 10;
    st.food = 100;
    st.wood = 46;
    st.stone = 24;
    st.personality = i === 0 ? 'Player' : personas[i - 1] || 'Expansionist';
    st.abilityCd = 0;
    const n = i === 0 ? 8 : state.hard ? 12 : 8;
    for (let k = 0; k < n; k++) {
      spawn(state, sp.unit, site.x + state.rng.range(-2.5, 2.5), site.y + state.rng.range(-2.5, 2.5), { civ: i });
    }
  });
  scatter(state, 'rabbit', 20, -1);
  scatter(state, 'deer', 12, -1);
  scatter(state, 'boar', 6, -1);
  logEvent(state, `${state.settlements[0].name} is founded. Two rivals share the map.`, state.settlements[0].x, state.settlements[0].y);
}

function fallbackSites(state) {
  const out = [];
  const { w, h, biome } = state.world;
  for (let i = 0; i < w * h && out.length < 3; i += 97) {
    if (!isWaterBiome(biome[i])) out.push({ x: i % w, y: (i / w) | 0 });
  }
  while (out.length < 3) out.push({ x: (w / 2) | 0, y: (h / 2) | 0 });
  return out;
}

function makeSettlement(state, x, y, owner, unit, faction) {
  const st = {
    name: placeName(state.rng),
    x: x | 0,
    y: y | 0,
    owner,
    unit,
    faction,
    faith: 50,
    fear: 8,
    food: 60,
    wood: 20,
    stone: 10,
    gold: 0,
    altar: false,
    shrine: false,
    trauma: false,
    razed: false,
    personality: 'Mortal',
    abilityCd: 0,
    recruitCd: 4,
  };
  state.settlements.push(st);
  return st;
}

function findBiome(state, pred) {
  const { w, h, biome } = state.world;
  const start = state.rng.int(w * h);
  for (let k = 0; k < w * h; k += 13) {
    const i = (start + k) % (w * h);
    if (pred(biome[i])) return { x: i % w, y: (i / w) | 0 };
  }
  return null;
}

function scatter(state, speciesId, n, civ) {
  const spec = SPECIES_BY_ID[speciesId];
  let guard = 0;
  let made = 0;
  while (made < n && guard < n * 30) {
    guard++;
    const x = state.rng.range(2, state.world.w - 2);
    const y = state.rng.range(2, state.world.h - 2);
    if (!walkable(state.world, spec, x, y)) continue;
    if (spawn(state, speciesId, x, y, { civ }) >= 0) made++;
  }
}

function walkable(world, spec, x, y) {
  if (x < 1 || y < 1 || x >= world.w - 1 || y >= world.h - 1) return false;
  const water = isWaterBiome(world.biome[(y | 0) * world.w + (x | 0)]);
  if (spec.land === 'water') return water;
  if (spec.land === 'any') return true;
  return !water;
}

function alloc(state) {
  const alive = state.creatures.alive;
  for (let i = 0; i < CAP; i++) {
    if (alive[i] === 0) {
      if (i >= state.hi) state.hi = i + 1;
      return i;
    }
  }
  return -1;
}

export function spawn(state, speciesId, x, y, extra = {}) {
  const spec = typeof speciesId === 'string' ? SPECIES_BY_ID[speciesId] : SPECIES[speciesId];
  if (!spec) return -1;
  if (state.counts[spec.index] >= state.speciesCap[spec.index] && !extra.force) return -1;
  let fx = x;
  let fy = y;
  if (!walkable(state.world, spec, fx, fy)) {
    let found = false;
    for (let r = 1; r <= 5 && !found; r++) {
      for (let a = 0; a < 8; a++) {
        const nx = x + Math.cos((a / 8) * Math.PI * 2) * r;
        const ny = y + Math.sin((a / 8) * Math.PI * 2) * r;
        if (walkable(state.world, spec, nx, ny)) {
          fx = nx;
          fy = ny;
          found = true;
          break;
        }
      }
    }
    if (!found) return -1;
  }
  const id = alloc(state);
  if (id < 0) return -1;
  const cr = state.creatures;
  const traits = extra.traits || rollTraits(state.rng, extra.parentTraits);
  cr.alive[id] = 1;
  cr.species[id] = spec.index;
  cr.x[id] = fx;
  cr.y[id] = fy;
  cr.px[id] = fx;
  cr.py[id] = fy;
  cr.tx[id] = fx;
  cr.ty[id] = fy;
  cr.t0[id] = traits[0] ?? -1;
  cr.t1[id] = traits[1] ?? -1;
  cr.t2[id] = traits[2] ?? -1;
  const mods = traitMods(cr.t0[id], cr.t1[id], cr.t2[id], scratchModsB);
  cr.hpMax[id] = Math.max(4, spec.hp + mods.hp);
  cr.hp[id] = extra.hp ?? cr.hpMax[id];
  cr.hunger[id] = extra.hunger ?? state.rng.range(0.05, 0.35);
  cr.energy[id] = extra.energy ?? state.rng.range(0.6, 1);
  cr.age[id] = extra.age ?? state.rng.range(0.1, spec.lifespan * 0.4);
  cr.kills[id] = extra.kills || 0;
  cr.civ[id] = extra.civ ?? -1;
  cr.gender[id] = extra.gender ?? state.rng.int(2);
  cr.names[id] = extra.name || makeName(state.rng);
  cr.dir[id] = state.rng.chance(0.5) ? -1 : 1;
  cr.target[id] = -1;
  cr.order[id] = 0;
  cr.parentA[id] = extra.parentA ?? -1;
  cr.parentB[id] = extra.parentB ?? -1;
  cr.friend[id] = -1;
  cr.rival[id] = -1;
  cr.kinM[id] = extra.kinM || '';
  cr.kinF[id] = extra.kinF || '';
  cr.buff[id] = 0;
  cr.haste[id] = 0;
  cr.swing[id] = 0;
  cr.flash[id] = 0;
  cr.mateCd[id] = 2;
  cr.atkCd[id] = 0;
  cr.action[id] = A.wander;
  if (state.counts[spec.index] === 0 && state.extinct[spec.index]) {
    state.extinct[spec.index] = 0;
    logEvent(state, `The ${spec.plural.toLowerCase()} return to the world.`, fx, fy);
  }
  state.counts[spec.index]++;
  state.ever[spec.index] = 1;
  return id;
}

function rollTraits(rng, parent) {
  const out = [];
  if (parent) {
    for (const t of parent) if (t >= 0 && rng.chance(0.62) && !out.includes(t)) out.push(t);
    if (rng.chance(0.16)) {
      const t = rng.int(TRAITS.length);
      if (!out.includes(t)) out.push(t);
    }
  }
  let guard = 0;
  while (out.length < 2 && guard++ < 10) {
    const t = rng.int(TRAITS.length);
    if (!out.includes(t)) out.push(t);
  }
  return out.slice(0, 3);
}

function pairBonds(state) {
  const cr = state.creatures;
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] !== 1) continue;
    let best = -1;
    let bd = 6;
    for (let j = i + 1; j < state.hi; j++) {
      if (cr.alive[j] !== 1 || cr.species[j] !== cr.species[i]) continue;
      const d = Math.hypot(cr.x[i] - cr.x[j], cr.y[i] - cr.y[j]);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    if (best >= 0) {
      cr.friend[i] = best;
      if (cr.friend[best] < 0) cr.friend[best] = i;
    }
  }
}

function recount(state) {
  state.counts.fill(0);
  const cr = state.creatures;
  for (let i = 0; i < state.hi; i++) if (cr.alive[i] === 1) state.counts[cr.species[i]]++;
}

export function logEvent(state, text, x, y) {
  state.chronicle.unshift({ year: state.year, text, x: x ?? 0, y: y ?? 0 });
  if (state.chronicle.length > 80) state.chronicle.pop();
  state.chronicleDirty = true;
}

function pushFx(state, type, x, y, extra) {
  const f = state.fx[state.fxN % state.fx.length];
  f.type = type;
  f.x = x;
  f.y = y;
  f.life = 1;
  f.extra = extra ?? 0;
  f.n = state.fxN;
  state.fxN++;
}

function syncClock(state) {
  state.year = 1 + Math.floor(state.simTime / 60);
  state.season = Math.floor(state.simTime / 15) % 4;
  state.day = (state.simTime % 48) / 48;
  const sun = Math.sin((state.day - 0.25) * Math.PI * 2);
  state.light = clamp((sun + 0.2) / 1.2, 0, 1);
}

export function stepState(state, dt, hooks) {
  state.tick++;
  state.simTime += dt;
  syncClock(state);
  if (state.weatherT > 0) {
    state.weatherT -= dt;
    if (state.weatherT <= 0) state.weather = 'clear';
  }
  for (const st of state.settlements) if (st.abilityCd > 0) st.abilityCd -= dt;
  for (const st of state.settlements) if (st.recruitCd > 0) st.recruitCd -= dt;

  const mortal = state.settlements.find((s) => s.owner === 'mortal' && !s.razed);
  state.godless = !!(mortal && mortal.faith < 18);

  rebuildHash(state);
  const cr = state.creatures;
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] === 0) continue;
    cr.px[i] = cr.x[i];
    cr.py[i] = cr.y[i];
    if (cr.alive[i] === 2) {
      cr.deadT[i] -= dt;
      if (cr.deadT[i] <= 0) cr.alive[i] = 0;
      continue;
    }
    const spec = SPECIES[cr.species[i]];
    const mods = traitMods(cr.t0[i], cr.t1[i], cr.t2[i]);
    cr.age[i] += dt / 60;
    const life = spec.lifespan * (1 + mods.life);
    if (cr.age[i] > life) {
      kill(state, i, 'age', hooks);
      continue;
    }
    cr.hunger[i] += spec.hunger * dt * (1 + mods.hunger);
    if (cr.hunger[i] > 1) {
      cr.hp[i] -= dt * 4;
      if (cr.hp[i] <= 0) {
        kill(state, i, 'hunger', hooks);
        continue;
      }
    }
    if (mods.regen) cr.hp[i] = clamp(cr.hp[i] + mods.regen * dt, 0, cr.hpMax[i]);
    cr.energy[i] = clamp(cr.energy[i] + (cr.action[i] === A.rest ? 0.25 : -0.03) * dt, 0, 1);
    if (cr.buff[i] > 0) cr.buff[i] -= dt;
    if (cr.haste[i] > 0) cr.haste[i] -= dt;
    if (cr.flash[i] > 0) cr.flash[i] -= dt;
    if (cr.swing[i] > 0) cr.swing[i] -= dt;
    if (cr.mateCd[i] > 0) cr.mateCd[i] -= dt;
    if (cr.atkCd[i] > 0) cr.atkCd[i] -= dt;
    if (cr.order[i] === 0 && (i + state.tick) % 5 === 0) decide(state, i, mods);
    act(state, i, dt, mods, hooks);
  }
  ecology(state, hooks);
  fires(state);
  feedStores(state);
  if (!state.preview && state.mode === 'god') {
    prayers(state, hooks);
    const hearth = state.settlements.find((s) => s.owner === 'mortal' && !s.razed);
    if (hearth) {
      let pop = 0;
      for (let i = 0; i < state.hi; i++) if (cr.alive[i] === 1 && cr.civ[i] === hearth.faction) pop++;
      const rate =
        (hearth.faith < 18 ? 0.35 : 1.15) +
        pop * (0.015 + hearth.faith / 5000) +
        (hearth.altar ? 0.2 : 0) +
        (hearth.shrine ? 0.25 : 0);
      state.will = clamp(state.will + rate * dt, 0, state.willMax);
    } else state.will = clamp(state.will + 0.45 * dt, 0, state.willMax);
  }
  if (state.mode === 'conquest' && !state.over) {
    state.aiAcc += dt;
    state.fogAcc += dt;
    if (state.aiAcc >= 1.1) {
      state.aiAcc = 0;
      rivalAI(state, hooks);
    }
    if (state.fogAcc >= 0.45) {
      state.fogAcc = 0;
      updateFog(state, false);
    }
    checkVictory(state, hooks);
  }
}

function rebuildHash(state) {
  const { head, next, cellsX, cellsY } = state.hash;
  head.fill(-1);
  const cr = state.creatures;
  const { w, h } = state.world;
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] !== 1) continue;
    const cx = clamp((cr.x[i] / CELL) | 0, 0, cellsX - 1);
    const cy = clamp((cr.y[i] / CELL) | 0, 0, cellsY - 1);
    const b = cy * cellsX + cx;
    next[i] = head[b];
    head[b] = i;
  }
  state._wh = { w, h };
}

function forNear(state, x, y, rad, fn) {
  const { head, next, cellsX, cellsY } = state.hash;
  const x0 = clamp(((x - rad) / CELL) | 0, 0, cellsX - 1);
  const x1 = clamp(((x + rad) / CELL) | 0, 0, cellsX - 1);
  const y0 = clamp(((y - rad) / CELL) | 0, 0, cellsY - 1);
  const y1 = clamp(((y + rad) / CELL) | 0, 0, cellsY - 1);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      let i = head[cy * cellsX + cx];
      while (i !== -1) {
        fn(i);
        i = next[i];
      }
    }
  }
}

function decide(state, i, mods) {
  const cr = state.creatures;
  const spec = SPECIES[cr.species[i]];
  let best = A.wander;
  let score = 0.08 + (mods.roam > 0 ? 0.02 : 0);
  const hungerS = cr.hunger[i] * (spec.diet === 'none' ? 0.1 : 1.15);
  if (hungerS > score) {
    score = hungerS;
    best = spec.diet === 'meat' ? A.hunt : A.feed;
  }
  const threat = findThreat(state, i, (spec.fear || 6) + mods.sight);
  if (threat >= 0 && spec.atk < 13) {
    const d = Math.hypot(cr.x[i] - cr.x[threat], cr.y[i] - cr.y[threat]);
    let fleeS = (1 - d / ((spec.fear || 6) + 2)) * (1 + mods.flee);
    if (spec.atk >= 10 && mods.flee < 0.2) fleeS *= 0.25;
    if (fleeS > score) {
      score = fleeS;
      best = A.flee;
      cr.target[i] = threat;
    }
  }
  if ((spec.diet === 'meat' || spec.diet === 'omni') && spec.atk > 2 && cr.hunger[i] > 0.25) {
    const prey = findPrey(state, i, 7 + mods.sight);
    const huntS = cr.hunger[i] * 1.2 + mods.hunt;
    if (prey >= 0 && huntS > score) {
      score = huntS;
      best = A.hunt;
      cr.target[i] = prey;
    }
  }
  const restS = (1 - cr.energy[i]) * (0.55 + mods.rest);
  if (restS > score) {
    score = restS;
    best = A.rest;
  }
  const home = homeOf(state, cr.civ[i]);
  if ((spec.sapient || (cr.civ[i] >= 0 && spec.diet !== 'meat')) && cr.hunger[i] < 0.75) {
    const workS = 0.34 + mods.work + (home && home.food < 40 ? 0.25 : 0);
    if (workS > score) {
      score = workS;
      best = A.work;
    }
  }
  if (cr.hunger[i] < 0.32 && cr.mateCd[i] <= 0 && cr.age[i] > spec.lifespan * 0.18 && cr.age[i] < spec.lifespan * 0.72) {
    const breedS = 0.3 + mods.breed;
    if (state.counts[spec.index] < state.speciesCap[spec.index] && breedS > score) {
      const mate = findMate(state, i);
      if (mate >= 0) {
        best = A.feed;
        cr.action[i] = A.wander;
        cr.target[i] = mate;
        cr.tx[i] = cr.x[mate];
        cr.ty[i] = cr.y[mate];
        if (Math.hypot(cr.x[i] - cr.x[mate], cr.y[i] - cr.y[mate]) < 1.3 && cr.gender[i] !== cr.gender[mate]) {
          birth(state, i, mate);
        }
        return;
      }
    }
  }
  cr.action[i] = best;
  if (best === A.flee && cr.target[i] >= 0) {
    const tx = cr.x[cr.target[i]];
    const ty = cr.y[cr.target[i]];
    const dx = cr.x[i] - tx;
    const dy = cr.y[i] - ty;
    const d = Math.hypot(dx, dy) || 1;
    cr.tx[i] = clamp(cr.x[i] + (dx / d) * 6, 1, state.world.w - 2);
    cr.ty[i] = clamp(cr.y[i] + (dy / d) * 6, 1, state.world.h - 2);
  } else if (best === A.hunt && cr.target[i] >= 0 && cr.alive[cr.target[i]] === 1) {
    cr.tx[i] = cr.x[cr.target[i]];
    cr.ty[i] = cr.y[cr.target[i]];
  } else if (best === A.feed) {
    const spot = findFoodTile(state, i, spec);
    cr.tx[i] = spot.x;
    cr.ty[i] = spot.y;
  } else if (best === A.work) {
    const spot = findWorkTile(state, i);
    cr.tx[i] = spot.x;
    cr.ty[i] = spot.y;
  } else if (best === A.rest) {
    cr.tx[i] = cr.x[i];
    cr.ty[i] = cr.y[i];
  } else {
    const roam = 4 + mods.roam + (spec.land === 'any' ? 6 : 0);
    const homeLeash = home && mods.leash >= 0 && spec.sapient ? home : null;
    const ox = homeLeash ? homeLeash.x : cr.x[i];
    const oy = homeLeash ? homeLeash.y : cr.y[i];
    cr.tx[i] = clamp(ox + state.rng.range(-roam, roam), 1, state.world.w - 2);
    cr.ty[i] = clamp(oy + state.rng.range(-roam, roam), 1, state.world.h - 2);
  }
}

function homeOf(state, civ) {
  if (civ < 0) return null;
  return state.settlements[civ] || null;
}

function findThreat(state, i, rad) {
  const cr = state.creatures;
  const my = cr.species[i];
  let best = -1;
  let bd = rad;
  forNear(state, cr.x[i], cr.y[i], rad, (j) => {
    if (j === i || cr.alive[j] !== 1) return;
    const eats = EATS[cr.species[j]];
    if (!eats || !eats.includes(my)) return;
    if (SPECIES[cr.species[j]].atk < 4) return;
    const d = Math.hypot(cr.x[i] - cr.x[j], cr.y[i] - cr.y[j]);
    if (d < bd) {
      bd = d;
      best = j;
    }
  });
  return best;
}

function findPrey(state, i, rad) {
  const cr = state.creatures;
  const eats = EATS[cr.species[i]];
  if (!eats || !eats.length) return -1;
  let best = -1;
  let bd = rad;
  forNear(state, cr.x[i], cr.y[i], rad, (j) => {
    if (j === i || cr.alive[j] !== 1) return;
    if (!eats.includes(cr.species[j])) return;
    if (cr.civ[j] >= 0 && cr.civ[j] === cr.civ[i]) return;
    const d = Math.hypot(cr.x[i] - cr.x[j], cr.y[i] - cr.y[j]);
    if (d < bd) {
      bd = d;
      best = j;
    }
  });
  return best;
}

function findMate(state, i) {
  const cr = state.creatures;
  let best = -1;
  let bd = 8;
  forNear(state, cr.x[i], cr.y[i], 8, (j) => {
    if (j === i || cr.alive[j] !== 1) return;
    if (cr.species[j] !== cr.species[i] || cr.gender[j] === cr.gender[i]) return;
    if (cr.mateCd[j] > 0 || cr.hunger[j] > 0.45) return;
    const d = Math.hypot(cr.x[i] - cr.x[j], cr.y[i] - cr.y[j]);
    if (d < bd) {
      bd = d;
      best = j;
    }
  });
  return best;
}

function birth(state, a, b) {
  const cr = state.creatures;
  const spec = SPECIES[cr.species[a]];
  cr.mateCd[a] = 10;
  cr.mateCd[b] = 10;
  const id = spawn(state, spec.index, (cr.x[a] + cr.x[b]) / 2, (cr.y[a] + cr.y[b]) / 2, {
    civ: cr.civ[a],
    age: 0,
    hunger: 0.2,
    hp: null,
    parentA: a,
    parentB: b,
    parentTraits: [cr.t0[a], cr.t1[a], cr.t0[b]].filter((t) => t >= 0),
    kinM: cr.gender[a] === 0 ? cr.names[a] : cr.names[b],
    kinF: cr.gender[a] === 1 ? cr.names[a] : cr.names[b],
  });
  if (id >= 0 && spec.sapient) {
    logEvent(state, `${cr.names[id]} is born to ${cr.names[a]}.`, cr.x[id], cr.y[id]);
  }
}

function findFoodTile(state, i, spec) {
  const cr = state.creatures;
  const { world } = state;
  if (spec.diet === 'meat') {
    const prey = findPrey(state, i, 10);
    if (prey >= 0) return { x: cr.x[prey], y: cr.y[prey], prey };
  }
  let best = { x: cr.x[i], y: cr.y[i] };
  let bg = -1;
  const x0 = clamp((cr.x[i] - 6) | 0, 0, world.w - 1);
  const y0 = clamp((cr.y[i] - 6) | 0, 0, world.h - 1);
  const x1 = clamp((cr.x[i] + 6) | 0, 0, world.w - 1);
  const y1 = clamp((cr.y[i] + 6) | 0, 0, world.h - 1);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!walkable(world, spec, x, y)) continue;
      const g = world.grass[y * world.w + x];
      if (g > bg) {
        bg = g;
        best = { x, y };
      }
    }
  }
  return best;
}

function findWorkTile(state, i) {
  const cr = state.creatures;
  const spec = SPECIES[cr.species[i]];
  if (spec.diet === 'meat') return findFoodTile(state, i, spec);
  const home = homeOf(state, cr.civ[i]);
  const ox = home ? home.x : cr.x[i];
  const oy = home ? home.y : cr.y[i];
  const { world } = state;
  let best = { x: ox, y: oy };
  let score = -1;
  for (let y = clamp(oy - 7, 0, world.h - 1); y <= clamp(oy + 7, 0, world.h - 1); y++) {
    for (let x = clamp(ox - 7, 0, world.w - 1); x <= clamp(ox + 7, 0, world.w - 1); x++) {
      const b = world.biome[y * world.w + x];
      if (isWaterBiome(b)) continue;
      const g = world.grass[y * world.w + x] + (world.tree[y * world.w + x] ? 40 : 0);
      if (g > score) {
        score = g;
        best = { x, y };
      }
    }
  }
  return best;
}

function act(state, i, dt, mods, hooks) {
  const cr = state.creatures;
  const spec = SPECIES[cr.species[i]];
  if (cr.order[i] === 1) {
    cr.tx[i] = cr.ox[i];
    cr.ty[i] = cr.oy[i];
    if (Math.hypot(cr.x[i] - cr.tx[i], cr.y[i] - cr.ty[i]) < 0.35) cr.order[i] = 0;
  } else if (cr.order[i] === 2) {
    const t = cr.target[i];
    if (t < 0 || cr.alive[t] !== 1) cr.order[i] = 0;
    else {
      cr.tx[i] = cr.x[t];
      cr.ty[i] = cr.y[t];
      if (Math.hypot(cr.x[i] - cr.x[t], cr.y[i] - cr.y[t]) < 1.15 + spec.size * 0.15) {
        strike(state, i, t, hooks);
      }
    }
  }
  if (cr.action[i] === A.hunt && cr.order[i] === 0) {
    const t = cr.target[i];
    if (t >= 0 && cr.alive[t] === 1) {
      cr.tx[i] = cr.x[t];
      cr.ty[i] = cr.y[t];
      if (Math.hypot(cr.x[i] - cr.x[t], cr.y[i] - cr.y[t]) < 1.05) strike(state, i, t, hooks);
    }
  }
  const dx = cr.tx[i] - cr.x[i];
  const dy = cr.ty[i] - cr.y[i];
  const dist = Math.hypot(dx, dy);
  if (cr.action[i] === A.rest || dist < 0.12) {
    if (cr.action[i] === A.feed || cr.action[i] === A.work) harvest(state, i, hooks);
    return;
  }
  let speed = spec.speed * (1 + mods.speed);
  if (cr.haste[i] > 0) speed *= 1.45;
  if (state.light < 0.35) speed *= 1 + mods.night;
  if (cr.hunger[i] > 0.85) speed *= 0.8;
  const step = speed * dt;
  let nx = cr.x[i] + (dx / dist) * step;
  let ny = cr.y[i] + (dy / dist) * step;
  if (!walkable(state.world, spec, nx, ny)) {
    if (walkable(state.world, spec, nx, cr.y[i])) ny = cr.y[i];
    else if (walkable(state.world, spec, cr.x[i], ny)) nx = cr.x[i];
    else {
      cr.tx[i] = cr.x[i] + state.rng.range(-3, 3);
      cr.ty[i] = cr.y[i] + state.rng.range(-3, 3);
      return;
    }
  }
  cr.dir[i] = dx < -0.01 ? -1 : dx > 0.01 ? 1 : cr.dir[i];
  cr.x[i] = nx;
  cr.y[i] = ny;
}

function harvest(state, i, hooks) {
  const cr = state.creatures;
  const spec = SPECIES[cr.species[i]];
  const x = cr.x[i] | 0;
  const y = cr.y[i] | 0;
  const { world } = state;
  if (x < 0 || y < 0 || x >= world.w || y >= world.h) return;
  const ti = y * world.w + x;
  if (cr.action[i] === A.feed && spec.diet !== 'meat') {
    if (world.grass[ti] > 12) {
      const bite = 26 + (traitMods(cr.t0[i], cr.t1[i], cr.t2[i], scratchModsB).eat > 0 ? 10 : 0);
      world.grass[ti] = Math.max(0, world.grass[ti] - bite);
      cr.hunger[i] = Math.max(0, cr.hunger[i] - 0.38);
      const home = homeOf(state, cr.civ[i]);
      if (home && spec.sapient) home.food = Math.min(400, home.food + 1);
    } else cr.action[i] = A.wander;
  }
  if (cr.action[i] === A.work) {
    const home = homeOf(state, cr.civ[i]);
    if (world.grass[ti] > 20) {
      world.grass[ti] -= 8;
      cr.hunger[i] = Math.max(0, cr.hunger[i] - 0.2);
      if (home) home.food = Math.min(500, home.food + 3);
    } else if (world.tree[ti]) {
      if (home) home.wood = Math.min(400, home.wood + 1);
      if (state.rng.chance(0.04)) {
        world.tree[ti] = 0;
        world.dirty.add(`${(x / 32) | 0},${(y / 32) | 0}`);
        world.overviewDirty = true;
      }
    }
  }
  if (hooks) {
    /* harvest is quiet */
  }
}

function strike(state, i, t, hooks) {
  const cr = state.creatures;
  if (cr.atkCd[i] > 0 || cr.alive[t] !== 1) return;
  const spec = SPECIES[cr.species[i]];
  const mods = traitMods(cr.t0[i], cr.t1[i], cr.t2[i], scratchModsB);
  let dmg = spec.atk + mods.atk;
  if (cr.buff[i] > 0) dmg *= 1.35;
  if (state.hard && cr.civ[i] > 0) dmg *= 1.12;
  dmg *= 0.85 + state.rng.next() * 0.3;
  cr.atkCd[i] = spec.atk > 12 ? 0.72 : 0.48;
  cr.swing[i] = 0.28;
  cr.hp[t] -= dmg;
  cr.flash[t] = 0.12;
  cr.rival[t] = i;
  if (state.flags.numbers) pushFx(state, 'text', cr.x[t], cr.y[t], Math.max(1, Math.round(dmg)));
  hooks?.fx?.('hit', cr.x[t], cr.y[t], dmg);
  if (cr.hp[t] <= 0) {
    cr.kills[i]++;
    cr.hunger[i] = Math.max(0, cr.hunger[i] - 0.55);
    const killerHome = homeOf(state, cr.civ[i]);
    if (killerHome && spec.diet === 'meat') killerHome.food = Math.min(400, killerHome.food + 8);
    if (state.flags.blood && spec.diet === 'meat') pushFx(state, 'blood', cr.x[t], cr.y[t], 1);
    const preyName = cr.names[t];
    const hunter = cr.names[i];
    kill(state, t, 'combat', hooks);
    if (SPECIES[cr.species[t]].sapient || spec.sapient) {
      logEvent(state, `${hunter} slays ${preyName}.`, cr.x[i], cr.y[i]);
    }
  }
}

function kill(state, id, cause, hooks) {
  const cr = state.creatures;
  if (cr.alive[id] !== 1) return;
  const spec = SPECIES[cr.species[id]];
  cr.alive[id] = 2;
  cr.deadT[id] = 0.75;
  cr.order[id] = 0;
  if (state.counts[spec.index] > 0) state.counts[spec.index]--;
  if (state.counts[spec.index] === 0 && state.ever[spec.index] && !state.extinct[spec.index]) {
    state.extinct[spec.index] = 1;
    logEvent(state, `The ${spec.plural.toLowerCase()} are gone from the world.`, cr.x[id], cr.y[id]);
  }
  if (spec.sapient || spec.id === 'dragon') pushFx(state, 'wisp', cr.x[id], cr.y[id], 1);
  hooks?.fx?.('death', cr.x[id], cr.y[id], cause);
  if (state.followId === id) state.followId = -1;
}

function ecology(state, hooks) {
  const { world } = state;
  const rows = world.h > 256 ? 6 : 4;
  for (let r = 0; r < rows; r++) {
    const y = state.ecoRow;
    state.ecoRow = (state.ecoRow + 1) % world.h;
    for (let x = 0; x < world.w; x++) {
      const i = y * world.w + x;
      const b = world.biome[i];
      if (isWaterBiome(b)) continue;
      let grow = 0;
      if (b === 3 || b === 4 || b === 5 || b === 10) grow = 2;
      else if (b === 6) grow = 1;
      else if (b === 8) grow = 1;
      if (state.weather === 'rain') grow += 3;
      if (world.scorch[i] > 0) {
        world.scorch[i] = Math.max(0, world.scorch[i] - 1);
        grow = 0;
      }
      if (grow) world.grass[i] = Math.min(255, world.grass[i] + grow);
      if (world.grass[i] < 14 && (b === 3 || b === 6)) world.bare[i] = Math.min(255, world.bare[i] + 1);
      else world.bare[i] = Math.max(0, world.bare[i] - 1);
      let changed = false;
      if (b === 3 && world.bare[i] > 56) {
        world.biome[i] = 6;
        world.bare[i] = 12;
        changed = true;
      } else if (b === 6 && world.bare[i] > 80) {
        world.biome[i] = 7;
        world.tree[i] = 0;
        world.bare[i] = 10;
        changed = true;
      } else if (b === 7 && world.grass[i] > 150 && state.weather === 'rain') {
        world.biome[i] = 6;
        changed = true;
      } else if (b === 6 && world.grass[i] > 210) {
        world.biome[i] = 3;
        changed = true;
      }
      if (changed) {
        world.dirty.add(`${(x / 32) | 0},${(y / 32) | 0}`);
        world.overviewDirty = true;
        world.maskDirty = true;
        if (b === 3 && world.biome[i] === 6 && state.rng.chance(0.02)) {
          logEvent(state, `Overgrazing bares the land near ${x}, ${y}. The grass gives way to savanna.`, x, y);
          hooks?.fx?.('rumble', x, y, 0);
        }
      }
    }
  }
}

function fires(state) {
  const { world } = state;
  if (state.tick % 3 !== 0) return;
  const next = [];
  for (let n = 0; n < state.fires.length && n < 80; n++) {
    const i = state.fires[n];
    if (world.fire[i] <= 0) continue;
    world.fire[i] -= 1;
    const x = i % world.w;
    const y = (i / world.w) | 0;
    if (world.fire[i] > 2 && world.tree[i]) {
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
        const ni = ny * world.w + nx;
        if (world.tree[ni] && world.fire[ni] === 0 && state.rng.chance(0.35)) {
          world.fire[ni] = 7;
          next.push(ni);
        }
      }
    }
    pushFx(state, 'smoke', x + 0.5, y + 0.5, 1);
    if (world.fire[i] === 0) {
      world.tree[i] = 0;
      world.scorch[i] = Math.max(world.scorch[i], 200);
      world.grass[i] = 0;
      world.dirty.add(`${(x / 32) | 0},${(y / 32) | 0}`);
      world.overviewDirty = true;
    } else next.push(i);
  }
  state.fires = next;
}

function feedStores(state) {
  for (const st of state.settlements) {
    if (st.razed || st.food <= 0) continue;
    const cr = state.creatures;
    for (let i = 0; i < state.hi; i++) {
      if (cr.alive[i] !== 1 || cr.civ[i] !== st.faction) continue;
      if (cr.hunger[i] > 0.55 && st.food > 0) {
        st.food -= 1;
        cr.hunger[i] = Math.max(0, cr.hunger[i] - 0.45);
      }
    }
  }
}

function prayers(state, hooks) {
  if (state.prayer) {
    if (state.simTime > state.prayer.expires) resolvePrayer(state, 'refuse', hooks);
    return;
  }
  if (state.simTime < state.nextPrayer) return;
  const st = state.settlements.find((s) => s.owner === 'mortal' && !s.razed);
  if (!st) return;
  let hunger = 0;
  let n = 0;
  const cr = state.creatures;
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] === 1 && cr.civ[i] === st.faction) {
      hunger += cr.hunger[i];
      n++;
    }
  }
  if (!n) return;
  const avg = hunger / n;
  let kind = 'blessing';
  let text = `${st.name} prays for a blessing on the harvest.`;
  if (avg > 0.55) {
    kind = 'famine';
    text = `${st.name} prays for rain. The stores are thin.`;
  } else if (st.fear > 58) {
    kind = 'mercy';
    text = `${st.name} begs mercy. Fear has outgrown love.`;
  }
  state.prayer = { kind, text, x: st.x, y: st.y, faction: st.faction, expires: state.simTime + 28 };
  hooks?.prayer?.(state.prayer);
}

export function resolvePrayer(state, answer, hooks) {
  const p = state.prayer;
  if (!p) return { ok: false };
  const st = state.settlements[p.faction] || state.settlements[0];
  state.prayer = null;
  state.nextPrayer = state.simTime + 48 + state.rng.range(0, 20);
  if (!st) return { ok: true };
  if (answer === 'grant') {
    const cost = p.kind === 'famine' ? 8 : 6;
    if (state.will < cost) {
      state.prayer = p;
      state.nextPrayer = p.expires;
      return { ok: false, reason: 'will' };
    }
    state.will -= cost;
    if (p.kind === 'famine') {
      applyRain(state, st.x, st.y, 12);
      st.faith = clamp(st.faith + 14, 0, 100);
      logEvent(state, `You answered ${st.name} with rain. Faith deepens.`, st.x, st.y);
    } else if (p.kind === 'mercy') {
      st.fear = clamp(st.fear - 12, 0, 100);
      st.faith = clamp(st.faith + 8, 0, 100);
      logEvent(state, `You spared ${st.name}. The altar fires burn lower.`, st.x, st.y);
    } else {
      healArea(state, st.x, st.y, 6, 14);
      st.faith = clamp(st.faith + 10, 0, 100);
      logEvent(state, `A blessing settles on ${st.name}.`, st.x, st.y);
    }
    if (st.faith > 78 && !st.shrine) {
      st.shrine = true;
      logEvent(state, `${st.name} raises a shrine in your name.`, st.x, st.y);
    }
    hooks?.fx?.('heal', st.x, st.y, 1);
  } else if (answer === 'punish') {
    smiteAt(state, st.x, st.y, hooks, true);
    st.faith = clamp(st.faith - 14, 0, 100);
    st.fear = clamp(st.fear + 18, 0, 100);
    logEvent(state, `You punished ${st.name} for their prayer. Fear takes root.`, st.x, st.y);
  } else {
    st.faith = clamp(st.faith - 8, 0, 100);
    logEvent(state, `The prayer of ${st.name} went unanswered.`, st.x, st.y);
  }
  if (st.fear > 68 && !st.altar) {
    st.altar = true;
    logEvent(state, `${st.name} builds an appeasement altar. They worship with their heads down.`, st.x, st.y);
  }
  hooks?.prayer?.(null);
  return { ok: true };
}

function applyRain(state, x, y, rad) {
  state.weather = 'rain';
  state.weatherT = Math.max(state.weatherT, 18);
  const { world } = state;
  const cr = state.creatures;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      if (dx * dx + dy * dy > rad * rad) continue;
      const tx = (x | 0) + dx;
      const ty = (y | 0) + dy;
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      const i = ty * world.w + tx;
      world.grass[i] = Math.min(255, world.grass[i] + 90);
      world.bare[i] = Math.max(0, world.bare[i] - 30);
      if (world.fire[i]) world.fire[i] = 0;
    }
  }
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] !== 1) continue;
    if (Math.hypot(cr.x[i] - x, cr.y[i] - y) < rad) cr.hunger[i] = Math.max(0, cr.hunger[i] - 0.35);
  }
}

function healArea(state, x, y, rad, amt) {
  const cr = state.creatures;
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] !== 1) continue;
    if (Math.hypot(cr.x[i] - x, cr.y[i] - y) <= rad) {
      cr.hp[i] = Math.min(cr.hpMax[i], cr.hp[i] + amt);
      pushFx(state, 'heal', cr.x[i], cr.y[i], 1);
    }
  }
}

function smiteAt(state, x, y, hooks, broad) {
  const rad = broad ? 3.6 : 3.2;
  const cr = state.creatures;
  pushFx(state, 'bolt', x, y, 1);
  hooks?.fx?.('smite', x, y, 1);
  const { world } = state;
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] !== 1) continue;
    const d = Math.hypot(cr.x[i] - x, cr.y[i] - y);
    if (d < rad) {
      cr.hp[i] -= 16 + state.rng.range(0, 14);
      cr.flash[i] = 0.16;
      if (state.flags.numbers) pushFx(state, 'text', cr.x[i], cr.y[i], 18);
      if (cr.hp[i] <= 0) kill(state, i, 'smite', hooks);
    }
  }
  const tx = x | 0;
  const ty = y | 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
      const ni = ny * world.w + nx;
      if (world.tree[ni]) {
        world.fire[ni] = 6;
        state.fires.push(ni);
      }
    }
  }
  world.dirty.add(`${(tx / 32) | 0},${(ty / 32) | 0}`);
}

export function applyPower(state, power, tx, ty, radius, hooks) {
  if (state.mode !== 'god') return { ok: false, reason: 'mode' };
  const cost = Math.ceil(power.cost * (state.godless ? 1.5 : 1));
  if (power.cost && state.will < cost) return { ok: false, reason: 'will', cost };
  const world = state.world;
  const st = state.settlements.find((s) => s.owner === 'mortal');
  if (power.kind === 'brush') {
    state.will -= cost;
    paintBrush(world, tx | 0, ty | 0, power.mode, radius);
    if (power.mode === 'scorch') {
      const r = radius | 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = (tx | 0) + dx;
          const y = (ty | 0) + dy;
          if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
          const i = y * world.w + x;
          if (world.fire[i]) state.fires.push(i);
        }
      }
    }
    hooks?.fx?.('brush', tx, ty, power.id);
    return { ok: true, cost };
  }
  if (power.kind === 'spawn') {
    const spec = SPECIES_BY_ID[power.species];
    const n = spec.id === 'bear' ? 1 : spec.id === 'wolf' ? 2 : spec.id === 'human' ? 4 : 3;
    let made = 0;
    const was = state.counts[spec.index];
    for (let k = 0; k < n; k++) {
      const id = spawn(state, spec.id, tx + state.rng.range(-1.2, 1.2), ty + state.rng.range(-1.2, 1.2), {
        civ: spec.sapient ? 0 : -1,
        force: false,
      });
      if (id >= 0) made++;
    }
    if (!made) return { ok: false, reason: 'space' };
    state.will -= cost;
    if (was === 0) {
      /* spawn() logs a return if they were extinct */
    }
    pushFx(state, 'heal', tx, ty, 1);
    hooks?.fx?.('spawn', tx, ty, spec.id);
    if (spec.sapient && st) {
      st.faith = clamp(st.faith + 2, 0, 100);
    }
    return { ok: true, cost };
  }
  if (power.id === 'rain') {
    state.will -= cost;
    applyRain(state, tx, ty, 11);
    if (st) st.faith = clamp(st.faith + 6, 0, 100);
    logEvent(state, `Rain answers the dry ground.`, tx, ty);
    hooks?.fx?.('rain', tx, ty, 1);
    return { ok: true, cost };
  }
  if (power.id === 'bless') {
    state.will -= cost;
    healArea(state, tx, ty, 4.5, 16);
    if (st) {
      st.faith = clamp(st.faith + 8, 0, 100);
      if (st.faith > 78 && !st.shrine) {
        st.shrine = true;
        logEvent(state, `${st.name} raises a shrine in your name.`, st.x, st.y);
      }
    }
    hooks?.fx?.('heal', tx, ty, 1);
    return { ok: true, cost };
  }
  if (power.id === 'inspire') {
    const cr = state.creatures;
    let best = -1;
    let bd = 3.2;
    for (let i = 0; i < state.hi; i++) {
      if (cr.alive[i] !== 1 || !SPECIES[cr.species[i]].sapient) continue;
      const d = Math.hypot(cr.x[i] - tx, cr.y[i] - ty);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0) return { ok: false, reason: 'target' };
    state.will -= cost;
    const genius = TRAITS.findIndex((t) => t.id === 'genius');
    if (cr.t0[best] !== genius && cr.t1[best] !== genius && cr.t2[best] !== genius) cr.t0[best] = genius;
    cr.buff[best] = 8;
    if (st) st.faith = clamp(st.faith + 5, 0, 100);
    logEvent(state, `${cr.names[best]} is inspired and called Genius.`, cr.x[best], cr.y[best]);
    pushFx(state, 'heal', cr.x[best], cr.y[best], 1);
    hooks?.fx?.('inspire', cr.x[best], cr.y[best], 1);
    return { ok: true, cost };
  }
  if (power.id === 'smite') {
    state.will -= cost;
    smiteAt(state, tx, ty, hooks, false);
    if (st) {
      st.fear = clamp(st.fear + 8, 0, 100);
      st.faith = clamp(st.faith - 3, 0, 100);
      if (st.fear > 68 && !st.altar) {
        st.altar = true;
        logEvent(state, `${st.name} builds an appeasement altar.`, st.x, st.y);
      }
    }
    logEvent(state, `Lightning strikes the ground.`, tx, ty);
    return { ok: true, cost };
  }
  if (power.id === 'meteor') {
    state.will -= cost;
    const rad = power.radius || 6.5;
    paintBrush(world, tx | 0, ty | 0, 'scorch', 2);
    const r = rad | 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > rad * rad) continue;
        const x = (tx | 0) + dx;
        const y = (ty | 0) + dy;
        if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
        const i = y * world.w + x;
        world.scorch[i] = 255;
        world.grass[i] = 0;
        if (world.tree[i]) {
          world.tree[i] = 0;
          world.fire[i] = 5;
          state.fires.push(i);
        }
        if (dx * dx + dy * dy < 6) world.elev[i] = Math.max(0, world.elev[i] - 28);
      }
    }
    refreshArea(world, tx | 0, ty | 0, r + 1);
    const cr = state.creatures;
    for (let i = 0; i < state.hi; i++) {
      if (cr.alive[i] !== 1) continue;
      if (Math.hypot(cr.x[i] - tx, cr.y[i] - ty) < rad) kill(state, i, 'meteor', hooks);
    }
    if (st && Math.hypot(st.x - tx, st.y - ty) < rad + 2) {
      st.trauma = true;
      st.faith = clamp(st.faith - 10, 0, 100);
      st.fear = clamp(st.fear + 28, 0, 100);
      if (!st.altar) st.altar = true;
      logEvent(state, `Skyfall. ${st.name} gains a scar that will outlive its rulers.`, tx, ty);
    } else {
      logEvent(state, `A meteor scars the land.`, tx, ty);
    }
    pushFx(state, 'meteor', tx, ty, rad);
    hooks?.fx?.('meteor', tx, ty, rad);
    return { ok: true, cost };
  }
  return { ok: false, reason: 'unknown' };
}

export function pickCreature(state, tx, ty) {
  const cr = state.creatures;
  let best = -1;
  let bd = 1.15;
  forNear(state, tx, ty, 1.4, (i) => {
    if (cr.alive[i] !== 1) return;
    const spec = SPECIES[cr.species[i]];
    const reach = Math.max(bd, spec.pick || 0.8);
    const d = Math.hypot(cr.x[i] - tx, cr.y[i] - ty);
    if (d < reach && d < bd + spec.size * 0.25) {
      bd = d;
      best = i;
    }
  });
  return best;
}

export function describeCreature(state, id) {
  const cr = state.creatures;
  if (id < 0 || cr.alive[id] === 0) return null;
  const spec = SPECIES[cr.species[id]];
  const traits = [cr.t0[id], cr.t1[id], cr.t2[id]].filter((t) => t >= 0).map((t) => TRAITS[t]);
  const pose = cr.alive[id] === 2 ? 'Dying' : cr.swing[id] > 0 ? 'Striking' : cr.action[id] === A.hunt ? 'Hunting' : cr.action[id] === A.feed ? 'Feeding' : cr.action[id] === A.flee ? 'Fleeing' : cr.action[id] === A.rest ? 'Resting' : cr.action[id] === A.work ? 'Working' : 'Wandering';
  const friend = cr.friend[id] >= 0 && cr.alive[cr.friend[id]] === 1 ? cr.names[cr.friend[id]] : '';
  const rival = cr.rival[id] >= 0 && cr.alive[cr.rival[id]] === 1 ? cr.names[cr.rival[id]] : '';
  return {
    kind: 'creature',
    id,
    name: cr.names[id],
    species: spec.name,
    speciesIndex: spec.index,
    age: cr.age[id],
    lifespan: spec.lifespan,
    hp: cr.hp[id],
    hpMax: cr.hpMax[id],
    hunger: cr.hunger[id],
    energy: cr.energy[id],
    traits,
    pose,
    kills: cr.kills[id],
    friend,
    rival,
    mother: cr.kinM[id],
    father: cr.kinF[id],
    x: cr.x[id],
    y: cr.y[id],
    civ: cr.civ[id],
  };
}

export function describeTile(state, tx, ty) {
  const { world } = state;
  tx |= 0;
  ty |= 0;
  if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return null;
  const i = ty * world.w + tx;
  const biome = BIOMES[world.biome[i]];
  const tags = [];
  const res = world.res[i];
  if (res & RES.FERTILE) tags.push('Fertile soil');
  if (res & RES.STONE) tags.push('Stone');
  if (res & RES.IRON) tags.push('Iron');
  if (res & RES.GOLD) tags.push('Gold');
  if (res & RES.MANA) tags.push('Mana crystal');
  if (res & RES.RELIC) tags.push('Relic site');
  if (res & RES.LEY) tags.push('Ley line');
  if (world.tree[i]) tags.push('Trees');
  if (world.scorch[i] > 40) tags.push('Scorched');
  if (world.fire[i] > 0) tags.push('Burning');
  const elev = world.elev[i];
  const elevWord = elev > 200 ? 'High' : elev > 140 ? 'Rising' : elev > 100 ? 'Lowland' : 'Coastal';
  return {
    kind: 'tile',
    name: biome?.name || 'Land',
    x: tx,
    y: ty,
    tags,
    elev: elevWord,
    grass: world.grass[i],
    blurb: `${elevWord} ${biome?.name?.toLowerCase() || 'ground'}.`,
  };
}

export function describeSettlement(state, index) {
  const st = state.settlements[index];
  if (!st) return null;
  let pop = 0;
  const cr = state.creatures;
  for (let i = 0; i < state.hi; i++) if (cr.alive[i] === 1 && cr.civ[i] === st.faction) pop++;
  return { kind: 'settlement', ...st, pop, index };
}

export function setSelection(state, ids) {
  state.selected = ids.filter((id) => state.creatures.alive[id] === 1 && state.creatures.civ[id] === 0);
}

export function orderSelection(state, kind, x, y, target) {
  const cr = state.creatures;
  for (const id of state.selected) {
    if (cr.alive[id] !== 1 || cr.civ[id] !== 0) continue;
    if (kind === 'move') {
      cr.order[id] = 1;
      cr.ox[id] = x;
      cr.oy[id] = y;
    } else if (kind === 'attack' && target >= 0) {
      cr.order[id] = 2;
      cr.target[id] = target;
    }
  }
}

const RECRUIT_COST = { soldier: 18, ogre: 36, wolf: 14 };

export function recruitUnit(state) {
  const st = state.settlements[0];
  if (!st || st.razed) return { ok: false, reason: 'camp' };
  const spec = SPECIES_BY_ID[st.unit];
  const cost = RECRUIT_COST[st.unit] || 20;
  if (st.food < cost) return { ok: false, reason: 'food', cost };
  if (state.counts[spec.index] >= state.speciesCap[spec.index]) return { ok: false, reason: 'cap' };
  const id = spawn(state, spec.id, st.x + state.rng.range(-1.5, 1.5), st.y + state.rng.range(-1.5, 1.5), { civ: 0, force: true });
  if (id < 0) return { ok: false, reason: 'space' };
  st.food -= cost;
  logEvent(state, `${state.creatures.names[id]} joins ${st.name}.`, st.x, st.y);
  return { ok: true };
}

export function castSpeciesAbility(state, hooks) {
  const st = state.settlements[0];
  if (!st || st.razed) return { ok: false, reason: 'camp' };
  if (st.abilityCd > 0) return { ok: false, reason: 'cd', cd: st.abilityCd };
  const cr = state.creatures;
  const ids = [];
  for (let i = 0; i < state.hi; i++) if (cr.alive[i] === 1 && cr.civ[i] === 0) ids.push(i);
  if (!ids.length) return { ok: false, reason: 'units' };
  if (st.unit === 'soldier') {
    for (const id of ids) cr.buff[id] = 8;
    st.abilityCd = 24;
    logEvent(state, `Banner Call. The spears of ${st.name} strike harder.`, st.x, st.y);
    hooks?.fx?.('inspire', st.x, st.y, 1);
  } else if (st.unit === 'ogre') {
    const id0 = ids[0];
    const x = cr.x[id0];
    const y = cr.y[id0];
    for (let i = 0; i < state.hi; i++) {
      if (cr.alive[i] !== 1 || cr.civ[i] <= 0) continue;
      if (Math.hypot(cr.x[i] - x, cr.y[i] - y) < 3.6) {
        cr.hp[i] -= 16;
        cr.flash[i] = 0.2;
        if (cr.hp[i] <= 0) kill(state, i, 'slam', hooks);
      }
    }
    st.abilityCd = 22;
    pushFx(state, 'meteor', x, y, 3);
    logEvent(state, `The ground slams under the ogres.`, x, y);
    hooks?.fx?.('meteor', x, y, 2);
  } else {
    for (const id of ids) cr.haste[id] = 7;
    st.abilityCd = 18;
    reveal(state, cr.x[ids[0]], cr.y[ids[0]], 16);
    for (const id of ids) reveal(state, cr.x[id], cr.y[id], 8);
    logEvent(state, `The pack howls. Fog peels back and the hunt quickens.`, cr.x[ids[0]], cr.y[ids[0]]);
    hooks?.fx?.('howl', cr.x[ids[0]], cr.y[ids[0]], 1);
  }
  return { ok: true };
}

function reveal(state, x, y, rad) {
  const fog = state.world.fog;
  if (!fog) return;
  const { w, h } = state.world;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      if (dx * dx + dy * dy > rad * rad) continue;
      const tx = (x | 0) + dx;
      const ty = (y | 0) + dy;
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      fog[ty * w + tx] = 2;
    }
  }
  state.world.fogDirty = true;
}

function updateFog(state, full) {
  const fog = state.world.fog;
  if (!fog) return;
  const { w, h } = state.world;
  if (!full) {
    for (let i = 0; i < fog.length; i++) if (fog[i] === 2) fog[i] = 1;
  }
  const rad = state.playerSpecies === 'wolf' ? 11 : state.playerSpecies === 'ogre' ? 8 : 9;
  const cr = state.creatures;
  const st = state.settlements[0];
  if (st && !st.razed) reveal(state, st.x, st.y, rad);
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] === 1 && cr.civ[i] === 0) reveal(state, cr.x[i], cr.y[i], rad);
  }
  state.world.fogDirty = true;
}

function rivalAI(state, hooks) {
  const player = state.settlements[0];
  if (!player) return;
  let playerN = 0;
  const cr = state.creatures;
  for (let i = 0; i < state.hi; i++) if (cr.alive[i] === 1 && cr.civ[i] === 0) playerN++;
  for (let f = 1; f < state.settlements.length; f++) {
    const st = state.settlements[f];
    if (st.razed) continue;
    const units = [];
    for (let i = 0; i < state.hi; i++) if (cr.alive[i] === 1 && cr.civ[i] === f) units.push(i);
    const spec = SPECIES_BY_ID[st.unit];
    const cost = RECRUIT_COST[st.unit] || 20;
    if (st.food >= cost && units.length < (state.hard ? 16 : 12) && st.recruitCd <= 0 && state.counts[spec.index] < state.speciesCap[spec.index]) {
      const id = spawn(state, spec.id, st.x, st.y, { civ: f, force: true });
      if (id >= 0) {
        st.food -= cost;
        st.recruitCd = state.hard ? 6 : 9;
        units.push(id);
      }
    }
    let nearest = 999;
    let target = -1;
    for (let i = 0; i < state.hi; i++) {
      if (cr.alive[i] !== 1 || cr.civ[i] !== 0) continue;
      const d = Math.hypot(cr.x[i] - st.x, cr.y[i] - st.y);
      if (d < nearest) {
        nearest = d;
        target = i;
      }
    }
    const aggro = st.personality === 'Conqueror' ? 22 : st.personality === 'Isolationist' ? 9 : 15;
    const brave = units.length >= Math.max(2, playerN * (state.hard ? 0.6 : 0.85));
    if (target >= 0 && nearest < aggro && brave) {
      for (const id of units) {
        cr.order[id] = 2;
        cr.target[id] = target;
      }
      if (state.rng.chance(0.15)) logEvent(state, `${st.name} marches to war.`, st.x, st.y);
    } else {
      for (let k = 0; k < units.length; k++) {
        const id = units[k];
        if (k % 2 === 0) {
          cr.order[id] = 0;
          cr.action[id] = A.work;
        } else if (player && st.food > 50 && st.personality !== 'Isolationist') {
          cr.order[id] = 1;
          cr.ox[id] = player.x + state.rng.range(-2, 2);
          cr.oy[id] = player.y + state.rng.range(-2, 2);
        } else cr.order[id] = 0;
      }
    }
  }
  if (hooks) {
    /* ai is quiet unless it logs */
  }
}

function checkVictory(state, hooks) {
  const cr = state.creatures;
  const aliveBy = [0, 0, 0, 0];
  for (let i = 0; i < state.hi; i++) if (cr.alive[i] === 1 && cr.civ[i] >= 0) aliveBy[cr.civ[i]]++;
  for (let f = 0; f < state.settlements.length; f++) {
    if (!state.settlements[f].razed && aliveBy[f] === 0) {
      state.settlements[f].razed = true;
      logEvent(state, `${state.settlements[f].name} falls.`, state.settlements[f].x, state.settlements[f].y);
    }
  }
  const rivalsGone = state.settlements.slice(1).every((s) => s.razed);
  if (rivalsGone) {
    state.over = { win: true, text: `${state.settlements[0].name} holds the map. The other species are broken.` };
    hooks?.victory?.(state.over);
  } else if (state.settlements[0].razed) {
    state.over = { win: false, text: `${state.settlements[0].name} is gone. Your species loses the age.` };
    hooks?.victory?.(state.over);
  }
}

export function census(state) {
  return SPECIES.map((s, i) => ({ id: s.id, name: s.plural, n: state.counts[i], extinct: !!state.extinct[i] })).filter((s) => s.n || s.extinct);
}

export function snapshot(state) {
  const cr = state.creatures;
  const creatures = [];
  for (let i = 0; i < state.hi; i++) {
    if (cr.alive[i] !== 1) continue;
    creatures.push({
      species: cr.species[i],
      x: Math.round(cr.x[i] * 100) / 100,
      y: Math.round(cr.y[i] * 100) / 100,
      hp: cr.hp[i],
      hpMax: cr.hpMax[i],
      hunger: cr.hunger[i],
      energy: cr.energy[i],
      age: cr.age[i],
      t0: cr.t0[i],
      t1: cr.t1[i],
      t2: cr.t2[i],
      kills: cr.kills[i],
      civ: cr.civ[i],
      gender: cr.gender[i],
      name: cr.names[i],
    });
  }
  return {
    simTime: state.simTime,
    will: state.will,
    weather: state.weather,
    weatherT: state.weatherT,
    chronicle: state.chronicle.slice(0, 60),
    settlements: state.settlements,
    creatures,
    nextPrayer: state.nextPrayer,
    playerSpecies: state.playerSpecies,
    mode: state.mode,
    hard: state.hard,
  };
}

export function buildingKind(state, st) {
  if (!st || st.razed) return 'ruin';
  if (st.unit === 'wolf') return 'den';
  if (st.unit === 'ogre') return 'longhouse';
  return 'hut';
}

export { SEASONS };
