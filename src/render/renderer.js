import { CHUNK, SPECIES, TILE, TRAIT_BY_ID } from '../config/content.js';
import { animFrame, buildAtlases } from './sprites.js';
import { buildingKind } from '../sim/state.js';
import {
  TREE_OFFSET,
  bakeFog,
  bakeGroundChunk,
  bakeMask,
  bakeOverview,
  bakeTreeChunk,
  overviewScale,
} from '../world/terrain.js';

const VERT = `in vec2 aPosition;
out vec2 vTextureCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
vec4 filterVertexPosition(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  return vec4(position, 0.0, 1.0);
}
vec2 filterTextureCoord(void) {
  return aPosition * (uOutputFrame.zw * uInputSize.zw);
}
void main(void) {
  gl_Position = filterVertexPosition();
  vTextureCoord = filterTextureCoord();
}`;

const WATER_FRAG = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform float uTime;
void main(void) {
  vec2 uv = vTextureCoord;
  vec4 color = texture(uTexture, uv);
  float blue = color.b - max(color.r, color.g);
  bool water = blue > 0.07 && color.b > 0.22 && color.b > color.r + 0.04;
  if (water) {
    vec2 off = vec2(sin(uv.y * 90.0 + uTime * 1.8), cos(uv.x * 50.0 + uTime * 1.3)) * 0.0016;
    color = texture(uTexture, uv + off);
    float sp = sin(uv.x * 240.0 + uTime * 3.0) * sin(uv.y * 190.0 - uTime * 2.4);
    if (sp > 0.93) color.rgb += 0.22;
    vec4 side = texture(uTexture, uv + vec2(0.0022, 0.0));
    float sblue = side.b - max(side.r, side.g);
    bool sideWater = sblue > 0.07 && side.b > 0.22;
    if (!sideWater) {
      float foam = 0.45 + 0.55 * sin(uv.y * 140.0 + uTime * 4.0);
      color.rgb = mix(color.rgb, vec3(0.82, 0.93, 1.0), 0.42 * foam);
    }
  }
  finalColor = color;
}`;

const SWAY_FRAG = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform float uTime;
uniform float uAmp;
void main(void) {
  vec2 uv = vTextureCoord;
  float sway = sin(uTime * 1.5 + uv.y * 16.0 + uv.x * 8.0) * uAmp;
  uv.x += sway * (1.0 - uv.y);
  finalColor = texture(uTexture, uv);
}`;

function makeFilter(PIXI, fragment, uniforms, name) {
  const group = new PIXI.UniformGroup(uniforms);
  const filter = new PIXI.Filter({
    glProgram: PIXI.GlProgram.from({ vertex: VERT, fragment, name }),
    resources: { waveUniforms: group },
  });
  filter._group = group;
  return filter;
}

function nearest(tex) {
  tex.source.scaleMode = 'nearest';
  tex.source.autoGenerateMipmaps = false;
  return tex;
}

export function createRenderer(app, settings) {
  const PIXI = globalThis.PIXI;
  const atlases = buildAtlases(PIXI);
  const stage = app.stage;
  stage.eventMode = 'none';

  const gradeRoot = new PIXI.Container();
  const cam = new PIXI.Container();
  const worldRoot = new PIXI.Container();
  const groundLayer = new PIXI.Container();
  const treeLayer = new PIXI.Container();
  const propLayer = new PIXI.Container();
  const actorLayer = new PIXI.Container();
  actorLayer.sortableChildren = true;
  const fxLayer = new PIXI.Container();
  const lightCam = new PIXI.Container();
  const rainLayer = new PIXI.Container();
  const starLayer = new PIXI.Container();
  const flash = new PIXI.Sprite(PIXI.Texture.WHITE);
  flash.tint = 0xfff4dd;
  flash.alpha = 0;
  flash.blendMode = 'add';

  worldRoot.addChild(groundLayer);
  worldRoot.addChild(treeLayer);
  cam.addChild(worldRoot);
  cam.addChild(propLayer);
  cam.addChild(actorLayer);
  cam.addChild(fxLayer);
  gradeRoot.addChild(cam);
  stage.addChild(gradeRoot);
  stage.addChild(lightCam);
  stage.addChild(starLayer);
  stage.addChild(rainLayer);
  stage.addChild(flash);

  const rings = new PIXI.Graphics();
  cam.addChild(rings);

  const veil = new PIXI.Sprite(PIXI.Texture.WHITE);
  veil.blendMode = 'multiply';
  veil.alpha = 0;
  stage.addChildAt(veil, 1);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 32;
  glowCanvas.height = 32;
  const gctx = glowCanvas.getContext('2d');
  const grd = gctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grd.addColorStop(0, 'rgba(255,220,140,0.95)');
  grd.addColorStop(1, 'rgba(255,180,60,0)');
  gctx.fillStyle = grd;
  gctx.fillRect(0, 0, 32, 32);
  const glowTex = nearest(PIXI.Texture.from(glowCanvas));

  const stars = [];
  for (let i = 0; i < 48; i++) {
    const s = new PIXI.Sprite(PIXI.Texture.WHITE);
    s.anchor.set(0.5);
    s.width = i % 5 === 0 ? 2.5 : 1.5;
    s.height = s.width;
    s.x = Math.random() * 1200;
    s.y = Math.random() * 800;
    s.tint = 0xfff6dd;
    s.alpha = 0;
    starLayer.addChild(s);
    stars.push(s);
  }

  const rain = [];
  const rainN = settings.quality === 'low' ? 40 : 90;
  for (let i = 0; i < rainN; i++) {
    const s = new PIXI.Sprite(PIXI.Texture.WHITE);
    s.width = 1.5;
    s.height = 12;
    s.tint = 0xc5d7ea;
    s.alpha = 0.35;
    s.rotation = -0.25;
    s.x = Math.random() * 800;
    s.y = Math.random() * 1200;
    rainLayer.addChild(s);
    rain.push({ s, v: 700 + Math.random() * 400 });
  }

  const dotColors = SPECIES.map((sp) => {
    const c = sp.colors.body;
    return (c[0] << 16) | (c[1] << 8) | c[2];
  });

  const api = {
    world: null,
    chunks: new Map(),
    overview: null,
    masks: {},
    props: [],
    lights: [],
    actors: [],
    parts: [],
    fxRead: 0,
    time: 0,
    filtersOn: false,
    shake: 0,
    flashA: 0,
    errors: [],
    atlases,
    cam,
    settings,
  };

  function note(err) {
    const msg = String(err && err.message ? err.message : err);
    api.errors.push(msg);
    if (!globalThis.__AEON) globalThis.__AEON = {};
    globalThis.__AEON.errors = api.errors;
  }

  function disableFilters() {
    if (!api.filtersOn) return;
    api.filtersOn = false;
    worldRoot.filters = null;
    treeLayer.filters = null;
    gradeRoot.filters = null;
  }

  const cloud = new PIXI.TilingSprite({ texture: atlases.cloudTex, width: 10, height: 10 });
  cloud.alpha = 0.28;
  cloud.blendMode = 'multiply';
  const sparkle = new PIXI.TilingSprite({ texture: atlases.sparkleTex, width: 10, height: 10 });
  sparkle.blendMode = 'add';
  sparkle.alpha = 0.45;
  const foam = new PIXI.TilingSprite({ texture: atlases.foamTex, width: 10, height: 10 });
  foam.blendMode = 'add';
  foam.alpha = 0.35;
  const snow = new PIXI.TilingSprite({ texture: atlases.snowTex, width: 10, height: 10 });
  snow.alpha = 0;
  const leySprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
  leySprite.blendMode = 'add';
  const fogSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
  const overview = new PIXI.Sprite(PIXI.Texture.EMPTY);
  groundLayer.addChild(overview);
  worldRoot.addChild(cloud);
  worldRoot.addChild(leySprite);
  worldRoot.addChild(sparkle);
  worldRoot.addChild(foam);
  worldRoot.addChild(snow);
  cam.addChild(fogSprite);

  function adoptCanvas(canvas, linear) {
    const tex = PIXI.Texture.from(canvas);
    tex.source.scaleMode = linear ? 'linear' : 'nearest';
    tex.source.autoGenerateMipmaps = false;
    return tex;
  }

  function mount(world) {
    unmount();
    api.world = world;
    const px = overviewScale(world);
    const ocanvas = bakeOverview(world, px);
    const otex = adoptCanvas(ocanvas, false);
    overview.texture = otex;
    overview.width = world.w * TILE;
    overview.height = world.h * TILE;
    api.overview = otex;
    const ww = world.w * TILE;
    const hh = world.h * TILE;
    cloud.width = ww;
    cloud.height = hh;
    sparkle.width = ww;
    sparkle.height = hh;
    foam.width = ww;
    foam.height = hh;
    snow.width = ww;
    snow.height = hh;
    rebuildMasks(world);
    rebuildLey(world);
    if (world.fog) rebuildFog(world);
    fogSprite.visible = !!world.fog;
  }

  function rebuildMasks(world) {
    const waterC = bakeMask(world, 'water');
    const landC = bakeMask(world, 'land');
    const shoreC = bakeMask(world, 'shore');
    const waterT = adoptCanvas(waterC, false);
    const landT = adoptCanvas(landC, false);
    const shoreT = adoptCanvas(shoreC, false);
    const ww = world.w * TILE;
    const hh = world.h * TILE;
    function maskSprite(tex) {
      const s = new PIXI.Sprite(tex);
      s.width = ww;
      s.height = hh;
      return s;
    }
    if (api.masks.waterSprite) api.masks.waterSprite.destroy();
    if (api.masks.landSprite) api.masks.landSprite.destroy();
    if (api.masks.shoreSprite) api.masks.shoreSprite.destroy();
    api.masks = {
      water: waterT,
      land: landT,
      shore: shoreT,
      waterSprite: maskSprite(waterT),
      landSprite: maskSprite(landT),
      shoreSprite: maskSprite(shoreT),
    };
    sparkle.mask = api.masks.waterSprite;
    foam.mask = api.masks.shoreSprite;
    snow.mask = api.masks.landSprite;
    world.maskDirty = false;
  }

  function rebuildLey(world) {
    const c = document.createElement('canvas');
    c.width = world.w;
    c.height = world.h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(world.w, world.h);
    for (let i = 0; i < world.res.length; i++) {
      if (world.res[i] & 64) {
        const o = i * 4;
        img.data[o] = 190;
        img.data[o + 1] = 90;
        img.data[o + 2] = 255;
        img.data[o + 3] = 210;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = adoptCanvas(c, false);
    leySprite.texture = tex;
    leySprite.width = world.w * TILE;
    leySprite.height = world.h * TILE;
    if (api.ley) api.ley.destroy(true);
    api.ley = tex;
  }

  function rebuildFog(world) {
    if (!world.fog) return;
    const canvas = bakeFog(world);
    if (!api.fogTex) {
      api.fogTex = adoptCanvas(canvas, true);
      api.fogTex.source.scaleMode = 'linear';
      fogSprite.texture = api.fogTex;
      fogSprite.width = world.w * TILE;
      fogSprite.height = world.h * TILE;
    } else {
      const ctx = api.fogTex.source.resource.getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      api.fogTex.source.update();
    }
    world.fogDirty = false;
  }

  function unmount() {
    sparkle.mask = null;
    foam.mask = null;
    snow.mask = null;
    for (const ch of api.chunks.values()) {
      ch.gs.destroy();
      ch.ts.destroy();
      ch.gtex.destroy(true);
      ch.ttex.destroy(true);
    }
    api.chunks.clear();
    overview.texture = PIXI.Texture.EMPTY;
    if (api.overview) {
      const old = api.overview;
      api.overview = null;
      old.destroy(true);
    }
    leySprite.texture = PIXI.Texture.EMPTY;
    if (api.ley) {
      const old = api.ley;
      api.ley = null;
      old.destroy(true);
    }
    fogSprite.texture = PIXI.Texture.EMPTY;
    if (api.fogTex) {
      const old = api.fogTex;
      api.fogTex = null;
      old.destroy(true);
    }
    const masks = api.masks;
    api.masks = {};
    masks.waterSprite?.destroy();
    masks.landSprite?.destroy();
    masks.shoreSprite?.destroy();
    masks.water?.destroy(true);
    masks.land?.destroy(true);
    masks.shore?.destroy(true);
    for (const p of api.props) p.destroy();
    api.props.length = 0;
    for (const L of api.lights) L.destroy();
    api.lights.length = 0;
    for (const s of api.actors) if (s) s.visible = false;
    for (const p of api.parts) {
      p.life = 0;
      if (p.s) p.s.visible = false;
    }
    api.fxRead = 0;
    api.world = null;
  }

  function ensureChunk(world, cx, cy) {
    const key = `${cx},${cy}`;
    let ch = api.chunks.get(key);
    if (!ch) {
      const gc = bakeGroundChunk(world, cx, cy);
      const tc = bakeTreeChunk(world, cx, cy);
      const gtex = nearest(PIXI.Texture.from(gc));
      const ttex = nearest(PIXI.Texture.from(tc));
      const gs = new PIXI.Sprite(gtex);
      const ts = new PIXI.Sprite(ttex);
      gs.x = cx * CHUNK * TILE;
      gs.y = cy * CHUNK * TILE;
      ts.x = gs.x;
      ts.y = gs.y - TREE_OFFSET;
      gs.roundPixels = false;
      groundLayer.addChild(gs);
      treeLayer.addChild(ts);
      ch = { key, gs, ts, gtex, ttex, seen: 0 };
      api.chunks.set(key, ch);
    }
    return ch;
  }

  function rebakeChunk(world, ch, cx, cy) {
    const gc = bakeGroundChunk(world, cx, cy);
    const tc = bakeTreeChunk(world, cx, cy);
    const ng = nearest(PIXI.Texture.from(gc));
    const nt = nearest(PIXI.Texture.from(tc));
    ch.gs.texture = ng;
    ch.ts.texture = nt;
    ch.gtex.destroy(true);
    ch.ttex.destroy(true);
    ch.gtex = ng;
    ch.ttex = nt;
  }

  function syncChunks(world, view) {
    const tilesWide = (view.x1 - view.x0) / TILE;
    const useOverview = tilesWide > 72;
    overview.visible = true;
    groundLayer.visible = true;
    let baked = 0;
    const budget = api.chunks.size < 6 ? 20 : 4;
    if (world.overviewDirty && (useOverview || baked === 0)) {
      const px = overviewScale(world);
      const canvas = bakeOverview(world, px);
      const ctx = api.overview.source.resource.getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      api.overview.source.update();
      world.overviewDirty = false;
      rebuildLey(world);
    }
    if (world.maskDirty) rebuildMasks(world);
    if (useOverview) {
      for (const ch of api.chunks.values()) {
        ch.gs.visible = false;
        ch.ts.visible = false;
      }
      treeLayer.visible = false;
      return;
    }
    treeLayer.visible = view.zoom > 0.2;
    const size = CHUNK * TILE;
    const c0x = Math.max(0, Math.floor(view.x0 / size) - 1);
    const c1x = Math.min(Math.ceil(world.w / CHUNK) - 1, Math.floor(view.x1 / size) + 1);
    const c0y = Math.max(0, Math.floor(view.y0 / size) - 1);
    const c1y = Math.min(Math.ceil(world.h / CHUNK) - 1, Math.floor(view.y1 / size) + 1);
    const need = new Set();
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        const key = `${cx},${cy}`;
        need.add(key);
        const dirty = world.dirty.has(key);
        if (!api.chunks.has(key) || dirty) {
          if (baked >= budget) continue;
          const ch = ensureChunk(world, cx, cy);
          if (dirty) rebakeChunk(world, ch, cx, cy);
          world.dirty.delete(key);
          baked++;
        }
        const ch = api.chunks.get(key);
        if (ch) {
          ch.gs.visible = true;
          ch.ts.visible = true;
          ch.seen = api.time;
        }
      }
    }
    if (api.chunks.size > 30) {
      for (const [key, ch] of api.chunks) {
        if (!need.has(key) && api.time - ch.seen > 2) {
          ch.gs.destroy();
          ch.ts.destroy();
          ch.gtex.destroy(true);
          ch.ttex.destroy(true);
          api.chunks.delete(key);
        }
      }
    } else {
      for (const [key, ch] of api.chunks) {
        if (!need.has(key)) {
          ch.gs.visible = false;
          ch.ts.visible = false;
        }
      }
    }
  }

  function syncActors(state, alpha, view) {
    const cr = state.creatures;
    const fog = state.world.fog;
    const dots = view.zoom < 0.34;
    actorLayer.sortableChildren = !dots;
    let n = 0;
    const moving = (i) => Math.hypot(cr.tx[i] - cr.x[i], cr.ty[i] - cr.y[i]) > 0.18;
    for (let i = 0; i < state.hi; i++) {
      if (cr.alive[i] === 0) continue;
      if (fog && cr.civ[i] !== 0) {
        const tx = cr.x[i] | 0;
        const ty = cr.y[i] | 0;
        if (tx >= 0 && ty >= 0 && ty < state.world.h && tx < state.world.w) {
          if (fog[ty * state.world.w + tx] !== 2) continue;
        }
      }
      const spec = SPECIES[cr.species[i]];
      const x = cr.px[i] + (cr.x[i] - cr.px[i]) * alpha;
      const y = cr.py[i] + (cr.y[i] - cr.py[i]) * alpha;
      if (x * TILE < view.x0 - 40 || x * TILE > view.x1 + 40 || y * TILE < view.y0 - 40 || y * TILE > view.y1 + 40) continue;
      let s = api.actors[n];
      if (!s) {
        s = new PIXI.Sprite(atlases.dot);
        s.anchor.set(0.5, 0.9);
        actorLayer.addChild(s);
        api.actors[n] = s;
      }
      n++;
      s.visible = true;
      const fly = spec.fly ? spec.fly + Math.sin(api.time * 6 + i) * 1.5 : 0;
      s.x = x * TILE + TILE * 0.5;
      s.y = y * TILE + TILE * 0.15 - fly;
      if (dots && cr.alive[i] === 1) {
        s.texture = atlases.dot;
        s.tint = dotColors[spec.index];
        const sc = 0.42 / Math.max(0.08, view.zoom);
        s.scale.set(sc, sc);
        s.anchor.set(0.5);
        s.alpha = 1;
        s.zIndex = 0;
      } else {
        let anim = 'idle';
        if (cr.alive[i] === 2) anim = 'death';
        else if (cr.swing[i] > 0) anim = 'attack';
        else if (moving(i)) anim = 'walk';
        const frames = atlases.frames[spec.index][anim];
        const fr = animFrame(anim, api.time + i * 0.17);
        s.texture = frames[Math.min(frames.length - 1, fr)];
        s.tint = cr.flash[i] > 0 ? 0xffc2c2 : 0xffffff;
        let sc = spec.size;
        const tiny = TRAIT_BY_ID.tiny.index;
        const giant = TRAIT_BY_ID.giant.index;
        if (cr.t0[i] === tiny || cr.t1[i] === tiny || cr.t2[i] === tiny) sc *= 0.88;
        if (cr.t0[i] === giant || cr.t1[i] === giant || cr.t2[i] === giant) sc *= 1.18;
        s.scale.set((cr.dir[i] < 0 ? -1 : 1) * sc, sc);
        s.anchor.set(0.5, 0.9);
        s.alpha = cr.alive[i] === 2 ? Math.max(0, cr.deadT[i] / 0.75) : 1;
        s.zIndex = s.y;
      }
    }
    for (let i = n; i < api.actors.length; i++) api.actors[i].visible = false;
  }

  function syncProps(state, light) {
    const list = [];
    for (let si = 0; si < state.settlements.length; si++) {
      const st = state.settlements[si];
      let pop = 0;
      const cr = state.creatures;
      for (let i = 0; i < state.hi; i++) if (cr.alive[i] === 1 && cr.civ[i] === st.faction) pop++;
      const kind = buildingKind(state, st);
      const n = st.razed ? 1 : Math.max(1, Math.min(6, 1 + Math.floor(pop / 4)));
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + 0.4;
        const rad = st.razed ? 0 : 2.1 + (k % 2);
        list.push({
          kind,
          x: st.x + Math.cos(ang) * rad,
          y: st.y + Math.sin(ang) * rad,
          light: kind === 'hut' || kind === 'longhouse',
        });
      }
      if (!st.razed && pop > 6) list.push({ kind: 'farm', x: st.x + 3.2, y: st.y + 1.4, light: false });
      if (st.altar) list.push({ kind: 'altar', x: st.x - 2.4, y: st.y - 1.2, light: true });
      if (st.shrine) list.push({ kind: 'shrine', x: st.x - 2.2, y: st.y + 2.2, light: true });
    }
    while (api.props.length < list.length) {
      const s = new PIXI.Sprite(atlases.props.hut);
      s.anchor.set(0.5, 0.82);
      propLayer.addChild(s);
      api.props.push(s);
      const L = new PIXI.Sprite(glowTex);
      L.anchor.set(0.5);
      L.blendMode = 'add';
      L.width = 36;
      L.height = 36;
      lightCam.addChild(L);
      api.lights.push(L);
    }
    for (let i = 0; i < api.props.length; i++) {
      const s = api.props[i];
      const L = api.lights[i];
      if (i >= list.length) {
        s.visible = false;
        L.visible = false;
        continue;
      }
      const it = list[i];
      s.visible = true;
      s.texture = atlases.props[it.kind] || atlases.props.hut;
      s.x = it.x * TILE + TILE * 0.5;
      s.y = it.y * TILE + 4;
      const night = 1 - light;
      L.visible = it.light && night > 0.25;
      L.x = s.x;
      L.y = s.y - 10;
      L.alpha = Math.max(0, night - 0.2);
    }
  }

  function burst(type, x, y, extra) {
    const spawn = (tint, life, vx, vy, sc) => {
      let p = api.parts.find((q) => q.life <= 0);
      if (!p) {
        if (api.parts.length > 140) return;
        const s = new PIXI.Sprite(PIXI.Texture.WHITE);
        s.anchor.set(0.5);
        fxLayer.addChild(s);
        p = { s, life: 0, max: 1, vx: 0, vy: 0, x: 0, y: 0, text: false };
        api.parts.push(p);
      }
      p.life = life;
      p.max = life;
      p.vx = vx;
      p.vy = vy;
      p.x = x * TILE;
      p.y = y * TILE;
      p.s.visible = true;
      p.s.texture = PIXI.Texture.WHITE;
      p.s.tint = tint;
      p.s.width = sc;
      p.s.height = sc;
      p.s.alpha = 1;
      p.s.rotation = 0;
      p.text = false;
    };
    if (type === 'text' && api.settings.numbers !== false) {
      let p = api.parts.find((q) => q.text && q.life <= 0);
      if (!p && api.parts.filter((q) => q.text).length < 24) {
        const t = new PIXI.Text({
          text: '',
          style: { fill: '#ffe7b0', fontSize: 14, fontFamily: 'Source Sans 3, sans-serif', fontWeight: '700' },
        });
        t.anchor.set(0.5);
        fxLayer.addChild(t);
        p = { s: t, life: 0, max: 1, vx: 0, vy: -18, x: 0, y: 0, text: true };
        api.parts.push(p);
      }
      if (p) {
        p.life = 0.8;
        p.max = 0.8;
        p.x = x * TILE;
        p.y = y * TILE - 16;
        p.vy = -22;
        p.s.text = String(extra);
        p.s.visible = true;
        p.s.alpha = 1;
      }
      return;
    }
    if (type === 'bolt') {
      api.flashA = Math.max(api.flashA, 0.65);
      api.shake = Math.max(api.shake, 7);
      for (let i = 0; i < 8; i++) spawn(0xfff1c4, 0.35, (Math.random() - 0.5) * 40, -30 - Math.random() * 40, 3);
    } else if (type === 'meteor') {
      api.flashA = Math.max(api.flashA, 0.8);
      api.shake = Math.max(api.shake, 12);
      for (let i = 0; i < 14; i++) spawn(i % 2 ? 0xff7a32 : 0xffd27a, 0.7, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80, 4 + Math.random() * 4);
    } else if (type === 'heal') {
      for (let i = 0; i < 5; i++) spawn(0xb6ff9a, 0.6, (Math.random() - 0.5) * 16, -20 - Math.random() * 20, 3);
    } else if (type === 'blood') {
      for (let i = 0; i < 5; i++) spawn(0x8e1e1e, 0.45, (Math.random() - 0.5) * 30, -10 - Math.random() * 10, 3);
    } else if (type === 'wisp') {
      spawn(0xd8f4ff, 1.1, (Math.random() - 0.5) * 8, -28, 4);
    } else if (type === 'smoke') {
      spawn(0x666666, 0.8, (Math.random() - 0.5) * 6, -16, 4);
    }
  }

  function syncFx(state, dt) {
    while (api.fxRead < state.fxN && state.fxN - api.fxRead < 96) {
      const f = state.fx[api.fxRead % state.fx.length];
      if (f.n === api.fxRead) burst(f.type, f.x, f.y, f.extra);
      api.fxRead++;
    }
    if (state.fxN - api.fxRead >= 96) api.fxRead = state.fxN;
    for (const p of api.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.s.x = p.x;
      p.s.y = p.y;
      p.s.alpha = Math.max(0, p.life / p.max);
      if (p.life <= 0) p.s.visible = false;
    }
  }

  function grade(state, screenW, screenH) {
    const L = state.light;
    const night = 1 - L;
    veil.width = screenW;
    veil.height = screenH;
    if (state.weather === 'rain') {
      veil.visible = true;
      veil.tint = 0xaeb6c4;
      veil.alpha = 0.28;
      return;
    }
    if (night > 0.2) {
      veil.visible = true;
      veil.tint = state.season === 3 ? 0xb7c6dc : 0xc9cde0;
      veil.alpha = 0.12 + night * 0.42;
      return;
    }
    if (state.season === 2) {
      veil.visible = true;
      veil.tint = 0xffc898;
      veil.alpha = 0.14;
      return;
    }
    if (state.day >= 0.5 && L < 0.8) {
      veil.visible = true;
      veil.tint = 0xffc090;
      veil.alpha = 0.1;
      return;
    }
    veil.visible = false;
  }

  function sync(state, camera, alpha, dt) {
    api.time += dt;
    const screenW = app.screen.width;
    const screenH = app.screen.height;
    const zoom = camera.zoom;
    const sh = api.shake;
    const ox = sh ? (Math.random() - 0.5) * sh : 0;
    const oy = sh ? (Math.random() - 0.5) * sh : 0;
    api.shake = Math.max(0, api.shake - dt * 18);
    cam.scale.set(zoom);
    cam.position.set(screenW / 2 - camera.x * zoom + ox, screenH / 2 - camera.y * zoom + oy);
    lightCam.scale.copyFrom(cam.scale);
    lightCam.position.copyFrom(cam.position);
    const view = {
      x0: camera.x - screenW / (2 * zoom),
      y0: camera.y - screenH / (2 * zoom),
      x1: camera.x + screenW / (2 * zoom),
      y1: camera.y + screenH / (2 * zoom),
      zoom,
    };
    grade(state, screenW, screenH);
    const world = state.world;
    syncChunks(world, view);
    cloud.tilePosition.x = api.time * 14;
    sparkle.tilePosition.x = api.time * 18;
    sparkle.tilePosition.y = Math.sin(api.time * 0.6) * 6;
    foam.tilePosition.x = api.time * 22;
    snow.alpha = state.season === 3 ? 0.55 : state.season === 0 ? 0.16 : 0;
    leySprite.alpha = 0.18 + (1 - state.light) * 0.65;
    cloud.visible = api.settings.quality !== 'low';
    if (world.fogDirty) rebuildFog(world);
    fogSprite.visible = !!world.fog;
    syncActors(state, alpha, view);
    if (((api.time * 2) | 0) !== (((api.time - dt) * 2) | 0)) syncProps(state, state.light);
    syncFx(state, dt);
    const night = 1 - state.light;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      if (s.x > screenW + 10) s.x = 0;
      s.x += dt * (2 + (i % 5));
      if (s.y > screenH) s.y = (i * 37) % Math.max(1, screenH);
      if (s.x === 0) s.y = (i * 53) % Math.max(1, screenH);
      s.alpha = Math.max(0, night - 0.35) * (0.4 + 0.6 * Math.abs(Math.sin(api.time * 2 + i)));
    }
    const raining = state.weather === 'rain';
    rainLayer.visible = raining;
    if (raining) {
      for (const drop of rain) {
        drop.s.y += drop.v * dt;
        drop.s.x -= 80 * dt;
        if (drop.s.y > screenH) {
          drop.s.y = -10;
          drop.s.x = Math.random() * screenW;
        }
      }
    }
    api.flashA = Math.max(0, api.flashA - dt * 1.8);
    flash.width = screenW;
    flash.height = screenH;
    flash.alpha = api.flashA;
    drawRings(state, camera);
    if (state.season === 2 && view.zoom > 0.45 && api.settings.quality !== 'low') leaves(view, dt, 0xc45a20);
    else if (state.season === 0 && view.zoom > 0.45 && api.settings.quality !== 'low') leaves(view, dt, 0xffb7d0);
  }

  const leafParts = [];
  function leaves(view, dt, tint) {
    if (leafParts.length < 18) {
      const s = new PIXI.Sprite(PIXI.Texture.WHITE);
      s.width = 3;
      s.height = 2;
      s.tint = tint;
      fxLayer.addChild(s);
      leafParts.push({ s, x: view.x0, y: view.y0, v: 12 });
    }
    for (const leaf of leafParts) {
      leaf.s.tint = tint;
      leaf.y += leaf.v * dt;
      leaf.x += Math.sin(api.time + leaf.y * 0.01) * 8 * dt;
      if (leaf.y > view.y1 || leaf.x < view.x0) {
        leaf.x = view.x0 + Math.random() * (view.x1 - view.x0);
        leaf.y = view.y0 + Math.random() * 20;
      }
      leaf.s.x = leaf.x;
      leaf.s.y = leaf.y;
      leaf.s.alpha = 0.8;
    }
  }

  function drawRings(state, camera) {
    rings.clear();
    const cr = state.creatures;
    if (state.followId >= 0 && cr.alive[state.followId] === 1) {
      /* follow handled by camera */
    }
    for (const id of state.selected || []) {
      if (cr.alive[id] !== 1) continue;
      rings.circle(cr.x[id] * TILE + 8, cr.y[id] * TILE + 4, 12).stroke({ width: 1.5, color: 0xf0d48a, alpha: 0.9 });
    }
    if (camera.preview) {
      const p = camera.preview;
      const col = p.ok ? 0xf0d48a : 0xe05a4f;
      rings.circle(p.x * TILE, p.y * TILE, p.r * TILE).stroke({ width: 2, color: col, alpha: 0.9 });
      if (p.t > 0) rings.circle(p.x * TILE, p.y * TILE, p.r * TILE * p.t).fill({ color: col, alpha: 0.18 });
    }
  }

  function screenToWorld(sx, sy) {
    const zoom = cam.scale.x || 1;
    return { x: (sx - cam.x) / zoom, y: (sy - cam.y) / zoom };
  }

  function drawPortrait(canvas, speciesIndex) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#12141c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(atlases.atlasCanvas, 6 * 48, speciesIndex * 48, 48, 48, 4, 4, canvas.width - 8, canvas.height - 8);
  }

  return {
    mount,
    unmount,
    sync,
    screenToWorld,
    drawPortrait,
    api,
  };
}
