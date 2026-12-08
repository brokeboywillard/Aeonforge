export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export function hash3(x, y, z = 0) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + (z | 0) * 1440662683;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function packColor(r, g, b, a = 255) {
  return ((a << 24) | (b << 16) | (g << 8) | (r & 255)) >>> 0;
}

export function shadeColor(col, f) {
  const r = Math.min(255, ((col & 255) * f) | 0);
  const g = Math.min(255, (((col >>> 8) & 255) * f) | 0);
  const b = Math.min(255, (((col >>> 16) & 255) * f) | 0);
  const a = col >>> 24;
  return packColor(r, g, b, a);
}

export function makeBuffer(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(w, h);
  const px = new Uint32Array(img.data.buffer, img.data.byteOffset, img.data.length >>> 2);
  return { c, ctx, img, px, w, h };
}

export function commitBuffer(b) {
  b.ctx.putImageData(b.img, 0, 0);
  return b.c;
}

export function b64encode(u8) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    const sub = u8.subarray(i, i + chunk);
    s += String.fromCharCode.apply(null, sub);
  }
  return btoa(s);
}

export function b64decode(b64, length) {
  const bin = atob(b64);
  const out = new Uint8Array(length || bin.length);
  const n = Math.min(out.length, bin.length);
  for (let i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
