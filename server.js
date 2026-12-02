const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', true);
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const PLYR_VERSION = '3.7.8';
const MAX_TOKEN = 4000;
const ASPECTS = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 };
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function resolveSource(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  let match;
  if (host === 'youtu.be') {
    match = url.pathname.match(/^\/([\w-]{11})\/?$/);
    if (match) return { provider: 'youtube', id: match[1] };
  }
  if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return { provider: 'youtube', id };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    match = url.pathname.match(/^\/(?:video\/)?(\d+)\/?$/);
    if (match) return { provider: 'vimeo', id: match[1] };
  }
  if (/\.(mp4|webm|ogg|mov)$/i.test(url.pathname)) return { provider: 'file', url: url.href };
  return null;
}

function normalize(input = {}) {
  const options = input && typeof input === 'object' ? input : {};
  const boundedNumber = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(Math.max(number, min), max) : fallback;
  };
  const posterUrl = (() => {
    if (typeof options.poster !== 'string' || options.poster.length > 500) return '';
    try {
      const url = new URL(options.poster);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  })();
  const speed = Number(options.speed);

  return {
    title: String(options.title || 'Video').slice(0, 100),
    color: /^#[0-9a-f]{6}$/i.test(options.color) ? options.color : '#a6f36a',
    radius: Math.round(boundedNumber(options.radius, 0, 48, 12)),
    aspect: Object.hasOwn(ASPECTS, options.aspect) ? options.aspect : '16:9',
    start: Math.round(boundedNumber(options.start, 0, 86400, 0)),
    poster: posterUrl,
    speed: SPEEDS.includes(speed) ? speed : 1,
    autoplay: options.autoplay === true,
    muted: options.muted === true || options.autoplay === true,
    loop: options.loop === true,
    controls: options.controls !== false,
    showSpeed: options.showSpeed !== false,
    showFullscreen: options.showFullscreen !== false
  };
}

function encodeConfig(videoUrl, config) {
  const payload = {
    u: videoUrl, t: config.title, c: config.color, r: config.radius,
    ar: config.aspect, s: config.start, p: config.poster, sp: config.speed,
    a: Number(config.autoplay), m: Number(config.muted), l: Number(config.loop),
    k: Number(config.controls), sk: Number(config.showSpeed), fs: Number(config.showFullscreen)
  };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

function decodeConfig(token) {
  if (!token || token.length > MAX_TOKEN || !/^[\w-]+$/.test(token)) return null;
  try {
    const payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const source = resolveSource(String(payload.u || ''));
    if (!source) return null;
    return {
      ...normalize({
        title: payload.t, color: payload.c, radius: payload.r, aspect: payload.ar,
        start: payload.s, poster: payload.p, speed: payload.sp,
        autoplay: payload.a === 1, muted: payload.m === 1, loop: payload.l === 1,
        controls: payload.k !== 0, showSpeed: payload.sk !== 0,
        showFullscreen: payload.fs !== 0
      }),
      source
    };
  } catch {
    return null;
  }
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function mediaMarkup(config) {
  const { source, poster, autoplay, muted, loop } = config;
  if (source.provider === 'file') {
    return `<video id="player" playsinline preload="metadata"${poster ? ` poster="${escapeHtml(poster)}"` : ''}${autoplay ? ' autoplay' : ''}${muted ? ' muted' : ''}${loop ? ' loop' : ''}><source src="${escapeHtml(source.url)}"></video>`;
  }
  return `<div id="player" data-plyr-provider="${source.provider}" data-plyr-embed-id="${escapeHtml(source.id)}"></div>`;
}

function renderPlayerPage(config, full) {
  const aspectRatio = ASPECTS[config.aspect];
  const controlList = ['play-large', 'play', 'progress', 'current-time', 'duration', 'mute', 'volume', 'settings', 'fullscreen']
    .filter(control => (control !== 'settings' || config.showSpeed) && (control !== 'fullscreen' || config.showFullscreen));
  const scriptConfig = JSON.stringify({
    controls: config.controls ? controlList : [],
    autoplay: config.autoplay,
    muted: config.muted,
    loop: config.loop,
    start: config.start,
    speed: config.speed,
    showSpeed: config.showSpeed,
    poster: config.poster
  }).replace(/</g, '\\u003c');

  const layout = full
    ? `body{margin:0;padding:24px;box-sizing:border-box;font-family:system-ui,sans-serif;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh}.box{width:min(960px,95vw)}h1{font-size:1.2rem;font-weight:500;margin:0 0 .75rem}.frame{width:100%;aspect-ratio:${aspectRatio}}`
    : `html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden}.frame{position:absolute;inset:0;width:100%;height:100%}`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(config.title)}</title>
<link rel="stylesheet" href="https://cdn.plyr.io/${PLYR_VERSION}/plyr.css">
<style>${layout}.frame{position:relative;overflow:hidden;border-radius:${config.radius}px;--plyr-color-main:${config.color}}.frame>.plyr{position:absolute;inset:0;width:100%;height:100%;border-radius:${config.radius}px}.frame .plyr__video-wrapper{height:100%}.frame .plyr video,.frame .plyr iframe{width:100%;height:100%}.frame video{object-fit:contain}</style>
</head><body>${full ? `<main class="box"><h1>${escapeHtml(config.title)}</h1>` : ''}<div class="frame">${mediaMarkup(config)}</div>${full ? '</main>' : ''}
<script src="https://cdn.plyr.io/${PLYR_VERSION}/plyr.polyfilled.js"></script>
<script>
  const CFG = ${scriptConfig};
  const player = new Plyr('#player', {
    controls: CFG.controls,
    autoplay: CFG.autoplay,
    muted: CFG.muted,
    loop: { active: CFG.loop },
    poster: CFG.poster || null,
    clickToPlay: true,
    keyboard: { focused: true, global: false },
    settings: CFG.showSpeed ? ['speed'] : [],
    speed: { selected: CFG.speed, options: ${JSON.stringify(SPEEDS)} },
    youtube: { noCookie: true, rel: 0, iv_load_policy: 3, modestbranding: 1 },
    vimeo: { byline: false, portrait: false, title: false, transparent: false }
  });
  if (CFG.start > 0) player.on('ready', () => { try { player.currentTime = CFG.start; } catch (_) {} });
</script></body></html>`;
}

app.post('/api/embeds', (req, res) => {
  const videoUrl = String(req.body?.videoUrl || '').trim();
  if (!resolveSource(videoUrl)) {
    return res.status(400).json({ error: 'Unsupported URL. Use YouTube, Vimeo, or a direct MP4/WebM/OGG/MOV link.' });
  }
  const config = normalize(req.body?.options);
  const token = encodeConfig(videoUrl, config);
  if (token.length > MAX_TOKEN) return res.status(400).json({ error: 'Embed settings are too long. Shorten the title or poster URL.' });

  const origin = `${req.protocol}://${req.get('host')}`;
  const ratio = ASPECTS[config.aspect];
  const width = config.aspect === '9:16' ? 360 : 640;
  const height = Math.round(width / ratio);
  const aspectCss = config.aspect.replace(':', ' / ');
  return res.status(201).json({
    link: `${origin}/e/${token}`,
    embedCode: `<iframe src="${origin}/embed/${token}" width="${width}" height="${height}" style="display:block;width:100%;max-width:${width}px;height:auto;aspect-ratio:${aspectCss};border:0" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${escapeHtml(config.title)}"></iframe>`
  });
});

app.get('/embed/:token', (req, res) => {
  const config = decodeConfig(req.params.token);
  if (!config) return res.status(404).send('Invalid embed link');
  res.type('html').send(renderPlayerPage(config, false));
});

app.get('/e/:token', (req, res) => {
  const config = decodeConfig(req.params.token);
  if (!config) return res.status(404).send('Invalid embed link');
  res.type('html').send(renderPlayerPage(config, true));
});

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: 'Something went wrong while serving this request.' });
});

if (require.main === module) app.listen(PORT, () => console.log(`VideoLink ready at http://localhost:${PORT}`));
module.exports = app;
