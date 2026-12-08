import { SPECIES } from '../config/content.js';
import { commitBuffer, makeBuffer, packColor } from '../core/util.js';

const CELL = 48;
const FRAMES = 13;

function plot(s, x, y, col) {
  x |= 0;
  y |= 0;
  if (x < 0 || y < 0 || x >= s.w || y >= s.h || (col >>> 24) === 0) return;
  s.px[y * s.w + x] = col;
}

function ellipse(s, cx, cy, rx, ry, col) {
  if (rx < 0.5 || ry < 0.5) return;
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) plot(s, cx + x, cy + y, col);
    }
  }
}

function rect(s, x, y, w, h, col) {
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) plot(s, x + xx, y + yy, col);
  }
}

function outline(s, col) {
  const copy = new Uint32Array(s.px);
  const w = s.w;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < w; x++) {
      if (copy[y * w + x] >>> 24) continue;
      let hit = false;
      for (let dy = -1; dy <= 1 && !hit; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= s.h) continue;
          if (copy[yy * w + xx] >>> 24) hit = true;
        }
      }
      if (hit) s.px[y * w + x] = col;
    }
  }
}

function shadow(s, rx = 8) {
  for (let y = -2; y <= 2; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx) + (y * y) / 4 > 1) continue;
      const px = 24 + x;
      const py = 43 + y;
      if (px < 0 || py < 0 || px >= s.w || py >= s.h) continue;
      if ((s.px[py * s.w + px] >>> 24) === 0) s.px[py * s.w + px] = packColor(0, 0, 0, 78);
    }
  }
}

function blank() {
  return { w: CELL, h: CELL, px: new Uint32Array(CELL * CELL) };
}

function phaseOf(anim, frame) {
  if (anim === 'walk') return (frame / 6) * Math.PI * 2;
  if (anim === 'attack') return frame * 1.2;
  if (anim === 'idle') return frame * 0.6;
  return 0;
}

function paintQuad(s, spec, anim, frame) {
  const c = spec.colors;
  const body = packColor(c.body[0], c.body[1], c.body[2]);
  const belly = packColor(c.belly[0], c.belly[1], c.belly[2]);
  const accent = packColor(c.accent[0], c.accent[1], c.accent[2]);
  const phase = phaseOf(anim, frame);
  const dead = anim === 'death';
  const bob = dead ? 6 : Math.sin(phase) * (spec.bob || 0.4) * (anim === 'idle' ? 0.4 : 1);
  const leg = dead ? 0 : Math.sin(phase);
  const lunge = anim === 'attack' ? 4 + frame * 2 : 0;
  const cx = 22 + lunge;
  const foot = 40 + (dead ? 2 : 0);
  const legLen = dead ? 2 : spec.legs;
  const swing = Math.round(leg * (2 + spec.legs * 0.25));
  rect(s, cx - 6, foot - legLen, 3, legLen, accent);
  rect(s, cx + 3, foot - legLen, 3, legLen, accent);
  rect(s, cx - 6 - swing, foot - legLen, 3, legLen, accent);
  rect(s, cx + 3 + swing, foot - legLen, 3, legLen, accent);
  if (spec.tail) {
    const ty = Math.round(Math.sin(phase + 1) * 2);
    for (let i = 0; i < spec.tail; i++) plot(s, cx - 8 - i, foot - 8 + ty + (i > 3 ? -1 : 0), body);
  }
  const rx = spec.wool ? 11 : spec.hump ? 10 : 9;
  const ry = dead ? 4 : spec.wool ? 8 : spec.hump ? 7 : 6;
  ellipse(s, cx, foot - 8 + bob, rx, ry, body);
  ellipse(s, cx + 1, foot - 7 + bob, rx - 3, ry - 2, belly);
  if (spec.hump) ellipse(s, cx - 2, foot - 14 + bob, 5, 4, body);
  const headX = cx + (spec.snout > 4 ? 8 : 7);
  const headY = foot - 12 + bob - (spec.ears > 8 ? 1 : 0);
  ellipse(s, headX, headY, spec.wool ? 4 : 4, dead ? 3 : 4, spec.wool ? accent : body);
  if (spec.snout) ellipse(s, headX + 3, headY + 1, spec.snout, 2, spec.wool ? accent : belly);
  if (spec.ears) {
    const eh = spec.ears;
    rect(s, headX - 3, headY - eh, 2, eh, body);
    rect(s, headX + 2, headY - eh, 2, eh, body);
    if (eh > 6) {
      plot(s, headX - 3, headY - eh + 1, packColor(230, 170, 170));
      plot(s, headX + 2, headY - eh + 1, packColor(230, 170, 170));
    }
  }
  if (spec.antler) {
    plot(s, headX - 2, headY - 5, accent);
    plot(s, headX - 3, headY - 6, accent);
    plot(s, headX - 4, headY - 6, accent);
    plot(s, headX + 2, headY - 5, accent);
    plot(s, headX + 3, headY - 6, accent);
    plot(s, headX + 4, headY - 6, accent);
  }
  if (spec.tusk) {
    plot(s, headX + 4, headY + 3, packColor(236, 230, 210));
    plot(s, headX + 5, headY + 4, packColor(236, 230, 210));
  }
  if (spec.spots) {
    plot(s, cx - 2, foot - 9 + bob, accent);
    plot(s, cx + 3, foot - 7 + bob, accent);
    plot(s, cx + 1, foot - 11 + bob, accent);
  }
  outline(s, packColor(24, 16, 14));
  plot(s, headX + 1, headY - 1, packColor(250, 248, 240));
  plot(s, headX + 2, headY - 1, packColor(20, 16, 16));
  if (anim === 'attack') plot(s, headX + 5, headY + 1, packColor(90, 16, 16));
  shadow(s, spec.wool ? 10 : 8);
}

function paintHuman(s, spec, anim, frame) {
  const c = spec.colors;
  const skin = packColor(c.body[0], c.body[1], c.body[2]);
  const cloth = packColor(c.cloth[0], c.cloth[1], c.cloth[2]);
  const hair = packColor(c.hair[0], c.hair[1], c.hair[2]);
  const accent = packColor(c.accent[0], c.accent[1], c.accent[2]);
  const phase = phaseOf(anim, frame);
  const dead = anim === 'death';
  const bob = dead ? 5 : Math.sin(phase * 2) * 0.8;
  const swing = dead ? 0 : Math.round(Math.sin(phase) * (spec.ogre ? 3 : 2));
  const lunge = anim === 'attack' ? 5 : 0;
  const ogre = !!spec.ogre;
  const cx = (ogre ? 20 : 22) + lunge;
  const scale = ogre ? 1.35 : 1;
  const foot = 41;
  const legH = Math.round((ogre ? 8 : 7) * (dead ? 0.4 : 1));
  rect(s, cx - 3 - swing, foot - legH, ogre ? 4 : 3, legH, packColor(50, 46, 70));
  rect(s, cx + 2 + swing, foot - legH, ogre ? 4 : 3, legH, packColor(50, 46, 70));
  const bodyH = Math.round((ogre ? 12 : 9) * scale * (dead ? 0.7 : 1));
  const bodyW = ogre ? 12 : 8;
  rect(s, cx - (bodyW >> 1), foot - legH - bodyH + bob, bodyW, bodyH, cloth);
  rect(s, cx - 2, foot - legH - 3 + bob, 4, 3, accent);
  const armH = ogre ? 8 : 6;
  rect(s, cx - (bodyW >> 1) - 2, foot - legH - bodyH + 2 + bob - swing, 2, armH, skin);
  rect(s, cx + (bodyW >> 1), foot - legH - bodyH + 2 + bob + swing, 2, armH, skin);
  const headR = ogre ? 5 : 4;
  const headY = foot - legH - bodyH - headR + 1 + bob;
  ellipse(s, cx, headY, headR, headR, skin);
  ellipse(s, cx, headY - 2, headR, 3, hair);
  if (ogre) {
    plot(s, cx - 3, headY - 1, packColor(230, 220, 180));
    plot(s, cx + 3, headY + 2, packColor(230, 220, 180));
    rect(s, cx + 8 + swing, foot - 16 + bob, 3, 12, packColor(110, 74, 40));
  }
  if (spec.spear) {
    const sy = foot - 20 + bob - (anim === 'attack' ? 4 : 0);
    rect(s, cx + 8 + lunge, sy, 1, 18, packColor(120, 84, 48));
    plot(s, cx + 8 + lunge, sy, packColor(200, 200, 210));
    plot(s, cx + 7 + lunge, sy + 1, packColor(180, 180, 190));
  }
  outline(s, packColor(28, 18, 16));
  plot(s, cx + 1, headY - 1, packColor(250, 250, 250));
  plot(s, cx + 2, headY - 1, packColor(20, 16, 16));
  if (anim === 'attack' && !spec.spear) plot(s, cx + headR, headY, packColor(80, 20, 16));
  shadow(s, ogre ? 11 : 7);
}

function paintFish(s, spec, anim, frame) {
  const c = spec.colors;
  const body = packColor(c.body[0], c.body[1], c.body[2]);
  const belly = packColor(c.belly[0], c.belly[1], c.belly[2]);
  const phase = phaseOf(anim, frame);
  const wiggle = anim === 'death' ? 2 : Math.round(Math.sin(phase) * 3);
  ellipse(s, 24, 30, 10, 5, body);
  ellipse(s, 24, 31, 7, 3, belly);
  for (let i = 0; i < 5; i++) plot(s, 12 - i, 30 + wiggle + (i % 2), body);
  plot(s, 8, 28 + wiggle, body);
  plot(s, 8, 32 + wiggle, body);
  plot(s, 30, 24, body);
  outline(s, packColor(12, 40, 50));
  plot(s, 30, 29, packColor(250, 250, 240));
  plot(s, 31, 29, packColor(16, 16, 20));
  shadow(s, 7);
}

function paintBird(s, spec, anim, frame) {
  const c = spec.colors;
  const body = packColor(c.body[0], c.body[1], c.body[2]);
  const belly = packColor(c.belly[0], c.belly[1], c.belly[2]);
  const beak = packColor(c.accent[0], c.accent[1], c.accent[2]);
  const phase = phaseOf(anim, frame);
  const flap = anim === 'death' ? 2 : Math.round(Math.sin(phase) * 4);
  const y = anim === 'death' ? 34 : 26;
  ellipse(s, 24, y, 6, 4, body);
  ellipse(s, 24, y + 1, 4, 2, belly);
  for (let i = 0; i < 7; i++) {
    plot(s, 24 - i, y - flap - (i > 3 ? 1 : 0), body);
    plot(s, 24 + i, y + flap, body);
  }
  plot(s, 30, y - 1, beak);
  plot(s, 31, y - 1, beak);
  outline(s, packColor(16, 24, 40));
  plot(s, 27, y - 1, packColor(250, 250, 250));
  plot(s, 28, y - 1, packColor(20, 16, 16));
  shadow(s, 5);
}

function paintDragon(s, spec, anim, frame) {
  const body = packColor(168, 46, 34);
  const belly = packColor(232, 170, 70);
  const wing = packColor(120, 36, 48);
  const phase = phaseOf(anim, frame);
  const dead = anim === 'death';
  const flap = dead ? 0 : Math.round(Math.sin(phase) * 5);
  const y = dead ? 36 : 32;
  for (let i = 0; i < 8; i++) plot(s, 12 - i, y + (i % 3) - 2, body);
  ellipse(s, 24, y, 10, dead ? 4 : 6, body);
  ellipse(s, 24, y + 2, 6, 3, belly);
  ellipse(s, 34, y - 6, 4, 3, body);
  plot(s, 36, y - 9, packColor(240, 200, 80));
  plot(s, 38, y - 10, packColor(240, 200, 80));
  for (let i = 0; i < 8; i++) {
    plot(s, 20 - i, y - 4 - flap - (i >> 1), wing);
    plot(s, 22 + i, y - 3 + flap, wing);
  }
  if (anim === 'attack') {
    plot(s, 38, y - 6, packColor(255, 140, 40));
    plot(s, 40, y - 5, packColor(255, 220, 80));
  }
  outline(s, packColor(40, 12, 12));
  plot(s, 35, y - 7, packColor(255, 240, 180));
  plot(s, 36, y - 7, packColor(20, 10, 10));
  shadow(s, 12);
}

function paintInto(spec, anim, frame) {
  const s = blank();
  if (spec.role === 'quad') paintQuad(s, spec, anim, frame);
  else if (spec.role === 'human') paintHuman(s, spec, anim, frame);
  else if (spec.role === 'fish') paintFish(s, spec, anim, frame);
  else if (spec.role === 'bird') paintBird(s, spec, anim, frame);
  else paintDragon(s, spec, anim, frame);
  return s;
}

const ANIMS = [
  ['walk', 6],
  ['idle', 2],
  ['attack', 3],
  ['death', 2],
];

function paintProp(kind) {
  const s = blank();
  const wall = packColor(150, 96, 58);
  const roof = packColor(120, 48, 36);
  const straw = packColor(196, 154, 64);
  const dark = packColor(48, 32, 24);
  if (kind === 'hut' || kind === 'ruin') {
    rect(s, 14, 26, 20, 14, kind === 'ruin' ? packColor(90, 70, 60) : wall);
    for (let y = 0; y < 10; y++) {
      const inset = y >> 1;
      rect(s, 12 + inset, 18 + y, 24 - inset * 2, 1, kind === 'ruin' && y < 3 ? 0 : straw);
    }
    rect(s, 22, 32, 5, 8, dark);
    if (kind !== 'ruin') {
      plot(s, 18, 30, packColor(255, 220, 120));
      plot(s, 19, 30, packColor(255, 220, 120));
    }
  } else if (kind === 'farm') {
    rect(s, 10, 28, 28, 12, packColor(110, 78, 40));
    for (let x = 12; x < 36; x += 4) rect(s, x, 26, 2, 12, packColor(70, 140, 48));
    plot(s, 12, 24, packColor(180, 140, 70));
    plot(s, 34, 24, packColor(180, 140, 70));
  } else if (kind === 'altar') {
    rect(s, 16, 30, 16, 8, packColor(130, 128, 124));
    rect(s, 18, 26, 12, 5, packColor(90, 88, 86));
    ellipse(s, 24, 22, 3, 4, packColor(255, 140, 40));
    plot(s, 24, 18, packColor(255, 220, 120));
  } else if (kind === 'shrine') {
    rect(s, 20, 22, 8, 18, packColor(230, 226, 214));
    ellipse(s, 24, 18, 6, 4, packColor(240, 210, 120));
    plot(s, 24, 18, packColor(255, 250, 220));
    rect(s, 14, 36, 20, 3, packColor(120, 116, 110));
  } else if (kind === 'den') {
    ellipse(s, 24, 32, 14, 8, packColor(70, 78, 64));
    ellipse(s, 24, 33, 7, 5, packColor(20, 16, 14));
    plot(s, 14, 36, packColor(200, 190, 170));
    plot(s, 34, 35, packColor(200, 190, 170));
  } else if (kind === 'longhouse') {
    rect(s, 8, 28, 32, 12, packColor(120, 72, 48));
    for (let y = 0; y < 8; y++) rect(s, 8 + y, 20 + y, 32 - y * 2, 1, packColor(80, 48, 36));
    plot(s, 16, 32, packColor(255, 180, 60));
    plot(s, 30, 32, packColor(255, 180, 60));
    rect(s, 22, 32, 5, 8, packColor(40, 24, 16));
  } else if (kind === 'banner') {
    rect(s, 22, 14, 2, 26, packColor(90, 70, 40));
    rect(s, 24, 14, 12, 8, packColor(180, 40, 40));
    plot(s, 28, 17, packColor(250, 220, 120));
  }
  if (kind !== 'farm') outline(s, packColor(24, 16, 14));
  shadow(s, 12);
  return s;
}

const PROP_KINDS = ['hut', 'farm', 'altar', 'shrine', 'ruin', 'den', 'longhouse', 'banner'];

export function buildAtlases(PIXI) {
  const cols = FRAMES;
  const rows = SPECIES.length;
  const atlas = makeBuffer(cols * CELL, rows * CELL);
  SPECIES.forEach((spec, si) => {
    let frameIndex = 0;
    for (const [anim, count] of ANIMS) {
      for (let f = 0; f < count; f++) {
        const cell = paintInto(spec, anim, f);
        const dx = frameIndex * CELL;
        const dy = si * CELL;
        for (let y = 0; y < CELL; y++) {
          for (let x = 0; x < CELL; x++) {
            const c = cell.px[y * CELL + x];
            if (c >>> 24) atlas.px[(dy + y) * atlas.w + dx + x] = c;
          }
        }
        frameIndex++;
      }
    }
  });
  const atlasCanvas = commitBuffer(atlas);
  const base = PIXI.Texture.from(atlasCanvas);
  base.source.scaleMode = 'nearest';
  base.source.autoGenerateMipmaps = false;

  const frames = [];
  for (let si = 0; si < SPECIES.length; si++) {
    frames[si] = {};
    let frameIndex = 0;
    for (const [anim, count] of ANIMS) {
      frames[si][anim] = [];
      for (let f = 0; f < count; f++) {
        frames[si][anim].push(
          new PIXI.Texture({
            source: base.source,
            frame: new PIXI.Rectangle(frameIndex * CELL, si * CELL, CELL, CELL),
          }),
        );
        frameIndex++;
      }
    }
  }

  const propsBuf = makeBuffer(PROP_KINDS.length * CELL, CELL);
  PROP_KINDS.forEach((kind, i) => {
    const cell = paintProp(kind);
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const c = cell.px[y * CELL + x];
        if (c >>> 24) propsBuf.px[y * propsBuf.w + i * CELL + x] = c;
      }
    }
  });
  const propCanvas = commitBuffer(propsBuf);
  const propBase = PIXI.Texture.from(propCanvas);
  propBase.source.scaleMode = 'nearest';
  propBase.source.autoGenerateMipmaps = false;
  const props = {};
  PROP_KINDS.forEach((kind, i) => {
    props[kind] = new PIXI.Texture({
      source: propBase.source,
      frame: new PIXI.Rectangle(i * CELL, 0, CELL, CELL),
    });
  });

  const dotCanvas = document.createElement('canvas');
  dotCanvas.width = 8;
  dotCanvas.height = 8;
  const dctx = dotCanvas.getContext('2d');
  dctx.fillStyle = '#fff';
  dctx.beginPath();
  dctx.arc(4, 4, 3, 0, Math.PI * 2);
  dctx.fill();
  const dot = PIXI.Texture.from(dotCanvas);
  dot.source.scaleMode = 'nearest';

  const sparkle = document.createElement('canvas');
  sparkle.width = 64;
  sparkle.height = 64;
  const sctx = sparkle.getContext('2d');
  sctx.clearRect(0, 0, 64, 64);
  for (let i = 0; i < 18; i++) {
    const x = (i * 37) % 64;
    const y = (i * 19) % 64;
    sctx.fillStyle = `rgba(255,255,255,${0.35 + (i % 5) * 0.1})`;
    sctx.fillRect(x, y, 2, 1);
  }
  const sparkleTex = PIXI.Texture.from(sparkle);
  sparkleTex.source.scaleMode = 'linear';
  sparkleTex.source.addressMode = 'repeat';

  const cloud = document.createElement('canvas');
  cloud.width = 256;
  cloud.height = 256;
  const cctx = cloud.getContext('2d');
  cctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const x = (i * 73) % 220;
    const y = (i * 41) % 200;
    const grd = cctx.createRadialGradient(x + 30, y + 20, 4, x + 30, y + 20, 48);
    grd.addColorStop(0, 'rgba(210,220,230,0.55)');
    grd.addColorStop(1, 'rgba(210,220,230,0)');
    cctx.fillStyle = grd;
    cctx.beginPath();
    cctx.ellipse(x + 30, y + 20, 50, 22, 0, 0, Math.PI * 2);
    cctx.fill();
  }
  const cloudTex = PIXI.Texture.from(cloud);
  cloudTex.source.scaleMode = 'linear';
  cloudTex.source.addressMode = 'repeat';

  const foam = document.createElement('canvas');
  foam.width = 128;
  foam.height = 32;
  const fctx = foam.getContext('2d');
  fctx.clearRect(0, 0, 128, 32);
  fctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 40; i++) fctx.fillRect((i * 17) % 128, (i * 7) % 32, 6, 2);
  const foamTex = PIXI.Texture.from(foam);
  foamTex.source.scaleMode = 'linear';
  foamTex.source.addressMode = 'repeat';

  const snow = document.createElement('canvas');
  snow.width = 128;
  snow.height = 128;
  const nctx = snow.getContext('2d');
  nctx.clearRect(0, 0, 128, 128);
  nctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 90; i++) nctx.fillRect((i * 29) % 128, (i * 17) % 128, 2, 2);
  const snowTex = PIXI.Texture.from(snow);
  snowTex.source.scaleMode = 'nearest';
  snowTex.source.addressMode = 'repeat';

  return {
    frames,
    props,
    dot,
    sparkleTex,
    cloudTex,
    foamTex,
    snowTex,
    atlasCanvas,
    cell: CELL,
  };
}

export function animFrame(animName, time) {
  if (animName === 'walk') return Math.floor(time * 8) % 6;
  if (animName === 'idle') return Math.floor(time * 2) % 2;
  if (animName === 'attack') return Math.min(2, Math.floor(time * 10) % 3);
  if (animName === 'death') return Math.min(1, Math.floor(time * 4));
  return 0;
}
