import { BIOMES, POWER_BY_ID, SIZES, SPECIES_BY_ID, TILE, dayPhase, seasonName } from './config/content.js';
import { formatSeed, parseSeed } from './core/rng.js';
import { createRenderer } from './render/renderer.js';
import { listSaves, packWorld, readSave, saveSettings, unpackWorld, writeSave } from './save/idb.js';
import {
  applyPower,
  castSpeciesAbility,
  census,
  createState,
  describeCreature,
  describeSettlement,
  describeTile,
  orderSelection,
  pickCreature,
  recruitUnit,
  resolvePrayer,
  setSelection,
  snapshot,
  stepState,
} from './sim/state.js';
import { generateWorld } from './world/generate.js';

const TUTORIALS = {
  god: [
    'Drag to look around. Pinch, or the mouse wheel, to zoom. Double-tap zooms in.',
    'The gold bar is Divine Will. It returns as mortals worship, and big acts spend it.',
    'Open Life to place creatures, or Sky to call rain. Hold Smite or Meteor so they cannot slip.',
  ],
  conquest: [
    'Drag to pan. Tap one of your own, then tap ground to move them or an enemy to attack.',
    'Recruit spends food. Ability casts your species power. Fog hides what you have not seen.',
  ],
};

function pushErr(err) {
  const bag = (globalThis.__AEON = globalThis.__AEON || { errors: [] });
  bag.errors = bag.errors || [];
  bag.errors.push(String(err && err.stack ? err.stack : err));
}

export async function startApp({ ui, audio, settings }) {
  const PIXI = globalThis.PIXI;
  const app = new PIXI.Application();
  const cap = settings.quality === 'low' ? 1 : settings.quality === 'med' ? 1.25 : 1.75;
  await app.init({
    preference: 'webgl',
    background: 0x071018,
    antialias: false,
    resolution: Math.min(window.devicePixelRatio || 1, cap),
    autoDensity: true,
    resizeTo: window,
  });
  app.canvas.style.touchAction = 'none';
  app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.prepend(app.canvas);
  app.ticker.maxFPS = Number(settings.fps) === 30 ? 30 : 60;

  const renderer = createRenderer(app, settings);
  ui.paintPortrait = (canvas, which) => {
    const index = typeof which === 'string' ? SPECIES_BY_ID[which]?.index ?? 0 : which;
    renderer.drawPortrait(canvas, index);
  };

  let session = null;
  let token = 0;
  const fps = { frames: 0, t: performance.now(), value: 60 };

  app.ticker.add((ticker) => {
    const dt = Math.min(0.05, ticker.deltaMS / 1000);
    fps.frames++;
    const now = performance.now();
    if (now - fps.t >= 500) {
      fps.value = (fps.frames * 1000) / (now - fps.t);
      fps.frames = 0;
      fps.t = now;
    }
    try {
      session?.frame(dt, fps.value);
    } catch (err) {
      console.error(err);
      pushErr(err);
    }
  });

  window.addEventListener('pointerdown', () => audio.unlock());
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  async function launch(opts) {
    const my = ++token;
    session?.destroy();
    session = null;
    ui.setLoading(0.04);
    try {
      let world;
      let saved = null;
      if (opts.load) {
        world = unpackWorld(opts.load.world);
        saved = opts.load.sim;
        opts.mode = opts.load.mode;
        opts.species = opts.load.species;
        opts.difficulty = opts.load.difficulty;
        opts.seed = world.seed;
      } else {
        const sizeDef = SIZES.find((s) => s.id === (opts.sizeId || 'small')) || SIZES[0];
        world = await generateWorld(
          {
            seed: opts.seed,
            size: sizeDef.size,
            shape: opts.shape || 'continents',
            sizeId: sizeDef.id,
            fog: opts.mode === 'conquest',
          },
          (p) => ui.setLoading(0.05 + p * 0.9),
        );
      }
      if (my !== token) return;
      const state = createState(
        world,
        {
          mode: opts.mode || 'god',
          preview: !!opts.preview,
          seed: world.seed,
          species: opts.species || 'human',
          difficulty: opts.difficulty || 'normal',
        },
        saved,
      );
      state.flags.blood = !!settings.blood;
      state.flags.numbers = settings.numbers !== false;
      renderer.mount(world);
      session = createSession({
        app,
        renderer,
        ui,
        audio,
        settings,
        state,
        requestLoad: (row) => launch({ load: row }),
      });
      ui.setLoading(null);
      ui.hideBoot();
      if (opts.preview) ui.showTitle(await safeHasSave());
      else {
        titleHidden();
        ui.setPlayUi(true);
        ui.buildDock(state.mode);
        session.startTutorial();
      }
    } catch (err) {
      console.error(err);
      pushErr(err);
      ui.setLoading(null);
      ui.hideBoot();
      ui.toast('The forge failed. Try another seed.');
      ui.showTitle(await safeHasSave());
    }
  }

  function titleHidden() {
    document.getElementById('title')?.classList.add('hidden');
    document.getElementById('create')?.classList.add('hidden');
  }

  ui.onGod = () => ui.openCreate('god', formatSeed((Math.random() * 0xffffffff) >>> 0));
  ui.onConquest = () => ui.openCreate('conquest', formatSeed((Math.random() * 0xffffffff) >>> 0));
  ui.onContinue = async () => {
    const row = await readSave('auto');
    if (row) launch({ load: row });
  };
  ui.onLaunch = (form) => {
    const sizeDef = SIZES.find((s) => s.id === form.sizeId) || SIZES[0];
    launch({
      mode: form.mode,
      sizeId: sizeDef.id,
      shape: form.shape,
      difficulty: form.difficulty,
      species: form.species,
      seed: parseSeed(form.seedText),
      preview: false,
    });
  };
  ui.onTitle = async () => {
    ui.closeModal();
    launch({
      preview: true,
      mode: 'god',
      seed: 482913,
      sizeId: 'small',
      shape: 'continents',
    });
  };
  ui.onSettings = (next) => {
    audio.applySettings(next);
    saveSettings(next);
    app.ticker.maxFPS = Number(next.fps) === 30 ? 30 : 60;
    if (session) {
      session.state.flags.blood = !!next.blood;
      session.state.flags.numbers = next.numbers !== false;
    }
  };

  window.addEventListener('keydown', (e) => {
    if (!session || session.state.preview) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space') session.setSpeed(session.speed === 0 ? 1 : 0);
    if (e.key === '1') session.setSpeed(1);
    if (e.key === '2') session.setSpeed(3);
    if (e.key === '3') session.setSpeed(10);
    if (e.key === '0') session.setSpeed(0);
  });

  await launch({ preview: true, mode: 'god', seed: 482913, sizeId: 'small', shape: 'continents' });
}

async function safeHasSave() {
  try {
    const row = await readSave('auto');
    return !!row;
  } catch {
    return false;
  }
}

function createSession({ app, renderer, ui, audio, settings, state, requestLoad }) {
  const camera = {
    x: 0,
    y: 0,
    zoom: 1,
    vx: 0,
    vy: 0,
    preview: null,
  };
  const st0 = state.settlements[0];
  camera.x = ((st0 ? st0.x : state.world.w / 2) + 0.5) * TILE;
  camera.y = ((st0 ? st0.y : state.world.h / 2) + 0.5) * TILE;
  camera.zoom = clampZoom(app.screen.width / (28 * TILE));

  let speed = state.preview ? 1 : 1;
  let acc = 0;
  let saveAcc = 0;
  let miniAcc = 0;
  let hiddenWas = null;
  let destroyed = false;
  const tool = { current: POWER_BY_ID.hand, brush: 1 };
  const pointers = new Map();
  let panning = false;
  let painting = false;
  let hold = null;
  let lastPaint = 0;
  let panLast = null;
  let lastTap = 0;
  let tutIndex = 0;
  const steps = TUTORIALS[state.mode] || [];
  const tutKey = state.mode === 'conquest' ? 'aeonforge-tut-conquest' : 'aeonforge-tut-god';
  const ac = new AbortController();
  const opt = { signal: ac.signal };
  const canvas = app.canvas;

  function clampZoom(z) {
    const fit = Math.min(app.screen.width / (state.world.w * TILE), app.screen.height / (state.world.h * TILE)) * 0.92;
    return Math.max(fit, Math.min(3.4, z));
  }

  function worldAt(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = renderer.screenToWorld(sx, sy);
    return { sx, sy, tx: w.x / TILE, ty: w.y / TILE, cx: e.clientX, cy: e.clientY };
  }

  function zoomAt(cx, cy, nz) {
    const rect = canvas.getBoundingClientRect();
    const sx = cx - rect.left;
    const sy = cy - rect.top;
    const before = renderer.screenToWorld(sx, sy);
    camera.zoom = clampZoom(nz);
    const after = renderer.screenToWorld(sx, sy);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
  }

  const hooks = {
    fx(type) {
      audio.play(type);
      if (type === 'meteor') camera.vx += 0;
    },
    prayer(p) {
      ui.showPrayer(p);
    },
    victory(v) {
      const lines = state.chronicle.slice(0, 3).map((e) => `Year ${e.year}: ${e.text}`).join(' ');
      ui.showVictory({ ...v, sub: lines });
      audio.play(v.win ? 'inspire' : 'death');
    },
  };

  function buzz(ms) {
    if (settings.haptics && navigator.vibrate) navigator.vibrate(ms);
  }

  function cast(power, tx, ty) {
    const res = applyPower(state, power, tx, ty, tool.brush, hooks);
    if (!res.ok) {
      if (res.reason === 'will') ui.toast('Not enough Divine Will');
      else if (res.reason === 'space') ui.toast('Nothing can take root there');
      else if (res.reason === 'target') ui.toast('No one close enough');
      return;
    }
    buzz(power.kind === 'hold' ? 24 : 10);
    audio.play(power.kind === 'brush' ? 'brush' : 'spawn');
  }

  function inspectAt(tx, ty) {
    const id = pickCreature(state, tx, ty);
    if (id >= 0) {
      const spec = state.creatures.species[id];
      if (state.mode === 'conquest' && state.creatures.civ[id] === 0 && tool.current?.id === 'move') {
        setSelection(state, [id]);
      }
      ui.showInspect(describeCreature(state, id));
      state._inspect = id;
      return;
    }
    let best = -1;
    let bd = 2.6;
    state.settlements.forEach((st, i) => {
      const d = Math.hypot(st.x - tx, st.y - ty);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0) ui.showInspect(describeSettlement(state, best));
    else ui.showInspect(describeTile(state, tx, ty));
  }

  function onTap(p) {
    if (state.preview) return;
    const power = tool.current;
    if (!power || power.id === 'hand' || power.kind === 'tool') {
      inspectAt(p.tx, p.ty);
      audio.play('ui');
      return;
    }
    if (state.mode === 'conquest' && power.id === 'move') {
      const id = pickCreature(state, p.tx, p.ty);
      if (id >= 0 && state.creatures.civ[id] === 0) {
        setSelection(state, [id]);
        ui.showInspect(describeCreature(state, id));
        ui.toast(`${state.creatures.names[id]} selected`);
        return;
      }
      if (state.selected.length && id >= 0 && state.creatures.civ[id] > 0) {
        orderSelection(state, 'attack', p.tx, p.ty, id);
        ui.toast('Attack');
        buzz(12);
        return;
      }
      if (state.selected.length) {
        orderSelection(state, 'move', p.tx, p.ty, -1);
        ui.toast('Moving');
        return;
      }
      inspectAt(p.tx, p.ty);
      return;
    }
    if (power.kind === 'hold') return;
    if (power.kind === 'brush' || power.kind === 'spawn' || power.kind === 'tap') cast(power, p.tx, p.ty);
  }

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      audio.unlock();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, t: performance.now() });
      if (pointers.size >= 2) {
        panning = false;
        painting = false;
        hold = null;
        ui.holdHint(0, 0, null);
        return;
      }
      const p = worldAt(e);
      const power = tool.current;
      state.followId = -1;
      if (!state.preview && power?.kind === 'hold') {
        hold = { x: p.tx, y: p.ty, t: 0, power, cx: e.clientX, cy: e.clientY };
        ui.holdHint(e.clientX, e.clientY, 'Hold to cast');
      } else if (!state.preview && power?.kind === 'brush') {
        painting = true;
        cast(power, p.tx, p.ty);
        lastPaint = performance.now();
      } else if (state.preview || !power || power.id === 'hand' || power.kind === 'tool') {
        panning = true;
        panLast = { x: e.clientX, y: e.clientY };
      }
    },
    opt,
  );

  canvas.addEventListener(
    'pointermove',
    (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      prev.x = e.clientX;
      prev.y = e.clientY;
      if (pointers.size >= 2) {
        const pts = [...pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const mx = (pts[0].x + pts[1].x) / 2;
        const my = (pts[0].y + pts[1].y) / 2;
        if (!prev.pinchDist) {
          for (const q of pts) {
            q.pinchDist = dist;
            q.mx = mx;
            q.my = my;
          }
          return;
        }
        const startDist = pts[0].pinchDist || dist;
        zoomAt(mx, my, camera.zoom * (dist / (pts[1].pinchDist || startDist)));
        camera.x -= (mx - (pts[0].mx || mx)) / camera.zoom;
        camera.y -= (my - (pts[0].my || my)) / camera.zoom;
        for (const q of pts) {
          q.pinchDist = dist;
          q.mx = mx;
          q.my = my;
        }
        return;
      }
      if (hold) {
        const p = worldAt(e);
        hold.x = p.tx;
        hold.y = p.ty;
        hold.cx = e.clientX;
        hold.cy = e.clientY;
        ui.holdHint(e.clientX, e.clientY, 'Hold to cast');
        return;
      }
      if (painting) {
        const now = performance.now();
        if (now - lastPaint > 140) {
          const p = worldAt(e);
          cast(tool.current, p.tx, p.ty);
          lastPaint = now;
        }
        return;
      }
      if (panning && panLast) {
        const wdx = (e.clientX - panLast.x) / camera.zoom;
        const wdy = (e.clientY - panLast.y) / camera.zoom;
        camera.x -= wdx;
        camera.y -= wdy;
        const dt = Math.max(0.008, (performance.now() - (panLast.t || performance.now())) / 1000);
        camera.vx = wdx / dt;
        camera.vy = wdy / dt;
        panLast = { x: e.clientX, y: e.clientY, t: performance.now() };
      }
    },
    opt,
  );

  function endPointer(e) {
    const start = pointers.get(e.pointerId);
    const brushed = painting;
    pointers.delete(e.pointerId);
    const wasPan = panning;
    if (pointers.size === 0) {
      panning = false;
      painting = false;
    }
    if (hold && pointers.size === 0 && hold.t < 0.45) {
      hold = null;
      camera.preview = null;
      ui.holdHint(0, 0, null);
      ui.toast('Hold a little longer');
    }
    if (!start) return;
    const moved = Math.hypot(e.clientX - start.ox, e.clientY - start.oy);
    if (moved < 14 && !wasPan && !brushed) {
      const now = performance.now();
      const p = worldAt(e);
      if (now - lastTap < 300 && Math.hypot(e.clientX - (endPointer.lastX || 0), e.clientY - (endPointer.lastY || 0)) < 28) {
        zoomAt(e.clientX, e.clientY, camera.zoom * 1.7);
        buzz(8);
      } else onTap(p);
      lastTap = now;
      endPointer.lastX = e.clientX;
      endPointer.lastY = e.clientY;
    } else if (moved < 14 && wasPan) {
      const now = performance.now();
      const p = worldAt(e);
      if (now - lastTap < 300) zoomAt(e.clientX, e.clientY, camera.zoom * 1.7);
      else onTap(p);
      lastTap = now;
      endPointer.lastX = e.clientX;
      endPointer.lastY = e.clientY;
      camera.vx = 0;
      camera.vy = 0;
    }
  }

  canvas.addEventListener('pointerup', endPointer, opt);
  canvas.addEventListener('pointercancel', endPointer, opt);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1.12 : 0.89;
      zoomAt(e.clientX, e.clientY, camera.zoom * dir);
    },
    { passive: false, signal: ac.signal },
  );

  ui.onSpeed = (value) => {
    if (state.preview) return;
    speed = value;
  };
  ui.onTool = (power) => {
    if (power) tool.current = power;
    ui.toast(power?.name || 'Hand');
  };
  ui.onBrush = (n) => {
    tool.brush = n;
  };
  ui.onMenu = async () => {
    if (state.preview) {
      ui.openCreate?.('god', state.world.seedCode);
      return;
    }
    ui.toast(`Seed ${state.world.seedCode}`);
    ui.showPause();
  };
  ui.onMinimap = (u, v) => {
    camera.x = u * state.world.w * TILE;
    camera.y = v * state.world.h * TILE;
    state.followId = -1;
  };
  ui.onInspectClose = () => {
    state._inspect = -1;
  };
  ui.onFollow = () => {
    if (state._inspect >= 0) {
      state.followId = state._inspect;
      ui.toast('Following');
    }
  };
  ui.onPrayer = (answer) => {
    const res = resolvePrayer(state, answer, hooks);
    if (!res.ok && res.reason === 'will') ui.toast('Not enough Divine Will');
    else audio.play(answer === 'punish' ? 'smite' : 'heal');
  };
  ui.onRecruit = () => {
    const res = recruitUnit(state);
    if (!res.ok) ui.toast(res.reason === 'food' ? 'Not enough food' : 'The camp cannot grow');
    else {
      ui.toast('Someone new takes up a tool');
      audio.play('spawn');
      buzz(12);
    }
  };
  ui.onAbility = () => {
    const res = castSpeciesAbility(state, hooks);
    if (!res.ok) {
      if (res.reason === 'cd') ui.toast(`Not ready (${Math.ceil(res.cd)}s)`);
      else ui.toast('The ability does not answer');
    } else buzz(20);
  };
  ui.onAskSave = async () => ui.showSaves(await listSaves(), 'save');
  ui.onAskLoad = async () => ui.showSaves(await listSaves(), 'load');
  ui.onAskChronicle = () => ui.showChronicle(state.chronicle);
  ui.onAskCensus = () => {
    const rows = census(state);
    const st = state.settlements[0];
    const extra = st
      ? `<p class="meta">${st.name} · Faith ${Math.round(st.faith)} · Fear ${Math.round(st.fear)} · Seed ${state.world.seedCode}</p>`
      : `<p class="meta">Seed ${state.world.seedCode}</p>`;
    ui.showCensus(rows, extra);
  };
  ui.onChronicleJump = (index) => {
    const entry = state.chronicle[index];
    if (!entry) return;
    camera.x = entry.x * TILE;
    camera.y = entry.y * TILE;
    camera.zoom = clampZoom(Math.max(camera.zoom, 1));
    ui.closeModal();
  };
  ui.onSaveSlot = async (slot) => {
    if (slot === 'auto') return;
    await persist(slot);
    ui.closeModal();
  };
  ui.onLoadSlot = async (slot) => {
    const row = await readSave(slot);
    ui.closeModal();
    if (row) requestLoad(row);
  };
  ui.onTutorialDone = (which) => {
    if (which === 'skip' || tutIndex + 1 >= steps.length) {
      localStorage.setItem(tutKey, '1');
      ui.showTutorial(null);
    } else {
      tutIndex += 1;
      ui.showTutorial(steps[tutIndex], tutIndex, steps.length);
    }
  };

  async function persist(slot) {
    if (state.preview) return;
    const payload = {
      v: 1,
      savedAt: Date.now(),
      label: `${state.mode === 'god' ? 'God' : 'Conquest'} · Year ${state.year} · ${state.world.seedCode}`,
      mode: state.mode,
      species: state.playerSpecies,
      difficulty: state.hard ? 'hard' : 'normal',
      world: packWorld(state.world),
      sim: snapshot(state),
    };
    await writeSave(slot, payload);
    ui.toast(slot === 'auto' ? 'Autosaved' : 'Saved');
  }

  document.addEventListener(
    'visibilitychange',
    () => {
      if (destroyed || state.preview) return;
      if (document.hidden) {
        hiddenWas = speed;
        speed = 0;
        persist('auto');
      } else if (hiddenWas != null) {
        speed = hiddenWas;
        hiddenWas = null;
      }
    },
    opt,
  );

  function drawMinimap() {
    const c = ui.minimap;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const world = state.world;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const ty = Math.min(world.h - 1, (y / h) * world.h | 0);
      for (let x = 0; x < w; x++) {
        const tx = Math.min(world.w - 1, (x / w) * world.w | 0);
        const biome = BIOMES[world.biome[ty * world.w + tx]];
        const col = biome.colors[0];
        const o = (y * w + x) * 4;
        img.data[o] = col[0];
        img.data[o + 1] = col[1];
        img.data[o + 2] = col[2];
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const viewW = app.screen.width / camera.zoom;
    const viewH = app.screen.height / camera.zoom;
    const rx = ((camera.x - viewW / 2) / (world.w * TILE)) * w;
    const ry = ((camera.y - viewH / 2) / (world.h * TILE)) * h;
    const rw = (viewW / (world.w * TILE)) * w;
    const rh = (viewH / (world.h * TILE)) * h;
    ctx.strokeStyle = '#f0d48a';
    ctx.lineWidth = 1;
    ctx.strokeRect(rx, ry, Math.max(2, rw), Math.max(2, rh));
  }

  function frame(dt, fps) {
    if (destroyed) return;
    if (!panning && pointers.size === 0) {
      camera.x -= camera.vx * dt;
      camera.y -= camera.vy * dt;
      camera.vx *= Math.pow(0.04, dt);
      camera.vy *= Math.pow(0.04, dt);
    }
    if (state.preview && !panning && pointers.size === 0) {
      camera.x += Math.sin(state.simTime * 0.2) * 18 * dt;
      camera.y += Math.cos(state.simTime * 0.16) * 12 * dt;
    }
    if (state.followId >= 0 && state.creatures.alive[state.followId] === 1 && !panning) {
      const tx = state.creatures.x[state.followId] * TILE;
      const ty = state.creatures.y[state.followId] * TILE;
      camera.x += (tx - camera.x) * Math.min(1, dt * 4);
      camera.y += (ty - camera.y) * Math.min(1, dt * 4);
    }
    if (hold) {
      hold.t += dt;
      const cost = Math.ceil(hold.power.cost * (state.godless ? 1.5 : 1));
      camera.preview = { x: hold.x, y: hold.y, r: hold.power.radius || 3, t: Math.min(1, hold.t / 0.48), ok: state.will >= cost };
      if (hold.t >= 0.48) {
        const power = hold.power;
        const x = hold.x;
        const y = hold.y;
        hold = null;
        camera.preview = null;
        ui.holdHint(0, 0, null);
        cast(power, x, y);
      }
    } else if (tool.current?.kind === 'brush' && painting) {
      camera.preview = { x: 0, y: 0, r: tool.brush, t: 0, ok: true };
    } else camera.preview = null;

    const t0 = performance.now();
    if (speed > 0 && !state.over) {
      acc += dt * speed;
      let steps = 0;
      while (acc >= 0.1 && steps < 5) {
        stepState(state, 0.1, hooks);
        acc -= 0.1;
        steps++;
      }
      if (acc > 0.1) acc = 0;
    }
    const tickMs = performance.now() - t0;
    const alpha = speed > 0 ? acc / 0.1 : 1;
    renderer.sync(state, camera, alpha, dt);
    audio.mood({
      rain: state.weather === 'rain',
      night: state.light < 0.4,
      war: state.mode === 'conquest' && warPulse(state),
    });
    if (!state.preview) {
      const phase = dayPhase(state.day);
      ui.updateHud({
        clock: `${seasonName(state.season)} · Year ${state.year} · ${phase}`,
        will: state.will,
        willMax: state.willMax,
        godless: state.godless,
        speed,
        mode: state.mode,
        food: state.settlements[0]?.food || 0,
      });
      saveAcc += dt;
      if (saveAcc > 120) {
        saveAcc = 0;
        persist('auto');
      }
      miniAcc += dt;
      if (miniAcc > 0.6) {
        miniAcc = 0;
        drawMinimap();
      }
      if (settings.perf) {
        let n = 0;
        for (let i = 0; i < state.hi; i++) if (state.creatures.alive[i] === 1) n++;
        ui.setPerf(`${fps.toFixed(0)} fps · ${n} beings · tick ${tickMs.toFixed(1)} ms`);
      } else ui.setPerf(null);
    }
    let living = 0;
    for (let i = 0; i < state.hi; i++) if (state.creatures.alive[i] === 1) living++;
    const bag = (globalThis.__AEON = globalThis.__AEON || {});
    bag.fps = fps;
    bag.creatures = living;
    bag.year = state.year;
    bag.tickMs = tickMs;
    bag.ready = true;
    bag.mode = state.mode;
    bag.preview = !!state.preview;
    bag.seed = state.world.seedCode;
    if (renderer.api?.errors?.length) bag.errors = renderer.api.errors.slice(-8);
  }

  function warPulse(s) {
    const cr = s.creatures;
    for (let i = 0; i < s.hi; i++) if (cr.alive[i] === 1 && cr.order[i] === 2) return true;
    return false;
  }

  function startTutorial() {
    if (state.preview) return;
    if (localStorage.getItem(tutKey)) return;
    tutIndex = 0;
    ui.showTutorial(steps[0], 0, steps.length);
  }

  function destroy() {
    destroyed = true;
    ac.abort();
    renderer.unmount();
  }

  return {
    frame,
    destroy,
    startTutorial,
    setSpeed: (v) => {
      speed = v;
    },
    get speed() {
      return speed;
    },
    state,
  };
}
