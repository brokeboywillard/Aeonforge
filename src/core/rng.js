export function createRng(seed) {
  let s = seed >>> 0;
  if (s === 0) s = 0x6d2b79f5;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(n) {
      return Math.floor(next() * n);
    },
    range(a, b) {
      return a + next() * (b - a);
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    chance(p) {
      return next() < p;
    },
    seed: seed >>> 0,
  };
}

export function parseSeed(str) {
  if (str == null || String(str).trim() === '') {
    const n = (Math.random() * 0xffffffff) >>> 0;
    return n === 0 ? 1 : n;
  }
  const raw = String(str).trim().toLowerCase();
  if (/^[0-9a-z]+$/.test(raw) && raw.length <= 8) {
    const n = parseInt(raw, 36);
    if (!Number.isNaN(n)) return n >>> 0 || 1;
  }
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) h = Math.imul(h ^ raw.charCodeAt(i), 16777619);
  return h >>> 0 || 1;
}

export function formatSeed(n) {
  return (n >>> 0).toString(36).toUpperCase();
}
