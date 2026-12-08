import { CONQUEST_SPECIES, POWERS, SEASONS, SHAPES, SIZES, TABS } from '../config/content.js';

const ICONS = {
  hand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 11V6.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11V7.5a1.5 1.5 0 0 1 3 0V13c0 3.5-2 6.5-6 6.5S6 16 6 13v-2.2a1.5 1.5 0 0 1 2.2-1.3"/></svg>',
  land: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 17c2-4 4-4 6-1s4 2 6-2 4-1 6 2"/><path d="M4 19h16"/></svg>',
  life: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.6-7 10-7 10z"/></svg>',
  sky: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 16h10a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6-1A3.5 3.5 0 0 0 7 16z"/><path d="M8 19l-1 2M12 19v2M16 19l1 2"/></svg>',
  divine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3l1.6 4.2L18 9l-4.4 1.8L12 15l-1.6-4.2L6 9l4.4-1.8z"/><path d="M6 16l.8 2 .2.8L5 20M18 16l-.8 2-.2.8L19 20"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 10v4h3l4 3V7L7 10H4z"/><path d="M16 10l4 4M20 10l-4 4"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 10v4h3l4 3V7L7 10H4z"/><path d="M16 9a4 4 0 0 1 0 6"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>',
};

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function createUI(settings) {
  const root = document.getElementById('ui');
  root.appendChild(el('<div id="vignette"></div>'));
  const mute = el(`<button id="mute" class="iconbtn" aria-label="Mute">${settings.mute ? ICONS.mute : ICONS.sound}</button>`);
  const full = el(`<button id="fullbtn" class="iconbtn" aria-label="Fullscreen">${ICONS.full}</button>`);
  root.append(mute, full);

  const title = el(`<div id="title" class="screen"><div class="card panel">
    <h1 class="logo">AEONFORGE</h1>
    <p class="tagline">Shape the world. Or claim it.</p>
    <div class="stack">
      <button class="primary" data-act="god">God Mode</button>
      <button data-act="conquest">Conquest</button>
      <button data-act="continue" id="btn-continue" disabled>Continue</button>
      <button class="ghost" data-act="settings">Settings</button>
    </div>
  </div></div>`);

  const create = el('<div id="create" class="screen hidden"></div>');
  const topbar = el(`<div id="topbar" class="hidden">
    <div class="clock" id="clock">Year 1</div>
    <div class="will" id="will"><i></i><em>Will</em></div>
    <div class="speeds">
      <button data-speed="0" aria-label="Pause">❚❚</button>
      <button data-speed="1" class="on">1×</button>
      <button data-speed="3">3×</button>
      <button data-speed="10">10×</button>
      <button data-act="menu" aria-label="Menu">${ICONS.gear}</button>
    </div>
  </div>`);
  const mini = el('<div id="minimapWrap" class="panel hidden"><canvas id="minimap" width="96" height="96"></canvas></div>');
  const dock = el('<div id="dock" class="hidden"></div>');
  const drawer = el('<div id="drawer" class="panel"></div>');
  const inspect = el('<div id="inspect" class="panel hidden"></div>');
  const prayer = el('<div id="prayer" class="panel hidden"></div>');
  const tutorial = el('<div id="tutorial" class="panel hidden"></div>');
  const toast = el('<div id="toast" class="panel"></div>');
  const hold = el('<div id="holdhint" class="panel hidden">Hold</div>');
  const perf = el('<div id="perf" class="hidden"></div>');
  const modal = el('<div id="modal" class="hidden"></div>');
  const loading = el('<div id="loading" class="screen hidden"><div class="card panel"><h2>Forging the world</h2><p id="loadp">0%</p></div></div>');

  root.append(title, create, loading, topbar, mini, drawer, inspect, prayer, tutorial, dock, toast, hold, perf, modal);

  applySettings(settings);

  const live = { paintPortrait: null };
  const api = {
    settings,
    onGod: null,
    onConquest: null,
    onContinue: null,
    onLaunch: null,
    onSpeed: null,
    onTool: null,
    onBrush: null,
    onMenu: null,
    onMinimap: null,
    onInspectClose: null,
    onFollow: null,
    onPrayer: null,
    onTutorialDone: null,
    onSaveSlot: null,
    onLoadSlot: null,
    onSettings: null,
    onTitle: null,
    onRecruit: null,
    onAbility: null,
    onChronicleJump: null,
    onAskSave: null,
    onAskLoad: null,
    onAskChronicle: null,
    onAskCensus: null,
    minimap: mini.querySelector('canvas'),
  };

  function applySettings(s) {
    document.documentElement.style.setProperty('--ui', String(s.uiScale || 1));
    document.body.classList.toggle('left-hand', !!s.leftHand);
    mute.innerHTML = s.mute ? ICONS.mute : ICONS.sound;
  }

  mute.addEventListener('click', () => {
    settings.mute = !settings.mute;
    applySettings(settings);
    api.onSettings?.(settings);
  });
  full.addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  title.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'god') api.onGod?.();
    if (act === 'conquest') api.onConquest?.();
    if (act === 'continue') api.onContinue?.();
    if (act === 'settings') openSettings();
  });

  topbar.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.speed != null) {
      topbar.querySelectorAll('.speeds button').forEach((n) => n.classList.remove('on'));
      if (b.dataset.speed !== 'menu') b.classList.add('on');
      if (b.dataset.act === 'menu') api.onMenu?.();
      else api.onSpeed?.(Number(b.dataset.speed));
    } else if (b.dataset.act === 'menu') api.onMenu?.();
  });

  mini.addEventListener('pointerdown', (e) => {
    const r = api.minimap.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width;
    const v = (e.clientY - r.top) / r.height;
    api.onMinimap?.(u, v);
  });

  let continueOk = false;
  function showTitle(hasContinue) {
    if (typeof hasContinue === 'boolean') continueOk = hasContinue;
    title.classList.remove('hidden');
    create.classList.add('hidden');
    loading.classList.add('hidden');
    setPlayUi(false);
    modal.classList.add('hidden');
    const btn = title.querySelector('#btn-continue');
    btn.disabled = !continueOk;
  }

  function setPlayUi(on) {
    topbar.classList.toggle('hidden', !on);
    mini.classList.toggle('hidden', !on);
    dock.classList.toggle('hidden', !on);
    if (!on) {
      drawer.classList.remove('open');
      inspect.classList.add('hidden');
      prayer.classList.add('hidden');
      tutorial.classList.add('hidden');
    }
  }

  function setLoading(p) {
    if (p == null) {
      loading.classList.add('hidden');
      return;
    }
    loading.classList.remove('hidden');
    title.classList.add('hidden');
    create.classList.add('hidden');
    loading.querySelector('#loadp').textContent = `${Math.round(p * 100)}%`;
  }

  function openCreate(mode, seedCode) {
    title.classList.add('hidden');
    create.classList.remove('hidden');
    create.innerHTML = '';
    const card = el('<div class="card panel"></div>');
    card.append(el(`<h2>${mode === 'god' ? 'New World' : 'Conquest'}</h2>`));
    if (mode === 'conquest') {
      const box = el('<div class="stack" id="species"></div>');
      for (const sp of CONQUEST_SPECIES) {
        const b = el(`<button class="species-card ${sp.id === 'human' ? 'on' : ''}" data-species="${sp.id}">
          <canvas width="48" height="48" data-unit="${sp.unit}"></canvas>
          <span><b>${sp.name}</b><span>${sp.title}. ${sp.blurb}</span></span>
        </button>`);
        box.append(b);
      }
      card.append(box);
    }
    card.append(choiceRow('size', SIZES, mode === 'conquest' ? 'small' : 'small'));
    card.append(choiceRow('shape', SHAPES, 'continents'));
    if (mode === 'conquest') {
      card.append(choiceRow('difficulty', [
        { id: 'normal', name: 'Normal', blurb: 'Even start' },
        { id: 'hard', name: 'Hard', blurb: 'Rivals field more' },
      ], 'normal'));
    }
    const field = el(`<div class="field"><input id="seed" maxlength="12" value="${seedCode}" aria-label="Seed"/><button type="button" id="reroll">New seed</button></div>`);
    card.append(field);
    card.append(el('<div class="row"><button id="back" class="ghost">Back</button><button id="go" class="primary">Begin</button></div>'));
    create.append(card);
    card.querySelectorAll('canvas').forEach((c) => live.paintPortrait?.(c, c.dataset.unit));
    card.addEventListener('click', (e) => {
      const species = e.target.closest('[data-species]');
      if (species) {
        card.querySelectorAll('[data-species]').forEach((n) => n.classList.remove('on'));
        species.classList.add('on');
      }
      const choice = e.target.closest('.choice');
      if (choice) {
        choice.parentElement.querySelectorAll('.choice').forEach((n) => n.classList.remove('on'));
        choice.classList.add('on');
      }
      if (e.target.id === 'reroll') {
        card.querySelector('#seed').value = Math.floor(Math.random() * 0xffffffff).toString(36).toUpperCase();
      }
      if (e.target.id === 'back') showTitle();
      if (e.target.id === 'go') {
        const pick = (group) => card.querySelector(`#${group} .choice.on`)?.dataset.id;
        api.onLaunch?.({
          mode,
          sizeId: pick('size'),
          shape: pick('shape'),
          difficulty: pick('difficulty') || 'normal',
          species: card.querySelector('[data-species].on')?.dataset.species || 'human',
          seedText: card.querySelector('#seed').value,
        });
      }
    });
  }

  function choiceRow(id, items, current) {
    const row = el(`<div class="row" id="${id}"></div>`);
    for (const item of items) {
      row.append(el(`<button type="button" class="choice ${item.id === current ? 'on' : ''}" data-id="${item.id}"><b>${item.name}</b><span>${item.blurb || ''}</span></button>`));
    }
    return row;
  }

  function buildDock(mode) {
    dock.innerHTML = '';
    if (mode === 'conquest') {
      const tabs = [
        ['hand', 'Hand', ICONS.hand],
        ['move', 'Move', ICONS.land],
        ['recruit', 'Recruit', ICONS.life],
        ['ability', 'Ability', ICONS.divine],
        ['menu', 'Menu', ICONS.gear],
      ];
      for (const [id, name, icon] of tabs) {
        const b = el(`<button data-tab="${id}" class="${id === 'hand' ? 'on' : ''}">${icon}<span>${name}</span></button>`);
        dock.append(b);
      }
    } else {
      const icons = { hand: ICONS.hand, terrain: ICONS.land, life: ICONS.life, nature: ICONS.sky, divine: ICONS.divine };
      for (const tab of TABS) {
        const b = el(`<button data-tab="${tab.id}" class="${tab.id === 'hand' ? 'on' : ''}">${icons[tab.id]}<span>${tab.name}</span></button>`);
        dock.append(b);
      }
    }
  }

  dock.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const tab = b.dataset.tab;
    if (tab === 'recruit') {
      api.onRecruit?.();
      return;
    }
    if (tab === 'ability') {
      api.onAbility?.();
      return;
    }
    if (tab === 'menu') {
      api.onMenu?.();
      return;
    }
    dock.querySelectorAll('button').forEach((n) => n.classList.remove('on'));
    b.classList.add('on');
    if (tab === 'move') {
      api.onTool?.({ id: 'move', kind: 'move' });
      drawer.classList.remove('open');
      return;
    }
    if (tab === 'hand') {
      api.onTool?.({ id: 'hand', kind: 'tool' });
      drawer.classList.remove('open');
      return;
    }
    openDrawer(tab);
  });

  function openDrawer(tab) {
    const powers = POWERS.filter((p) => p.tab === tab);
    drawer.innerHTML = '';
    drawer.classList.add('open');
    for (const p of powers) {
      const b = el(`<button class="power" data-power="${p.id}"><b>${p.name}</b><small>${p.cost ? p.cost + ' Will' : p.blurb}</small></button>`);
      drawer.append(b);
    }
    if (powers.some((p) => p.kind === 'brush')) {
      const brushes = el('<div class="brushes"></div>');
      for (const n of [1, 2, 4]) {
        brushes.append(el(`<button data-brush="${n}" class="${n === 1 ? 'on' : ''}">Brush ${n}</button>`));
      }
      drawer.append(brushes);
    }
  }

  drawer.addEventListener('click', (e) => {
    const power = e.target.closest('[data-power]');
    if (power) {
      drawer.querySelectorAll('.power').forEach((n) => n.classList.remove('on'));
      power.classList.add('on');
      const found = POWERS.find((p) => p.id === power.dataset.power);
      api.onTool?.(found);
    }
    const brush = e.target.closest('[data-brush]');
    if (brush) {
      drawer.querySelectorAll('[data-brush]').forEach((n) => n.classList.remove('on'));
      brush.classList.add('on');
      api.onBrush?.(Number(brush.dataset.brush));
    }
  });

  function updateHud(data) {
    const clock = topbar.querySelector('#clock');
    clock.textContent = data.clock;
    const bar = topbar.querySelector('.will i');
    const em = topbar.querySelector('.will em');
    bar.style.width = `${Math.round((data.will / data.willMax) * 100)}%`;
    em.textContent = data.godless ? `Will ${Math.floor(data.will)} · Godless` : `Will ${Math.floor(data.will)}`;
    if (data.mode === 'conquest') {
      em.textContent = `Food ${data.food | 0}`;
      bar.style.width = `${Math.min(100, data.food / 2)}%`;
    }
    topbar.querySelectorAll('.speeds button').forEach((n) => {
      if (n.dataset.speed != null) n.classList.toggle('on', Number(n.dataset.speed) === data.speed);
    });
  }

  function showInspect(data) {
    if (!data) {
      inspect.classList.add('hidden');
      return;
    }
    drawer.classList.remove('open');
    inspect.classList.remove('hidden');
    if (data.kind === 'creature') {
      inspect.innerHTML = `<div class="inspect-head"><canvas class="portrait" width="72" height="72" id="port"></canvas>
        <div class="bars"><h3>${data.name}</h3><div>${data.species} · ${data.pose}</div>
        <div class="bar hp"><i style="width:${Math.max(0, (data.hp / data.hpMax) * 100)}%"></i></div>
        <div class="bar food"><i style="width:${Math.max(0, (1 - data.hunger) * 100)}%"></i></div></div></div>
        <div class="pills">${data.traits.map((t) => `<span class="pill" title="${t.blurb}">${t.name}</span>`).join('')}</div>
        <p class="meta">Age ${data.age.toFixed(1)} / ${data.lifespan} · Kills ${data.kills}${data.friend ? ` · Friend of ${data.friend}` : ''}${data.rival ? ` · Rival ${data.rival}` : ''}${data.mother ? ` · Child of ${data.mother}` : ''}</p>
        <div class="row"><button id="follow">Follow</button><button id="closeInspect" class="ghost">Close</button></div>`;
      const port = inspect.querySelector('#port');
      live.paintPortrait?.(port, data.speciesIndex);
    } else if (data.kind === 'settlement') {
      inspect.innerHTML = `<h3>${data.name}</h3><p class="meta">${data.razed ? 'In ruins. ' : ''}${data.personality} · People ${data.pop}</p>
        <p class="meta">Faith ${Math.round(data.faith)} · Fear ${Math.round(data.fear)} · Food ${Math.floor(data.food)} · Wood ${Math.floor(data.wood)}</p>
        <p class="meta">${data.altar ? 'Appeasement altar. ' : ''}${data.shrine ? 'A shrine bears your name. ' : ''}${data.trauma ? 'Skyfall Trauma marks this people.' : ''}</p>
        <button id="closeInspect" class="ghost">Close</button>`;
    } else {
      inspect.innerHTML = `<h3>${data.name}</h3><p class="meta">${data.blurb}</p><p class="meta">${(data.tags || []).join(' · ') || 'Empty ground.'}</p><button id="closeInspect" class="ghost">Close</button>`;
    }
  }

  function SPECIES_INDEX(i) {
    return i;
  }

  inspect.addEventListener('click', (e) => {
    if (e.target.id === 'closeInspect') {
      inspect.classList.add('hidden');
      api.onInspectClose?.();
    }
    if (e.target.id === 'follow') api.onFollow?.();
  });

  function showPrayer(p) {
    if (!p) {
      prayer.classList.add('hidden');
      return;
    }
    prayer.classList.remove('hidden');
    prayer.innerHTML = `<h3>A prayer</h3><p class="meta">${p.text}</p>
      <div class="row"><button id="grant" class="primary">Grant</button><button id="refuse">Refuse</button><button id="punish">Punish</button></div>`;
  }

  prayer.addEventListener('click', (e) => {
    if (e.target.id === 'grant') api.onPrayer?.('grant');
    if (e.target.id === 'refuse') api.onPrayer?.('refuse');
    if (e.target.id === 'punish') api.onPrayer?.('punish');
  });

  let toastTimer = 0;
  function toastMsg(text) {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  function holdHint(x, y, text) {
    if (!text) {
      hold.classList.add('hidden');
      return;
    }
    hold.classList.remove('hidden');
    hold.textContent = text;
    hold.style.left = `${x}px`;
    hold.style.top = `${y}px`;
  }

  function openModal(html) {
    modal.classList.remove('hidden');
    modal.innerHTML = `<div class="card panel">${html}</div>`;
  }

  function closeModal() {
    modal.classList.add('hidden');
  }

  function applySettingTarget(target) {
    if (!target?.dataset?.setting) return;
    const key = target.dataset.setting;
    if (target.type === 'checkbox') settings[key] = target.checked;
    else if (target.type === 'range') settings[key] = Number(target.value);
    else if (target.dataset.setting === 'fps') settings[key] = Number(target.value);
    else settings[key] = target.value;
    applySettings(settings);
    api.onSettings?.(settings);
  }

  modal.addEventListener('change', (e) => applySettingTarget(e.target));

  modal.addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
    const slot = e.target.closest('[data-save]');
    if (slot) api.onSaveSlot?.(slot.dataset.save);
    const load = e.target.closest('[data-load]');
    if (load) api.onLoadSlot?.(load.dataset.load);
    const jump = e.target.closest('[data-jump]');
    if (jump) api.onChronicleJump?.(Number(jump.dataset.jump));
    if (e.target.id === 'closeModal') closeModal();
    if (e.target.id === 'toTitle') api.onTitle?.();
    if (e.target.id === 'openSettings') openSettings();
    if (e.target.id === 'openSave') api.onAskSave?.();
    if (e.target.id === 'openLoad') api.onAskLoad?.();
    if (e.target.id === 'openChronicle') api.onAskChronicle?.();
    if (e.target.id === 'openCensus') api.onAskCensus?.();
    applySettingTarget(e.target);
  });

  function openSettings() {
    openModal(`<h2>Settings</h2>
      <label class="setting">Quality <select data-setting="quality"><option ${settings.quality === 'low' ? 'selected' : ''}>low</option><option ${settings.quality === 'med' ? 'selected' : ''}>med</option><option ${settings.quality === 'high' ? 'selected' : ''}>high</option></select></label>
      <label class="setting">Frame cap <select data-setting="fps"><option value="30" ${settings.fps == 30 ? 'selected' : ''}>30</option><option value="60" ${settings.fps == 60 ? 'selected' : ''}>60</option></select></label>
      <label class="setting">Music <input data-setting="music" type="range" min="0" max="1" step="0.05" value="${settings.music}"/></label>
      <label class="setting">Effects <input data-setting="sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfx}"/></label>
      <label class="setting">UI scale <input data-setting="uiScale" type="range" min="0.85" max="1.35" step="0.05" value="${settings.uiScale}"/></label>
      <label class="setting">Blood <input data-setting="blood" type="checkbox" ${settings.blood ? 'checked' : ''}/></label>
      <label class="setting">Damage numbers <input data-setting="numbers" type="checkbox" ${settings.numbers ? 'checked' : ''}/></label>
      <label class="setting">Haptics <input data-setting="haptics" type="checkbox" ${settings.haptics ? 'checked' : ''}/></label>
      <label class="setting">Left-handed dock <input data-setting="leftHand" type="checkbox" ${settings.leftHand ? 'checked' : ''}/></label>
      <label class="setting">Performance overlay <input data-setting="perf" type="checkbox" ${settings.perf ? 'checked' : ''}/></label>
      <p class="meta">Quality changes resolution the next time the page loads. Frame cap applies now.</p>
      <button id="closeModal">Close</button>`);
  }

  function showPause() {
    openModal(`<h2>Aeonforge</h2>
      <div class="stack">
        <button id="closeModal" class="primary">Resume</button>
        <button id="openSave">Save</button>
        <button id="openLoad">Load</button>
        <button id="openChronicle">Chronicle</button>
        <button id="openCensus">Ledger</button>
        <button id="openSettings">Settings</button>
        <button id="toTitle" class="ghost">Title</button>
      </div>`);
  }

  function showSaves(rows, mode) {
    const html = rows
      .map((r) => {
        const label = r.empty ? 'Empty slot' : `${r.label} · ${new Date(r.savedAt).toLocaleString()}`;
        const attr = mode === 'save' ? `data-save="${r.key}"` : `data-load="${r.key}"`;
        return `<button class="slot" ${attr} ${mode === 'load' && r.empty ? 'disabled' : ''}>${r.key === 'auto' ? 'Autosave' : r.key} — ${label}</button>`;
      })
      .join('');
    openModal(`<h2>${mode === 'save' ? 'Save' : 'Load'}</h2>${html}<button id="closeModal" class="ghost">Close</button>`);
  }

  function showChronicle(entries) {
    const html = entries
      .map((e, i) => `<button data-jump="${i}">Year ${e.year} — ${e.text}</button>`)
      .join('');
    openModal(`<h2>Chronicle</h2><div class="chronicle">${html || '<p>No history yet.</p>'}</div><button id="closeModal" class="ghost">Close</button>`);
  }

  function showCensus(rows, extra) {
    const html = rows.map((r) => `<p class="meta">${r.name}: ${r.n}${r.extinct ? ' (gone)' : ''}</p>`).join('');
    openModal(`<h2>Ledger</h2>${extra || ''}${html}<button id="closeModal" class="ghost">Close</button>`);
  }

  function showVictory(data) {
    openModal(`<h2>${data.win ? 'Victory' : 'Defeat'}</h2><p>${data.text}</p><p class="meta">${data.sub || ''}</p><button id="toTitle" class="primary">Title</button>`);
  }

  function showTutorial(step, index, total) {
    if (!step) {
      tutorial.classList.add('hidden');
      return;
    }
    tutorial.classList.remove('hidden');
    tutorial.innerHTML = `<h3>How to play</h3><p class="meta">${step}</p><div class="row"><button id="tutSkip" class="ghost">Skip</button><button id="tutNext" class="primary">${index + 1 >= total ? 'Done' : 'Next'}</button></div>`;
  }

  tutorial.addEventListener('click', (e) => {
    if (e.target.id === 'tutSkip') api.onTutorialDone?.('skip');
    if (e.target.id === 'tutNext') api.onTutorialDone?.('next');
  });

  function setPerf(text) {
    if (!text) {
      perf.classList.add('hidden');
      return;
    }
    perf.classList.remove('hidden');
    perf.textContent = text;
  }

  function hideBoot() {
    document.getElementById('boot')?.classList.add('hidden');
  }

  Object.assign(api, {
    showTitle,
    openCreate,
    setPlayUi,
    setLoading,
    buildDock,
    updateHud,
    showInspect,
    showPrayer,
    toast: toastMsg,
    holdHint,
    showPause,
    showSaves,
    showChronicle,
    showCensus,
    showVictory,
    showTutorial,
    closeModal,
    setPerf,
    hideBoot,
    applySettings,
    seasonName: (i) => SEASONS[i] || 'Spring',
  });
  Object.defineProperty(api, 'paintPortrait', {
    get() {
      return live.paintPortrait;
    },
    set(fn) {
      live.paintPortrait = fn;
    },
  });
  return api;
}
