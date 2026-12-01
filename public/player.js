const params = new URLSearchParams(location.search);
const id = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '');
const video = document.querySelector('#video');
const shell = document.querySelector('#player-shell');
const error = document.querySelector('#error');

const isValidId = /^[a-f0-9]{24}$/.test(id);
const color = params.get('accent') || 'a6f36a';
const radius = Number(params.get('radius'));

shell.style.setProperty('--accent', /^([a-f0-9]{6})$/i.test(color) ? `#${color}` : '#a6f36a');
shell.style.setProperty('--radius', `${Number.isFinite(radius) ? Math.min(28, Math.max(0, radius)) : 12}px`);
video.controls = params.get('controls') !== 'false';
video.loop = params.get('loop') === 'true';
video.muted = params.get('autoplay') === 'true';
video.autoplay = params.get('autoplay') === 'true';

async function loadVideo() {
  if (!isValidId) {
    error.hidden = false;
    return;
  }

  try {
    const response = await fetch(`/api/videos/${id}`);
    if (!response.ok) throw new Error('Video not found');
    const result = await response.json();
    video.src = result.url;
  } catch {
    error.hidden = false;
  }

  video.addEventListener('error', () => { error.hidden = false; }, { once: true });
}

loadVideo();
