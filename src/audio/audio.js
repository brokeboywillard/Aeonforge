export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let sfxGain = null;
  let ambientGain = null;
  let rainGain = null;
  let padFilter = null;
  let warGain = null;
  let started = false;
  const settings = { music: 0.6, sfx: 0.8, mute: false };

  function unlock() {
    if (started) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = settings.mute ? 0 : 1;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = settings.music;
    musicGain.connect(master);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = settings.sfx;
    sfxGain.connect(master);
    ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.9;
    ambientGain.connect(master);
    buildPad();
    buildWind();
    buildRain();
    buildWar();
    started = true;
    } catch (err) {
      console.warn(err);
      started = false;
    }
  }

  function noiseBuffer() {
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function buildPad() {
    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.value = 0.07;
    padFilter.connect(g);
    g.connect(musicGain);
    const notes = [110, 164.81, 220];
    for (const freq of notes) {
      const o = ctx.createOscillator();
      o.type = freq > 200 ? 'sine' : 'triangle';
      o.frequency.value = freq;
      const og = ctx.createGain();
      og.gain.value = freq > 200 ? 0.25 : 0.5;
      o.connect(og);
      og.connect(padFilter);
      o.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lg = ctx.createGain();
    lg.gain.value = 160;
    lfo.connect(lg);
    lg.connect(padFilter.frequency);
    lfo.start();
  }

  function buildWind() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const g = ctx.createGain();
    g.gain.value = 0.035;
    src.connect(f);
    f.connect(g);
    g.connect(ambientGain);
    src.start();
  }

  function buildRain() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1200;
    f.Q.value = 0.6;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    src.connect(f);
    f.connect(rainGain);
    rainGain.connect(ambientGain);
    src.start();
  }

  function buildWar() {
    warGain = ctx.createGain();
    warGain.gain.value = 0;
    warGain.connect(musicGain);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 82;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    o.connect(g);
    g.connect(warGain);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 3;
    const lg = ctx.createGain();
    lg.gain.value = 30;
    lfo.connect(lg);
    lg.connect(o.frequency);
    o.start();
    lfo.start();
  }

  function envGain(target, freq, dur, type, vol) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = vol;
    o.connect(g);
    g.connect(target);
    const t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, freq, vol) {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(sfxGain);
    const t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function play(type) {
    if (!started || settings.mute) return;
    if (type === 'hit') noiseBurst(0.08, 900, 0.12);
    else if (type === 'death') noiseBurst(0.2, 300, 0.16);
    else if (type === 'smite' || type === 'meteor') {
      noiseBurst(0.6, 180, 0.35);
      envGain(sfxGain, 70, 0.5, 'sine', 0.2);
    } else if (type === 'spawn' || type === 'heal' || type === 'inspire') {
      envGain(sfxGain, 520, 0.12, 'sine', 0.08);
      envGain(sfxGain, 780, 0.18, 'sine', 0.06);
    } else if (type === 'howl') envGain(sfxGain, 220, 0.4, 'sawtooth', 0.05);
    else if (type === 'ui') envGain(sfxGain, 660, 0.05, 'square', 0.04);
    else if (type === 'brush') envGain(sfxGain, 180, 0.07, 'sine', 0.03);
  }

  function mood({ rain, night, war }) {
    if (!started) return;
    const now = ctx.currentTime;
    if (rainGain) rainGain.gain.setTargetAtTime(rain ? 0.12 : 0, now, 0.4);
    if (padFilter) padFilter.frequency.setTargetAtTime(night ? 280 : rain ? 360 : 640, now, 0.6);
    if (warGain) warGain.gain.setTargetAtTime(war ? 0.9 : 0, now, 0.5);
  }

  function applySettings(next) {
    settings.music = next.music;
    settings.sfx = next.sfx;
    settings.mute = next.mute;
    if (!started) return;
    master.gain.value = next.mute ? 0 : 1;
    musicGain.gain.value = next.music;
    sfxGain.gain.value = next.sfx;
  }

  return { unlock, play, mood, applySettings, settings };
}
