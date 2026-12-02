const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', true);
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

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
  if (/\.(mp4|webm|ogg|mov)$/i.test(url.pathname)) {
    return { provider: 'file', url: url.href };
  }
  return null;
}

function normalize(input = {}) {
  const radiusValue = Number.parseInt(input.radius, 10);
  return {
    title: String(input.title || 'Video').slice(0, 100),
    color: /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : '#a6f36a',
    radius: Number.isFinite(radiusValue) ? Math.min(Math.max(radiusValue, 0), 48) : 12,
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
    const videoUrl = String(payload.u || '');
    const source = resolveSource(videoUrl);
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

function buildPlayerSrc(source, options) {
  const params = new URLSearchParams();
  const flag = value => value ? '1' : '0';

  if (source.provider === 'youtube') {
    params.set('autoplay', flag(options.autoplay));
    params.set('mute', flag(options.muted || options.autoplay));
    params.set('loop', flag(options.loop));
    params.set('controls', flag(options.controls));
    if (options.loop) params.set('playlist', source.id);
    return `https://www.youtube-nocookie.com/embed/${source.id}?${params}`;
  }
  if (source.provider === 'vimeo') {
    params.set('autoplay', flag(options.autoplay));
    params.set('muted', flag(options.muted || options.autoplay));
    params.set('loop', flag(options.loop));
    params.set('controls', flag(options.controls));
    return `https://player.vimeo.com/video/${source.id}?${params}`;
  }
  return null;
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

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

  const { source, color, radius, title } = config;
  const providerSrc = buildPlayerSrc(source, config);
  const player = providerSrc
    ? `<iframe src="${escapeHtml(providerSrc)}" title="${escapeHtml(title)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`
    : `<video src="${escapeHtml(source.url)}" ${config.controls ? 'controls' : ''} ${config.autoplay ? 'autoplay' : ''} ${config.muted || config.autoplay ? 'muted' : ''} ${config.loop ? 'loop' : ''} playsinline></video>`;

  res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>html,body{margin:0;width:100%;height:100%;background:#000}.wrap{position:relative;width:100%;height:100%;overflow:hidden;border-radius:${radius}px;box-shadow:inset 0 0 0 3px ${color}}iframe,video{position:absolute;inset:0;width:100%;height:100%;border:0;object-fit:contain}</style></head>
<body><div class="wrap">${player}</div></body></html>`);
});

app.get('/e/:token', (req, res) => {
  const config = decodeConfig(req.params.token);
  if (!config) return res.status(404).send('Invalid embed link');
  const token = escapeHtml(req.params.token);

  res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(config.title)}</title>
<style>body{margin:0;padding:24px;box-sizing:border-box;font-family:system-ui,sans-serif;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh}.box{width:min(960px,95vw)}h1{font-size:1.2rem;font-weight:500}iframe{display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:${config.radius}px}</style></head>
<body><main class="box"><h1>${escapeHtml(config.title)}</h1><iframe src="/embed/${token}" title="${escapeHtml(config.title)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></main></body></html>`);
});

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: 'Something went wrong while serving this request.' });
});

if (require.main === module) app.listen(PORT, () => console.log(`VideoLink ready at http://localhost:${PORT}`));
module.exports = app;
