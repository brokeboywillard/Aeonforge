import { b64decode, b64encode } from '../core/util.js';

const DB = 'aeonforge';
const STORE = 'slots';
const SETTING_KEY = 'aeonforge-settings';

const WORLD_KEYS = ['elev', 'moist', 'temp', 'biome', 'river', 'tree', 'grass', 'scorch', 'fire', 'res', 'bare'];

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet(key) {
  const db = await openDB();
  const value = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value;
}

export async function idbSet(key, value) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function idbKeys() {
  const db = await openDB();
  const keys = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAllKeys();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return keys;
}

export function loadSettings() {
  const defaults = {
    quality: 'high',
    fps: 60,
    blood: false,
    numbers: true,
    haptics: true,
    music: 0.55,
    sfx: 0.75,
    uiScale: 1,
    leftHand: false,
    mute: false,
    perf: false,
  };
  try {
    const raw = localStorage.getItem(SETTING_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTING_KEY, JSON.stringify(settings));
}

export function packWorld(world) {
  const out = {
    w: world.w,
    h: world.h,
    seed: world.seed,
    seedCode: world.seedCode,
    shape: world.shape,
    sizeId: world.sizeId,
  };
  for (const key of WORLD_KEYS) out[key] = b64encode(world[key]);
  if (world.fog) out.fog = b64encode(world.fog);
  return out;
}

export function unpackWorld(data) {
  const n = data.w * data.h;
  const world = {
    w: data.w,
    h: data.h,
    seed: data.seed,
    seedCode: data.seedCode,
    shape: data.shape,
    sizeId: data.sizeId,
    dirty: new Set(),
    overviewDirty: true,
    maskDirty: true,
    sites: [],
    fog: data.fog ? b64decode(data.fog, n) : null,
  };
  for (const key of WORLD_KEYS) world[key] = b64decode(data[key], n);
  return world;
}

export async function writeSave(slot, payload) {
  await idbSet(slot, payload);
}

export async function readSave(slot) {
  return idbGet(slot);
}

export async function listSaves() {
  const keys = ['auto', 'slot1', 'slot2', 'slot3'];
  const out = [];
  for (const key of keys) {
    const row = await idbGet(key);
    out.push(row ? { key, ...metaOf(row) } : { key, empty: true });
  }
  return out;
}

function metaOf(row) {
  return {
    empty: false,
    label: row.label,
    savedAt: row.savedAt,
    mode: row.mode,
  };
}
