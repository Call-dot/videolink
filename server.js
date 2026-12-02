const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// In-memory store. Replace with a database (SQLite, Postgres, ...) for production.
const embeds = new Map();

// Resolve a supported video URL into a player source
function resolveSource(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;

  let m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return { provider: 'youtube', id: m[1] };

  m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (m) return { provider: 'vimeo', id: m[1] };

  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(u.pathname)) return { provider: 'file', url: u.href };

  return null;
}

// Build the provider player URL with the user's options
function buildPlayerSrc(source, o) {
  const p = new URLSearchParams();
  const flag = (v) => (v ? '1' : '0');

  if (source.provider === 'youtube') {
    p.set('autoplay', flag(o.autoplay));
    p.set('mute', flag(o.muted));
    p.set('loop', flag(o.loop));
    p.set('controls', flag(o.controls));
    if (o.loop) p.set('playlist', source.id); // YouTube needs this for looping
    return `https://www.youtube-nocookie.com/embed/${source.id}?${p}`;
  }
  if (source.provider === 'vimeo') {
    p.set('autoplay', flag(o.autoplay));
    p.set('muted', flag(o.muted));
    p.set('loop', flag(o.loop));
    p.set('controls', flag(o.controls));
    return `https://player.vimeo.com/video/${source.id}?${p}`;
  }
  return null; // direct file, rendered with <video>
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Create an embed
app.post('/api/embeds', (req, res) => {
  const { videoUrl, options = {} } = req.body || {};
  const source = resolveSource(String(videoUrl || '').trim());
  if (!source) {
    return res.status(400).json({ error: 'Unsupported URL. Use YouTube, Vimeo, or a direct .mp4/.webm link.' });
  }

  const id = crypto.randomBytes(5).toString('base64url');
  const config = {
    source,
    title: String(options.title || 'Video').slice(0, 100),
    color: /^#[0-9a-f]{6}$/i.test(options.color) ? options.color : '#6d28d9',
    radius: Math.min(Math.max(parseInt(options.radius, 10) || 12, 0), 48),
    autoplay: !!options.autoplay,
    muted: !!options.muted,
    loop: !!options.loop,
    controls: options.controls !== false,
    createdAt: new Date().toISOString(),
  };
  embeds.set(id, config);

  const origin = `${req.protocol}://${req.get('host')}`;
  res.status(201).json({
    id,
    link: `${origin}/e/${id}`,
    embedCode: `<iframe src="${origin}/embed/${id}" width="640" height="360" style="border:0;max-width:100%" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`,
  });
});

// Renders the player (used inside iframes)
app.get('/embed/:id', (req, res) => {
  const cfg = embeds.get(req.params.id);
  if (!cfg) return res.status(404).send('Embed not found');

  const { source, color, radius, title } = cfg;
  const playerSrc = buildPlayerSrc(source, cfg);
  const player = playerSrc
    ? `<iframe src="${esc(playerSrc)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`
    : `<video src="${esc(source.url)}" ${cfg.controls ? 'controls' : ''} ${cfg.autoplay ? 'autoplay' : ''}
         ${cfg.muted ? 'muted' : ''} ${cfg.loop ? 'loop' : ''} playsinline></video>`;

  res.type('html').send(`<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  html,body{margin:0;height:100%;background:#000}
  .wrap{position:relative;width:100%;height:100%;overflow:hidden;
        border-radius:${radius}px;box-shadow:0 0 0 3px ${color} inset}
  iframe,video{position:absolute;inset:0;width:100%;height:100%;border:0}
</style></head>
<body><div class="wrap">${player}</div></body></html>`);
});

// Shareable page: the same player, full page, with title
app.get('/e/:id', (req, res) => {
  const cfg = embeds.get(req.params.id);
  if (!cfg) return res.status(404).send('Embed not found');
  const id = esc(req.params.id);
  res.type('html').send(`<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(cfg.title)}</title>
<style>body{margin:0;font-family:system-ui;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh}
.box{width:min(960px,95vw)}h1{font-size:1.2rem;font-weight:500}
iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:${cfg.radius}px}</style></head>
<body><div class="box"><h1>${esc(cfg.title)}</h1>
<iframe src="/embed/${id}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>
</div></body></html>`);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Running at http://localhost:${PORT}`));
