import { BIOME_ID, RES } from '../config/content.js';
import { createNoise } from '../core/noise.js';
import { createRng, formatSeed } from '../core/rng.js';
import { clamp, hash3, smoothstep } from '../core/util.js';
import { SEA_SHALLOW, classify, isWaterBiome } from './terrain.js';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function maskAt(x, y, w, h, shape, noise) {
  const nx = (x / (w - 1)) * 2 - 1;
  const ny = (y / (h - 1)) * 2 - 1;
  const d = Math.hypot(nx * 1.02, ny * 1.14);
  const radial = 1 - smoothstep(0.12, 0.96, d);
  if (shape === 'pangaea') return clamp(radial * 1.15, 0, 1);
  if (shape === 'archipelago') {
    const islands = noise.fbm(x * 0.09, y * 0.09, 4) * 0.5 + 0.5;
    return clamp((islands - 0.34) * 2.1 * (0.25 + radial), 0, 1);
  }
  if (shape === 'highlands') return clamp(0.72 + radial * 0.35, 0, 1);
  const bays = noise.fbm(x * 0.03 + 18, y * 0.03, 4);
  return clamp(radial * 1.02 + bays * 0.2 - 0.02, 0, 1);
}

function stampLine(res, w, h, x0, y0, x1, y1) {
  let x = x0 | 0;
  let y = y0 | 0;
  const dx = Math.abs(x1 - x);
  const dy = Math.abs(y1 - y);
  const sx = x < x1 ? 1 : -1;
  const sy = y < y1 ? 1 : -1;
  let err = dx - dy;
  for (let n = 0; n < w + h; n++) {
    if (x >= 0 && y >= 0 && x < w && y < h) res[y * w + x] |= RES.LEY;
    if (x === (x1 | 0) && y === (y1 | 0)) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

export async function generateWorld(opts, onProgress) {
  const seed = opts.seed >>> 0 || 1;
  const rng = createRng(seed >>> 0);
  const noise = createNoise(createRng((seed ^ 0x9e3779b9) >>> 0));
  const w = opts.size;
  const h = opts.size;
  const shape = opts.shape || 'continents';
  const n = w * h;
  const world = {
    seed,
    seedCode: formatSeed(seed),
    w,
    h,
    shape,
    sizeId: opts.sizeId || 'small',
    elev: new Uint8Array(n),
    moist: new Uint8Array(n),
    temp: new Uint8Array(n),
    biome: new Uint8Array(n),
    river: new Uint8Array(n),
    tree: new Uint8Array(n),
    grass: new Uint8Array(n),
    scorch: new Uint8Array(n),
    fire: new Uint8Array(n),
    res: new Uint8Array(n),
    bare: new Uint8Array(n),
    fog: opts.fog ? new Uint8Array(n) : null,
    dirty: new Set(),
    overviewDirty: false,
    maskDirty: false,
    sites: [],
  };

  const freq = 3.15 / w;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const warp = noise.fbm(x * freq * 1.4 + 3, y * freq * 1.4, 3) * 6;
      const sx = x + warp;
      const sy = y + noise.fbm(x * freq * 1.4 + 20, y * freq * 1.4, 3) * 6;
      let e = noise.fbm(sx * freq, sy * freq, 5) * 0.5 + 0.5;
      const ridge = 1 - Math.abs(noise.fbm(sx * freq * 2.1 + 4, sy * freq * 2.1, 3));
      e = e * 0.78 + ridge * 0.22;
      const msk = maskAt(x, y, w, h, shape, noise);
      if (shape === 'highlands') e = clamp(e * 0.62 + 0.3);
      else e = clamp(e * (0.28 + 0.86 * msk));
      let m = noise.fbm(x * freq * 1.3 + 80, y * freq * 1.3, 4) * 0.5 + 0.5;
      m = clamp(m * 0.85 + (1 - msk) * 0.08);
      const lat = Math.abs(y / (h - 1) - 0.5) * 2;
      let t = 1 - lat * 0.82;
      t -= Math.max(0, e - 0.42) * 0.95;
      t += noise.noise2(x * 0.02, y * 0.02) * 0.05;
      const i = y * w + x;
      world.elev[i] = (clamp(e, 0, 1) * 255) | 0;
      world.moist[i] = (clamp(m, 0, 1) * 255) | 0;
      world.temp[i] = (clamp(t, 0, 1) * 255) | 0;
    }
    if ((y & 3) === 0) {
      onProgress?.(y / h * 0.7);
      await delay(0);
    }
  }

  const classifyAll = () => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        world.biome[i] = classify(world.elev[i], world.moist[i], world.temp[i], world.river[i], x, y);
      }
    }
  };
  classifyAll();

  let land = 0;
  for (let i = 0; i < n; i++) if (!isWaterBiome(world.biome[i])) land++;
  if (land < n * 0.12) {
    for (let i = 0; i < n; i++) world.elev[i] = Math.min(255, world.elev[i] + 36);
    classifyAll();
  }

  carveRivers(world, rng);
  classifyAll();
  beachPass(world);
  scatterLife(world, rng);
  onProgress?.(1);
  return world;
}

function carveRivers(world, rng) {
  const { w, h, elev, moist, biome, river } = world;
  const sources = [];
  for (let i = 0; i < w * h; i += 5) {
    if (elev[i] > 176 && moist[i] > 120 && !isWaterBiome(biome[i])) sources.push(i);
  }
  for (let a = sources.length - 1; a > 0; a--) {
    const b = rng.int(a + 1);
    const tmp = sources[a];
    sources[a] = sources[b];
    sources[b] = tmp;
  }
  const picked = [];
  const minDist = Math.max(10, (w / 14) | 0);
  for (const s of sources) {
    const x = s % w;
    const y = (s / w) | 0;
    let ok = true;
    for (const p of picked) {
      const px = p % w;
      const py = (p / w) | 0;
      if ((x - px) ** 2 + (y - py) ** 2 < minDist * minDist) ok = false;
    }
    if (ok) picked.push(s);
    if (picked.length >= Math.max(4, (w / 18) | 0)) break;
  }
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  for (const s of picked) {
    let i = s;
    const seen = new Set();
    for (let step = 0; step < w * 2; step++) {
      if (seen.has(i)) {
        river[i] = 2;
        fillLake(world, i);
        break;
      }
      seen.add(i);
      if (biome[i] === BIOME_ID.ocean || biome[i] === BIOME_ID.shallows || elev[i] < SEA_SHALLOW) break;
      river[i] = river[i] === 2 ? 2 : 1;
      const x = i % w;
      const y = (i / w) | 0;
      let best = i;
      let be = elev[i];
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (elev[ni] < be) {
          be = elev[ni];
          best = ni;
        }
      }
      if (best === i) {
        river[i] = 2;
        fillLake(world, i);
        break;
      }
      i = best;
    }
  }
}

function fillLake(world, i) {
  const { w, h, elev, river } = world;
  const x = i % w;
  const y = (i / w) | 0;
  const level = elev[i] + 2;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy > 6) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (elev[ni] <= level + 4) river[ni] = 2;
    }
  }
}

function beachPass(world) {
  const { w, h, biome, elev, tree } = world;
  const next = new Uint8Array(biome);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (isWaterBiome(biome[i])) continue;
      if (elev[i] > 124) continue;
      let sea = false;
      for (let dy = -1; dy <= 1 && !sea; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const b = biome[(y + dy) * w + (x + dx)];
          if (b === BIOME_ID.ocean || b === BIOME_ID.shallows) sea = true;
        }
      }
      if (sea) {
        next[i] = BIOME_ID.beach;
        tree[i] = 0;
      }
    }
  }
  world.biome.set(next);
}

function scatterLife(world, rng) {
  const { w, h, biome, tree, grass, res, moist, elev } = world;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const b = biome[i];
      const hv = hash3(x, y, 11);
      if (b === BIOME_ID.forest) tree[i] = hv % 5 === 0 ? 0 : 1 + (hv % 3);
      else if (b === BIOME_ID.jungle) tree[i] = hv % 6 === 0 ? 0 : hv % 2 === 0 ? 4 : 7;
      else if (b === BIOME_ID.taiga) tree[i] = hv % 4 === 0 ? 0 : hv % 3 === 0 ? 8 : 3;
      else if (b === BIOME_ID.swamp) tree[i] = hv % 3 === 0 ? 6 : 0;
      else if (b === BIOME_ID.savanna) tree[i] = hv % 8 === 0 ? 5 : 0;
      else if (b === BIOME_ID.grass) tree[i] = hv % 28 === 0 ? 1 : 0;
      else tree[i] = 0;

      if (isWaterBiome(b)) grass[i] = 0;
      else if (b === BIOME_ID.desert) grass[i] = 8;
      else if (b === BIOME_ID.savanna) grass[i] = 100;
      else if (b === BIOME_ID.beach || b === BIOME_ID.mountain || b === BIOME_ID.snow || b === BIOME_ID.volcanic) grass[i] = 24;
      else grass[i] = 220;

      if (!isWaterBiome(b)) {
        if ((b === BIOME_ID.grass || b === BIOME_ID.savanna) && moist[i] > 150 && hv % 3 === 0) res[i] |= RES.FERTILE;
        if ((b === BIOME_ID.mountain || b === BIOME_ID.snow) && hv % 4 === 0) res[i] |= RES.STONE;
        if (b === BIOME_ID.mountain && hv % 9 === 0) res[i] |= RES.IRON;
        if (elev[i] > 160 && hv % 19 === 0) res[i] |= RES.GOLD;
        if (hv % 37 === 0 && b !== BIOME_ID.beach) res[i] |= RES.MANA;
      }
    }
  }

  const landTiles = [];
  for (let i = 0; i < w * h; i++) if (!isWaterBiome(biome[i]) && biome[i] !== BIOME_ID.snow) landTiles.push(i);
  const relics = [];
  for (let k = 0; k < 5 && landTiles.length; k++) {
    const i = landTiles[rng.int(landTiles.length)];
    const x = i % w;
    const y = (i / w) | 0;
    if (relics.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 > 18 * 18)) {
      res[i] |= RES.RELIC;
      relics.push({ x, y });
    }
  }

  const nex = [];
  for (let k = 0; k < 6 && landTiles.length; k++) {
    const i = landTiles[rng.int(landTiles.length)];
    const x = i % w;
    const y = (i / w) | 0;
    if (nex.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 > (w / 6) ** 2)) nex.push({ x, y });
  }
  for (let k = 0; k < nex.length; k++) {
    const a = nex[k];
    const b = nex[(k + 1) % nex.length];
    stampLine(res, w, h, a.x, a.y, b.x, b.y);
    res[a.y * w + a.x] |= RES.MANA;
  }

  const sites = [];
  for (let y = 8; y < h - 8; y += 2) {
    for (let x = 8; x < w - 8; x += 2) {
      const i = y * w + x;
      const b = biome[i];
      if (b !== BIOME_ID.grass && b !== BIOME_ID.savanna && b !== BIOME_ID.forest) continue;
      if (world.river[i]) continue;
      let waterD = 99;
      for (let dy = -12; dy <= 12 && waterD > 2; dy += 2) {
        for (let dx = -12; dx <= 12; dx += 2) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const nb = biome[ny * w + nx];
          if (nb === BIOME_ID.shallows || nb === BIOME_ID.river || nb === BIOME_ID.lake) {
            const d = Math.hypot(dx, dy);
            if (d < waterD) waterD = d;
          }
        }
      }
      if (waterD < 3 || waterD > 14) continue;
      const fertile = res[i] & RES.FERTILE ? 2 : 0;
      sites.push({ x, y, score: 20 - waterD + fertile + (b === BIOME_ID.grass ? 3 : 0) });
    }
  }
  sites.sort((a, b) => b.score - a.score);
  const chosen = [];
  const gap = Math.max(16, (w / 5) | 0);
  for (const s of sites) {
    if (chosen.every((c) => (c.x - s.x) ** 2 + (c.y - s.y) ** 2 >= gap * gap)) chosen.push(s);
    if (chosen.length >= 6) break;
  }
  if (!chosen.length) {
    for (let i = 0; i < w * h; i += 17) {
      if (!isWaterBiome(biome[i]) && biome[i] !== BIOME_ID.mountain) {
        chosen.push({ x: i % w, y: (i / w) | 0, score: 0 });
        break;
      }
    }
  }
  world.sites = chosen;
}
