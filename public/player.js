const params = new URLSearchParams(location.search);
const video = document.querySelector('#video');
const shell = document.querySelector('#player-shell');
const error = document.querySelector('#error');
const src = params.get('src');
const color = params.get('accent') || 'a6f36a';
const radius = Number(params.get('radius'));
const title = params.get('title') || 'Video';

shell.style.setProperty('--accent', /^([a-f0-9]{6})$/i.test(color) ? `#${color}` : '#a6f36a');
shell.style.setProperty('--radius', `${Number.isFinite(radius) ? Math.min(48, Math.max(0, radius)) : 12}px`);
video.controls = params.get('controls') !== 'false';
video.loop = params.get('loop') === 'true';
video.muted = params.get('muted') === 'true' || params.get('autoplay') === 'true';
video.autoplay = params.get('autoplay') === 'true';
document.title = `${title} · VideoLink`;

function resolveSource(value) {
  let url;
  try { url = new URL(value || ''); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  let match;

  if (host === 'youtu.be') {
    match = url.pathname.match(/^\/([\w-]{11})/);
    if (match) return { provider: 'youtube', id: match[1] };
  }
  if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return { provider: 'youtube', id };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    match = url.pathname.match(/(?:video\/)?(\d+)/);
    if (match) return { provider: 'vimeo', id: match[1] };
  }
  if (/\.(mp4|webm|ogg|mov)$/i.test(url.pathname)) return { provider: 'file', url: url.href };
  return null;
}

function providerUrl(source) {
  const options = new URLSearchParams();
  const flag = (name) => params.get(name) === 'true' ? '1' : '0';
  if (source.provider === 'youtube') {
    options.set('autoplay', flag('autoplay'));
    options.set('mute', flag('muted') === '1' || flag('autoplay') === '1' ? '1' : '0');
    options.set('loop', flag('loop'));
    options.set('controls', flag('controls'));
    if (params.get('loop') === 'true') options.set('playlist', source.id);
    return `https://www.youtube-nocookie.com/embed/${source.id}?${options}`;
  }
  options.set('autoplay', flag('autoplay'));
  options.set('muted', flag('muted') === '1' || flag('autoplay') === '1' ? '1' : '0');
  options.set('loop', flag('loop'));
  options.set('controls', flag('controls'));
  return `https://player.vimeo.com/video/${source.id}?${options}`;
}

const source = resolveSource(src);
if (!source) {
  error.hidden = false;
} else if (source.provider === 'file') {
  video.src = source.url;
  video.addEventListener('error', () => { error.hidden = false; }, { once: true });
} else {
  video.remove();
  const frame = document.createElement('iframe');
  frame.src = providerUrl(source);
  frame.title = title;
  frame.allow = 'autoplay; fullscreen; picture-in-picture';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  shell.append(frame);
}
