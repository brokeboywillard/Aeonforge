import { BIOMES, BIOME_ID, CHUNK, RES, TILE } from '../config/content.js';
import { clamp, commitBuffer, hash3, makeBuffer, packColor, shadeColor } from '../core/util.js';

export const SEA_DEEP = 70;
export const SEA_SHALLOW = 94;
const BAYER = new Uint8Array([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);
const TREE_PAD = 32;

const PAL = BIOMES.map((b) => b.colors.map((c) => packColor(c[0], c[1], c[2])));

export function isWaterBiome(id) {
  return !!BIOMES[id]?.water;
}

export function classify(elev, moist, temp, river, x, y) {
  if (river === 2 && elev >= SEA_SHALLOW) return BIOME_ID.lake;
  if (river === 1 && elev >= SEA_SHALLOW) return BIOME_ID.river;
  if (elev < SEA_DEEP) return BIOME_ID.ocean;
  if (elev < SEA_SHALLOW) return BIOME_ID.shallows;
  if (elev > 178 && temp > 186 && hash3(x, y, 9) % 6 === 0) return BIOME_ID.volcanic;
  if (elev > 216 && temp < 150) return BIOME_ID.snow;
  if (elev > 198) return temp < 120 ? BIOME_ID.snow : BIOME_ID.mountain;
  if (temp < 80) return moist > 125 ? BIOME_ID.taiga : BIOME_ID.tundra;
  if (temp < 112 && moist > 140) return BIOME_ID.taiga;
  if (temp < 102) return BIOME_ID.tundra;
  if (moist < 72 && temp > 148) return BIOME_ID.desert;
  if (moist < 108 && temp > 138) return BIOME_ID.savanna;
  if (moist > 200 && elev < 168) return BIOME_ID.swamp;
  if (moist > 170 && temp > 172) return BIOME_ID.jungle;
  if (moist > 136) return BIOME_ID.forest;
  return BIOME_ID.grass;
}

function idx(world, x, y) {
  return y * world.w + x;
}

export function recomputeTile(world, x, y) {
  if (x < 0 || y < 0 || x >= world.w || y >= world.h) return;
  const i = idx(world, x, y);
  let biome = classify(world.elev[i], world.moist[i], world.temp[i], world.river[i], x, y);
  if (!isWaterBiome(biome) && world.river[i] === 0 && world.elev[i] < 122) {
    let sea = false;
    for (let dy = -1; dy <= 1 && !sea; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
        const nb = world.biome[ny * world.w + nx];
        if (nb === BIOME_ID.ocean || nb === BIOME_ID.shallows) sea = true;
      }
    }
    if (sea && world.elev[i] < 120) biome = BIOME_ID.beach;
  }
  world.biome[i] = biome;
  if (isWaterBiome(biome)) {
    world.tree[i] = 0;
    world.grass[i] = 0;
  }
}

export function refreshArea(world, x, y, r) {
  for (let pass = 0; pass < 2; pass++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) recomputeTile(world, x + dx, y + dy);
    }
  }
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      markDirty(world, tx, ty);
    }
  }
  world.overviewDirty = true;
  world.maskDirty = true;
}

export function markDirty(world, tx, ty) {
  const cx = Math.floor(tx / CHUNK);
  const cy = Math.floor(ty / CHUNK);
  world.dirty.add(`${cx},${cy}`);
}

export function paintBrush(world, tx, ty, mode, radius) {
  const r = radius | 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + r) continue;
      const x = tx + dx;
      const y = ty + dy;
      if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
      const i = idx(world, x, y);
      if (mode === 'raise') world.elev[i] = Math.min(255, world.elev[i] + 20);
      else if (mode === 'lower') world.elev[i] = Math.max(0, world.elev[i] - 20);
      else if (mode === 'sea') {
        world.elev[i] = Math.min(world.elev[i], 62);
        world.river[i] = 0;
        world.tree[i] = 0;
        world.fire[i] = 0;
      } else if (mode === 'forest') {
        if (world.elev[i] > SEA_SHALLOW) {
          world.moist[i] = Math.max(world.moist[i], 176);
          world.tree[i] = 1 + (hash3(x, y, 2) % 3);
          world.grass[i] = 230;
          world.scorch[i] = 0;
        }
      } else if (mode === 'scorch') {
        world.scorch[i] = 255;
        world.tree[i] = 0;
        world.fire[i] = world.elev[i] > SEA_SHALLOW ? 8 : 0;
        world.grass[i] = 0;
      }
      if (world.elev[i] < SEA_SHALLOW) world.river[i] = 0;
    }
  }
  refreshArea(world, tx, ty, r + 1);
}

function landColor(world, x, y) {
  const b = world.biome[y * world.w + x];
  const pals = PAL[b];
  return pals[hash3(x, y, 1) % pals.length];
}

function paintTile(px, stride, world, wx, wy, ox, oy) {
  const i = wy * world.w + wx;
  const biome = world.biome[i];
  const water = isWaterBiome(biome);
  const elev = world.elev[i];
  const eW = wx > 0 ? world.elev[i - 1] : elev;
  const eN = wy > 0 ? world.elev[i - world.w] : elev;
  const eS = wy < world.h - 1 ? world.elev[i + world.w] : elev;
  const diff = (elev - eW) * 0.55 + (elev - eN) * 0.85;
  let light = clamp(0.8 + diff * 0.018, 0.52, 1.34);
  const avg = (eW + eN + eS + (wx < world.w - 1 ? world.elev[i + 1] : elev)) / 4;
  if (elev + 7 < avg) light *= 0.8;
  const scorch = world.scorch[i];
  const fire = world.fire[i];
  const base = landColor(world, wx, wy);
  let edgeX = 0;
  let edgeY = 0;
  let edgeD = 99;
  if (wx > 0) edgeD = 0;
  const neighbors = [
    [wx - 1, wy, 0],
    [wx + 1, wy, 1],
    [wx, wy - 1, 2],
    [wx, wy + 1, 3],
  ];
  for (let py = 0; py < TILE; py++) {
    for (let px0 = 0; px0 < TILE; px0++) {
      let col = base;
      let nr = wx;
      let ny = wy;
      let nd = 99;
      const dl = px0;
      const dr = 15 - px0;
      const du = py;
      const dd = 15 - py;
      if (dl < 4 && dl < nd && wx > 0) {
        nd = dl;
        nr = wx - 1;
        ny = wy;
      }
      if (dr < 4 && dr < nd && wx < world.w - 1) {
        nd = dr;
        nr = wx + 1;
        ny = wy;
      }
      if (du < 4 && du < nd && wy > 0) {
        nd = du;
        nr = wx;
        ny = wy - 1;
      }
      if (dd < 4 && dd < nd && wy < world.h - 1) {
        nd = dd;
        nr = wx;
        ny = wy + 1;
      }
      if (nd < 4 && world.biome[ny * world.w + nr] !== biome) {
        const bay = BAYER[((py & 3) << 2) + (px0 & 3)];
        if (bay < 8) col = landColor(world, nr, ny);
      }
      const j = (hash3(wx, wy, px0 + py * 16) & 15) - 7;
      let r = clamp((col & 255) + j, 0, 255);
      let g = clamp(((col >>> 8) & 255) + j, 0, 255);
      let b = clamp(((col >>> 16) & 255) + ((j * 2) / 3) | 0, 0, 255);
      if (!water && (biome === BIOME_ID.grass || biome === BIOME_ID.forest || biome === BIOME_ID.savanna)) {
        const h = hash3(wx * 3 + px0, wy * 5 + py, 4);
        if (h % 11 === 0 && py < 10) {
          g = Math.min(255, g + 28);
          r = Math.max(0, r - 8);
        }
        if (h % 97 === 0) {
          r = 220;
          g = 86;
          b = 120;
        } else if (h % 89 === 0) {
          r = 230;
          g = 200;
          b = 70;
        }
      }
      if (biome === BIOME_ID.desert && (hash3(wx, wy, px0 * 13 + py) & 31) === 0) {
        r = Math.max(0, r - 30);
        g = Math.max(0, g - 24);
      }
      if (biome === BIOME_ID.mountain && py > 11 && elev > eS + 14) {
        r = 62;
        g = 58;
        b = 54;
        if (py === 11) {
          r = 168;
          g = 160;
          b = 150;
        }
      }
      if ((biome === BIOME_ID.snow || (biome === BIOME_ID.mountain && elev > 208)) && py < 5) {
        r = (r + 250) >> 1;
        g = (g + 252) >> 1;
        b = (b + 255) >> 1;
      }
      if (biome === BIOME_ID.volcanic && py > 8 && (hash3(wx, wy, py) & 7) === 0) {
        r = 255;
        g = 90 + ((px0 * 13) & 40);
        b = 30;
      }
      if (water) {
        const west = wx > 0 && !isWaterBiome(world.biome[wy * world.w + wx - 1]);
        const east = wx + 1 < world.w && !isWaterBiome(world.biome[wy * world.w + wx + 1]);
        const north = wy > 0 && !isWaterBiome(world.biome[(wy - 1) * world.w + wx]);
        const south = wy + 1 < world.h && !isWaterBiome(world.biome[(wy + 1) * world.w + wx]);
        if ((west && px0 === 0) || (east && px0 === 15) || (north && py === 0) || (south && py === 15)) {
          r = 214;
          g = 232;
          b = 238;
        } else if ((((px0 + wy * 3) & 7) === 0) && py > 3 && py < 13) {
          r = Math.min(255, r + 18);
          g = Math.min(255, g + 22);
          b = Math.min(255, b + 18);
        }
      }
      if (scorch > 40 && !water) {
        const t = scorch / 255;
        r = (r * (1 - t) + 42 * t) | 0;
        g = (g * (1 - t) + 36 * t) | 0;
        b = (b * (1 - t) + 32 * t) | 0;
      }
      if (fire > 0 && ((px0 + py) & 3) === 0) {
        r = 255;
        g = 120 + ((hash3(wx, wy, px0) & 31));
        b = 30;
      }
      if (!water && py > 12 && (world.res[i] & RES.FERTILE) && (px0 & 3) === 0) {
        g = Math.min(255, g + 20);
      }
      r = clamp(r * light, 0, 255);
      g = clamp(g * light, 0, 255);
      b = clamp(b * light, 0, 255);
      px[(oy + py) * stride + ox + px0] = packColor(r, g, b);
    }
  }
  if (!water) stampResource(px, stride, world.res[i], ox, oy, wx, wy);
}

function nearLand(world, x, y) {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
      if (!isWaterBiome(world.biome[ny * world.w + nx])) return true;
    }
  }
  return false;
}

function stampResource(px, stride, res, ox, oy, wx, wy) {
  const put = (x, y, c) => {
    if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
    px[(oy + y) * stride + ox + x] = c;
  };
  if (res & RES.GOLD) {
    put(12, 12, packColor(255, 210, 70));
    put(13, 12, packColor(230, 170, 40));
    put(12, 13, packColor(255, 230, 120));
  } else if (res & RES.IRON) {
    put(3, 12, packColor(150, 170, 190));
    put(4, 13, packColor(90, 110, 130));
  } else if (res & RES.STONE) {
    put(2, 12, packColor(140, 136, 128));
    put(3, 13, packColor(100, 96, 90));
  }
  if (res & RES.MANA) {
    put(8, 8, packColor(120, 255, 240));
    put(7, 8, packColor(70, 180, 255));
    put(9, 8, packColor(180, 140, 255));
    put(8, 7, packColor(200, 255, 255));
  }
  if (res & RES.RELIC) {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      put(8 + Math.round(Math.cos(ang) * 5), 8 + Math.round(Math.sin(ang) * 5), packColor(180, 170, 150));
    }
    put(8, 8, packColor(255, 220, 120));
  }
  if (res & RES.LEY) {
    const c = packColor(170, 90, 255);
    put(hash3(wx, wy, 1) & 7, 8, c);
    put(8, hash3(wx, wy, 2) & 7, packColor(120, 60, 220));
  }
}

export function bakeGroundChunk(world, cx, cy) {
  const size = CHUNK * TILE;
  const buf = makeBuffer(size, size);
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  for (let ty = 0; ty < CHUNK; ty++) {
    const wy = y0 + ty;
    if (wy < 0 || wy >= world.h) continue;
    for (let tx = 0; tx < CHUNK; tx++) {
      const wx = x0 + tx;
      if (wx < 0 || wx >= world.w) continue;
      paintTile(buf.px, size, world, wx, wy, tx * TILE, ty * TILE);
    }
  }
  return commitBuffer(buf);
}

function plot(px, w, h, x, y, col) {
  if ((x | 0) !== x) x = x | 0;
  if ((y | 0) !== y) y = y | 0;
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  px[y * w + x] = col;
}

function blob(px, w, h, cx, cy, rx, ry, col) {
  const rrx = rx < 1 ? 1 : rx;
  const rry = ry < 1 ? 1 : ry;
  for (let y = -rry; y <= rry; y++) {
    for (let x = -rrx; x <= rrx; x++) {
      if ((x * x) / (rrx * rrx) + (y * y) / (rry * rry) <= 1) plot(px, w, h, cx + x, cy + y, col);
    }
  }
}

function drawTree(px, w, h, x, y, variant, salt) {
  const trunk = packColor(92, 58, 32);
  const dark = packColor(16, 42, 22);
  const leaf = packColor(46 + (salt % 20), 120 + (salt % 30), 48);
  const leaf2 = packColor(28, 86, 34);
  const hi = packColor(150, 200, 90);
  if (variant === 6) {
    plot(px, w, h, x, y, trunk);
    plot(px, w, h, x, y - 1, trunk);
    plot(px, w, h, x, y - 2, trunk);
    plot(px, w, h, x, y - 3, trunk);
    plot(px, w, h, x - 2, y - 4, packColor(70, 60, 50));
    plot(px, w, h, x + 2, y - 5, packColor(70, 60, 50));
    plot(px, w, h, x + 3, y - 5, packColor(70, 60, 50));
    return;
  }
  if (variant === 4) {
    for (let k = 0; k < 10; k++) plot(px, w, h, x + ((k > 6 ? 1 : 0)), y - k, trunk);
    const c = packColor(30, 120, 48);
    for (let a = -5; a <= 5; a++) {
      plot(px, w, h, x + a, y - 10, c);
      plot(px, w, h, x + a, y - 11, packColor(20, 90, 36));
      if ((a & 1) === 0) plot(px, w, h, x + a, y - 12 - (a & 1), hi);
    }
    return;
  }
  if (variant === 5) {
    for (let k = 0; k < 7; k++) plot(px, w, h, x, y - k, trunk);
    blob(px, w, h, x, y - 9, 8, 3, dark);
    blob(px, w, h, x, y - 10, 7, 2, leaf2);
    blob(px, w, h, x - 2, y - 11, 3, 1, hi);
    return;
  }
  if (variant === 3 || variant === 8) {
    for (let k = 0; k < 4; k++) plot(px, w, h, x, y - k, trunk);
    for (let row = 0; row < 10; row++) {
      const half = 6 - Math.floor(row * 0.55);
      const col = row > 7 ? packColor(20, 70, 40) : row & 1 ? leaf : leaf2;
      for (let dx = -half; dx <= half; dx++) plot(px, w, h, x + dx, y - 4 - row, col);
    }
    if (variant === 8) {
      plot(px, w, h, x, y - 14, packColor(240, 248, 255));
      plot(px, w, h, x - 1, y - 12, packColor(230, 240, 250));
      plot(px, w, h, x + 1, y - 11, packColor(230, 240, 250));
    }
    return;
  }
  if (variant === 7) {
    for (let k = 0; k < 5; k++) plot(px, w, h, x, y - k, packColor(70, 48, 32));
    blob(px, w, h, x, y - 10, 8, 7, dark);
    blob(px, w, h, x - 1, y - 11, 7, 6, packColor(16, 100, 48));
    blob(px, w, h, x - 3, y - 13, 3, 2, packColor(80, 170, 70));
    blob(px, w, h, x + 3, y - 8, 3, 2, leaf2);
    return;
  }
  for (let k = 0; k < 5; k++) {
    plot(px, w, h, x, y - k, trunk);
    if (variant === 2) plot(px, w, h, x + 1, y - k, packColor(70, 44, 26));
  }
  const rx = variant === 2 ? 6 : 7;
  const ry = variant === 2 ? 8 : 6;
  blob(px, w, h, x, y - 9, rx + 1, ry + 1, dark);
  blob(px, w, h, x, y - 10, rx, ry, leaf2);
  blob(px, w, h, x - 1, y - 12, rx - 2, ry - 2, leaf);
  blob(px, w, h, x - 2, y - 13, 2, 2, hi);
}

export function bakeTreeChunk(world, cx, cy) {
  const size = CHUNK * TILE;
  const buf = makeBuffer(size, size + TREE_PAD);
  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  for (let ty = 0; ty < CHUNK; ty++) {
    const wy = y0 + ty;
    if (wy < 0 || wy >= world.h) continue;
    for (let tx = 0; tx < CHUNK; tx++) {
      const wx = x0 + tx;
      if (wx < 0 || wx >= world.w) continue;
      const t = world.tree[wy * world.w + wx];
      if (!t || world.fire[wy * world.w + wx] > 4) continue;
      const feetX = tx * TILE + 8;
      const feetY = TREE_PAD + ty * TILE + 13;
      drawTree(buf.px, buf.w, buf.h, feetX, feetY, t, hash3(wx, wy, 5));
    }
  }
  return commitBuffer(buf);
}

export function bakeOverview(world, pxPer) {
  const w = world.w * pxPer;
  const h = world.h * pxPer;
  const buf = makeBuffer(w, h);
  for (let y = 0; y < world.h; y++) {
    for (let x = 0; x < world.w; x++) {
      const i = y * world.w + x;
      const biome = world.biome[i];
      let col = PAL[biome][0];
      const eW = x > 0 ? world.elev[i - 1] : world.elev[i];
      const eN = y > 0 ? world.elev[i - world.w] : world.elev[i];
      const light = clamp(0.82 + (world.elev[i] - eW) * 0.01 + (world.elev[i] - eN) * 0.014, 0.55, 1.3);
      col = shadeColor(col, light);
      if (world.scorch[i] > 80) col = shadeColor(packColor(50, 42, 36), 1);
      for (let py = 0; py < pxPer; py++) {
        for (let px = 0; px < pxPer; px++) {
          buf.px[(y * pxPer + py) * w + x * pxPer + px] = col;
        }
      }
      if (world.tree[i]) {
        const green = packColor(24, 90, 40);
        const cx = x * pxPer + (pxPer >> 1);
        const cy = y * pxPer + (pxPer >> 1);
        if (cx >= 0 && cy >= 0 && cx < w && cy < h) buf.px[cy * w + cx] = green;
        if (cy > 0) buf.px[(cy - 1) * w + cx] = packColor(16, 64, 28);
      }
    }
  }
  return commitBuffer(buf);
}

export function bakeMask(world, kind) {
  const buf = makeBuffer(world.w, world.h);
  for (let y = 0; y < world.h; y++) {
    for (let x = 0; x < world.w; x++) {
      const water = isWaterBiome(world.biome[y * world.w + x]);
      let a = 0;
      if (kind === 'water') a = water ? 255 : 0;
      else if (kind === 'land') a = water ? 0 : 255;
      else if (kind === 'shore') a = water && nearLand(world, x, y) ? 230 : 0;
      buf.px[y * world.w + x] = packColor(255, 255, 255, a);
    }
  }
  return commitBuffer(buf);
}

export function bakeFog(world) {
  const buf = makeBuffer(world.w, world.h);
  for (let y = 0; y < world.h; y++) {
    for (let x = 0; x < world.w; x++) {
      const f = world.fog ? world.fog[y * world.w + x] : 2;
      const n = hash3(x, y, 6) & 15;
      if (f === 0) buf.px[y * world.w + x] = packColor(176 + n, 150 + (n >> 1), 112, 255);
      else if (f === 1) buf.px[y * world.w + x] = packColor(12, 10, 8, 150);
      else buf.px[y * world.w + x] = packColor(0, 0, 0, 0);
    }
  }
  return commitBuffer(buf);
}

export const TREE_OFFSET = TREE_PAD;

export function overviewScale(world) {
  if (world.w <= 128) return 4;
  if (world.w <= 256) return 3;
  return 2;
}
