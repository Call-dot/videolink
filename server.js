const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const PLYR_VERSION = '3.7.8';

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
  const radius = Number.parseInt(input.radius, 10);
  return {
    title: String(input.title || 'Video').slice(0, 100),
    color: /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : '#a6f36a',
    radius: Number.isFinite(radius) ? Math.min(Math.max(radius, 0), 48) : 12,
    autoplay: input.autoplay === true,
    muted: input.muted === true,
    loop: input.loop === true,
    controls: input.controls !== false
  };
}

function encodeConfig(videoUrl, config) {
  const payload = {
    u: videoUrl,
    t: config.title,
    c: config.color,
    r: config.radius,
    a: config.autoplay ? 1 : 0,
    m: config.muted ? 1 : 0,
    l: config.loop ? 1 : 0,
    k: config.controls ? 1 : 0
  };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

function decodeConfig(token) {
  if (!token || token.length > 4000 || !/^[\w-]+$/.test(token)) return null;
  try {
    const payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const source = resolveSource(String(payload.u || ''));
    if (!source) return null;
    return {
      ...normalize({
        title: payload.t,
        color: payload.c,
        radius: payload.r,
        autoplay: payload.a === 1,
        muted: payload.m === 1,
        loop: payload.l === 1,
        controls: payload.k !== 0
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

function mediaMarkup(source, options) {
  const muted = options.muted || options.autoplay;
  if (source.provider === 'file') {
    return `<video id="player" playsinline preload="metadata"${options.autoplay ? ' autoplay' : ''}${muted ? ' muted' : ''}${options.loop ? ' loop' : ''}><source src="${escapeHtml(source.url)}"></video>`;
  }
  return `<div id="player" data-plyr-provider="${source.provider}" data-plyr-embed-id="${escapeHtml(source.id)}"></div>`;
}

function renderPlayerPage(config, full) {
  const scriptConfig = JSON.stringify({
    provider: config.source.provider,
    autoplay: config.autoplay,
    muted: config.muted || config.autoplay,
    loop: config.loop,
    controls: config.controls
  }).replace(/</g, '\\u003c');

  const layout = full
    ? `body{margin:0;padding:24px;box-sizing:border-box;font-family:system-ui,sans-serif;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh}.box{width:min(960px,95vw)}h1{font-size:1.2rem;font-weight:500;margin:0 0 .75rem}.frame{aspect-ratio:16/9;border-radius:${config.radius}px}`
    : `html,body{margin:0;width:100%;height:100%;background:#000}.frame{height:100%;border-radius:${config.radius}px}`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(config.title)}</title>
<link rel="stylesheet" href="https://cdn.plyr.io/${PLYR_VERSION}/plyr.css">
<style>${layout}.frame{overflow:hidden;position:relative;width:100%;--plyr-color-main:${config.color}}.frame .plyr{height:100%;border-radius:${config.radius}px}.frame .plyr__video-wrapper{height:100%}.frame .plyr video,.frame .plyr iframe{height:100%}</style>
</head><body>${full ? `<main class="box"><h1>${escapeHtml(config.title)}</h1>` : ''}<div class="frame">${mediaMarkup(config.source, config)}</div>${full ? '</main>' : ''}
<script src="https://cdn.plyr.io/${PLYR_VERSION}/plyr.polyfilled.js"></script>
<script>
  const CFG = ${scriptConfig};
  const controls = CFG.controls ? ['play-large','play','progress','current-time','duration','mute','volume','settings','fullscreen'] : [];
  const player = new Plyr('#player', {
    controls,
    autoplay: CFG.autoplay,
    muted: CFG.muted,
    loop: { active: CFG.loop },
    clickToPlay: true,
    keyboard: { focused: true, global: false },
    settings: ['speed'],
    speed: { selected: 1, options: [0.5, 0.75, 1, 1.25, 1.5, 2] },
    youtube: { noCookie: true, rel: 0, iv_load_policy: 3, modestbranding: 1 },
    vimeo: { byline: false, portrait: false, title: false, transparent: false }
  });
</script></body></html>`;
}

app.post('/api/embeds', (req, res) => {
  const videoUrl = String(req.body?.videoUrl || '').trim();
  if (!resolveSource(videoUrl)) {
    return res.status(400).json({ error: 'Unsupported URL. Use YouTube, Vimeo, or a direct MP4/WebM/OGG/MOV link.' });
  }
  const config = normalize(req.body?.options);
  const token = encodeConfig(videoUrl, config);
  if (token.length > 4000) return res.status(400).json({ error: 'Video URL is too long.' });

  const origin = `${req.protocol}://${req.get('host')}`;
  return res.status(201).json({
    link: `${origin}/e/${token}`,
    embedCode: `<iframe src="${origin}/embed/${token}" title="${escapeHtml(config.title)}" width="640" height="360" style="border:0;max-width:100%" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>`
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
