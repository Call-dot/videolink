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
  const poster = (() => {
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
    poster,
    speed: SPEEDS.includes(speed) ? speed : 1,
    autoplay: options.autoplay === true,
    muted: options.muted === true || options.autoplay === true,
    loop: options.loop === true,
    controls: options.controls !== false,
    showSpeed: options.showSpeed !== false,
    showFullscreen: options.showFullscreen !== false,
    showLoading: options.showLoading !== false
  };
}

function encodeConfig(videoUrl, config) {
  const payload = {
    u: videoUrl, t: config.title, c: config.color, r: config.radius,
    ar: config.aspect, s: config.start, p: config.poster, sp: config.speed,
    a: Number(config.autoplay), m: Number(config.muted), l: Number(config.loop),
    k: Number(config.controls), sk: Number(config.showSpeed), fs: Number(config.showFullscreen),
    ld: Number(config.showLoading)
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
        showFullscreen: payload.fs !== 0, showLoading: payload.ld !== 0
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
  const ratio = ASPECTS[config.aspect];
  const controlList = ['play-large', 'play', 'progress', 'current-time', 'duration', 'mute', 'volume', 'settings', 'fullscreen']
    .filter(control => (control !== 'settings' || config.showSpeed) && (control !== 'fullscreen' || config.showFullscreen));
  const clientConfig = JSON.stringify({
    provider: config.source.provider,
    controls: config.controls ? controlList : [],
    autoplay: config.autoplay,
    muted: config.muted,
    loop: config.loop,
    start: config.start,
    speed: config.speed,
    showSpeed: config.showSpeed,
    showFullscreen: config.showFullscreen,
    showLoading: config.showLoading,
    title: config.title,
    speeds: SPEEDS
  }).replace(/</g, '\\u003c');

  const layout = full
    ? `body{margin:0;padding:24px;box-sizing:border-box;font-family:system-ui,sans-serif;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh}.box{width:min(960px,95vw)}h1{font-size:1.2rem;font-weight:500;margin:0 0 .75rem}.frame{width:100%;aspect-ratio:${ratio}}`
    : `html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden}.frame{position:absolute;inset:0;width:100%;height:100%}`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(config.title)}</title>
<link rel="stylesheet" href="https://cdn.plyr.io/${PLYR_VERSION}/plyr.css">
<style>
${layout}
.frame{position:relative;overflow:hidden;border-radius:${config.radius}px;background:#000;--plyr-color-main:${config.color}}
.frame>.plyr{position:absolute;inset:0;width:100%;height:100%;border-radius:${config.radius}px}
.frame .plyr__video-wrapper{height:100%}.frame .plyr video,.frame .plyr iframe{width:100%;height:100%}
.loader{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.75rem;background:rgba(0,0,0,.62);color:#fff;font:14px system-ui,sans-serif;transition:opacity .25s;pointer-events:none}
.loader.hide{opacity:0;visibility:hidden}.loader.error{pointer-events:auto;background:rgba(0,0,0,.86)}
.spinner{width:42px;height:42px;border-radius:50%;border:4px solid rgba(255,255,255,.25);border-top-color:${config.color};animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}.loader.error .spinner{display:none}
.loader button{background:${config.color};color:#fff;border:0;border-radius:6px;padding:.45rem 1rem;cursor:pointer;font:inherit}
.poster-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.35;filter:blur(2px)}
.panel{position:absolute;right:12px;bottom:64px;z-index:7;background:rgba(20,20,20,.96);color:#eee;border:1px solid #444;border-radius:10px;padding:.6rem;font:13px system-ui,sans-serif;min-width:220px;display:none}
.panel.open{display:block}.panel label{display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:.4rem .3rem;cursor:pointer}
.panel select{background:#222;color:#eee;border:1px solid #555;border-radius:6px;padding:.25rem .4rem}.quality-note{margin:.4rem .3rem;color:#aaa;font-size:12px}
.gear{position:absolute;top:10px;right:10px;z-index:8;background:rgba(0,0,0,.65);color:#fff;border:0;border-radius:8px;width:36px;height:36px;cursor:pointer;font-size:18px;opacity:0;transition:opacity .15s}
.frame:hover .gear,.gear:focus-visible,.gear[aria-expanded="true"]{opacity:1}.gear:focus-visible{outline:2px solid ${config.color};outline-offset:2px}
.toast{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:9;background:rgba(0,0,0,.78);color:#fff;padding:.35rem .7rem;border-radius:6px;font:13px system-ui,sans-serif;opacity:0;transition:opacity .2s;pointer-events:none}.toast.show{opacity:1}
</style></head>
<body>${full ? `<main class="box"><h1>${escapeHtml(config.title)}</h1>` : ''}
<div class="frame" id="frame">
  <div class="loader${config.showLoading ? '' : ' hide'}" id="loader" role="status" aria-live="polite">
    ${config.poster ? `<img class="poster-bg" src="${escapeHtml(config.poster)}" alt="" aria-hidden="true">` : ''}
    <div class="spinner" aria-hidden="true"></div><div id="loaderText">Loading video…</div>
  </div>
  ${mediaMarkup(config)}
  <button class="gear" id="gear" type="button" title="Player settings" aria-label="Player settings" aria-expanded="false">⚙</button>
  <div class="panel" id="panel" aria-label="Player settings">
    <label for="pSpeed">Playback speed<select id="pSpeed"></select></label>
    <label for="pLoop">Loop video<input type="checkbox" id="pLoop"></label>
    <p class="quality-note">Video quality is controlled by the source.</p>
  </div>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
</div>
${full ? '</main>' : ''}
<script src="https://cdn.plyr.io/${PLYR_VERSION}/plyr.polyfilled.js"></script>
<script>
(() => {
  const CFG = ${clientConfig};
  const $ = id => document.getElementById(id);
  const loader = $('loader');
  const panel = $('panel');
  const gear = $('gear');
  const loaderText = $('loaderText');
  let player;
  let loadingTimer;
  let toastTimer;

  function hideLoader() {
    if (!CFG.showLoading) return;
    loader.classList.remove('error');
    loader.classList.add('hide');
  }
  function showLoader(message, failed = false) {
    if (!CFG.showLoading && !failed) return;
    clearTimeout(loadingTimer);
    loader.classList.remove('hide');
    loader.classList.toggle('error', failed);
    loaderText.replaceChildren(document.createTextNode(message));
    if (failed) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => location.reload());
      loaderText.append(document.createElement('br'), retry);
    }
  }
  function toast(message) {
    const node = $('toast');
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 1200);
  }

  const speedSelect = $('pSpeed');
  CFG.speeds.forEach(speed => {
    const option = new Option(speed + '×', String(speed));
    option.selected = speed === CFG.speed;
    speedSelect.add(option);
  });
  $('pLoop').checked = CFG.loop;
  gear.addEventListener('click', event => {
    event.stopPropagation();
    const open = !panel.classList.contains('open');
    panel.classList.toggle('open', open);
    gear.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', event => {
    if (!panel.contains(event.target) && event.target !== gear) {
      panel.classList.remove('open');
      gear.setAttribute('aria-expanded', 'false');
    }
  });
  panel.addEventListener('click', event => event.stopPropagation());

  try {
    player = new Plyr('#player', {
      controls: CFG.controls,
      autoplay: CFG.autoplay,
      muted: CFG.muted,
      loop: { active: CFG.loop },
      clickToPlay: true,
      keyboard: { focused: true, global: false },
      settings: CFG.showSpeed ? ['speed'] : [],
      speed: { selected: CFG.speed, options: CFG.speeds },
      youtube: { noCookie: true, rel: 0, iv_load_policy: 3, modestbranding: 1 },
      vimeo: { byline: false, portrait: false, title: false }
    });

    player.on('ready', () => {
      if (CFG.start > 0) {
        try { player.currentTime = CFG.start; } catch (_) { /* Provider may not support seeking yet. */ }
      }
      player.speed = CFG.speed;
      hideLoader();
    });
    player.on('playing', hideLoader);
    player.on('canplay', hideLoader);
    player.on('waiting', () => showLoader('Buffering…'));
    player.on('loadstart', () => showLoader('Loading video…'));
    player.on('error', () => showLoader('Could not load this video.', true));

    speedSelect.addEventListener('change', event => {
      player.speed = Number(event.target.value);
      toast('Speed ' + event.target.value + '×');
    });
    $('pLoop').addEventListener('change', event => {
      player.loop = event.target.checked;
      toast(event.target.checked ? 'Loop on' : 'Loop off');
    });

    const keyboardTarget = $('frame');
    keyboardTarget.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || /INPUT|SELECT|TEXTAREA|BUTTON/.test(event.target.tagName)) return;
      const key = event.key.toLowerCase();
      if (key === ' ' || key === 'k') { event.preventDefault(); player.togglePlay(); }
      else if (key === 'arrowleft') { event.preventDefault(); player.currentTime = Math.max(0, player.currentTime - 5); }
      else if (key === 'arrowright') { event.preventDefault(); player.currentTime += 5; }
      else if (key === 'arrowup') { event.preventDefault(); player.volume = Math.min(1, player.volume + 0.05); }
      else if (key === 'arrowdown') { event.preventDefault(); player.volume = Math.max(0, player.volume - 0.05); }
      else if (key === 'm') player.muted = !player.muted;
      else if (key === 'f' && CFG.showFullscreen) player.fullscreen.toggle();
    });
  } catch (error) {
    console.error(error);
    showLoader('Could not initialize the video player.', true);
  }

  if (CFG.showLoading) {
    loadingTimer = setTimeout(() => {
      if (!loader.classList.contains('hide') && !loader.classList.contains('error')) hideLoader();
    }, 15000);
  }
})();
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
  const width = config.aspect === '9:16' ? 360 : 640;
  const height = Math.round(width / ASPECTS[config.aspect]);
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
