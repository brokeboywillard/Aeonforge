import './style.css';
import { createAudio } from './audio/audio.js';
import { loadSettings } from './save/idb.js';
import { startApp } from './play.js';
import { createUI } from './ui/ui.js';

const boot = document.getElementById('boot');

window.addEventListener('error', (event) => {
  const bag = (globalThis.__AEON = globalThis.__AEON || { errors: [] });
  bag.errors = bag.errors || [];
  bag.errors.push(String(event.message || event.error || 'error'));
});

window.addEventListener('unhandledrejection', (event) => {
  const bag = (globalThis.__AEON = globalThis.__AEON || { errors: [] });
  bag.errors = bag.errors || [];
  bag.errors.push(String(event.reason || 'rejection'));
});

if (!globalThis.PIXI) {
  boot.textContent = 'PixiJS did not load. Reload when the network is back.';
} else {
  const settings = loadSettings();
  const ui = createUI(settings);
  const audio = createAudio();
  document.body.classList.toggle('left-hand', !!settings.leftHand);
  startApp({ ui, audio, settings }).catch((err) => {
    console.error(err);
    boot.textContent = 'The forge could not start.';
    boot.classList.remove('hidden');
  });
}
