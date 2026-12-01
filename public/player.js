const params = new URLSearchParams(location.search);
const video = document.querySelector('#video');
const shell = document.querySelector('#player-shell');
const error = document.querySelector('#error');

const src = params.get('src');
const color = params.get('accent') || 'a6f36a';
const radius = Number(params.get('radius'));

shell.style.setProperty('--accent', /^([a-f0-9]{6})$/i.test(color) ? `#${color}` : '#a6f36a');
shell.style.setProperty('--radius', `${Number.isFinite(radius) ? Math.min(28, Math.max(0, radius)) : 12}px`);
video.controls = params.get('controls') !== 'false';
video.loop = params.get('loop') === 'true';
video.muted = params.get('autoplay') === 'true';
video.autoplay = params.get('autoplay') === 'true';

try {
  const url = new URL(src || '');
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    video.src = url.href;
  } else {
    error.hidden = false;
  }
} catch {
  error.hidden = false;
}

video.addEventListener('error', () => { error.hidden = false; }, { once: true });
