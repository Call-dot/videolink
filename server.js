const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', true);
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const PLYR = '3.7.8';
const MAX_TOKEN = 4000;
const ASPECTS = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 };
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const CURSORS = ['default', 'crosshair', 'dot', 'ring', 'none'];
const CONTROLS = ['play-large', 'play', 'progress', 'current-time', 'duration', 'mute', 'volume', 'settings', 'fullscreen'];

function resolveSource(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;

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
    color: /^#[0-9a-f]{6}$/i.test(options.color) ? options.color : '#6d28d9',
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
    showLoading: options.showLoading !== false,
    cursor: CURSORS.includes(options.cursor) ? options.cursor : 'default',
    cursorHide: options.cursorHide === true
  };
}

function encodeConfig(videoUrl, config) {
  const payload = {
    u: videoUrl, t: config.title, c: config.color, r: config.radius,
    ar: config.aspect, s: config.start, p: config.poster, sp: config.speed,
    a: Number(config.autoplay), m: Number(config.muted), l: Number(config.loop),
    k: Number(config.controls), sk: Number(config.showSpeed), fs: Number(config.showFullscreen),
    ld: Number(config.showLoading), cs: config.cursor, ch: Number(config.cursorHide)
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
        showFullscreen: payload.fs !== 0, showLoading: payload.ld !== 0,
        cursor: payload.cs, cursorHide: payload.ch === 1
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
  const controlList = CONTROLS.filter(control =>
    (control !== 'settings' || config.showSpeed) &&
    (control !== 'fullscreen' || config.showFullscreen)
  );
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
    cursor: config.cursor,
    cursorHide: config.cursorHide,
    speeds: SPEEDS
  }).replace(/</g, '\\u003c');

  const padding = `${(100 / ASPECTS[config.aspect]).toFixed(4)}%`;
  const layout = full
    ? `body{margin:0;font-family:system-ui,sans-serif;background:#111;color:#eee;min-height:100vh;display:grid;place-items:center;padding:1rem;box-sizing:border-box}.box{width:min(960px,100%)}h1{font-size:1.2rem;font-weight:500;margin:0 0 .75rem}.frame{width:100%;padding-bottom:${padding};height:0}`
    : `html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden}.frame{position:absolute;inset:0;width:100%;height:100%}`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(config.title)}</title>
<link rel="stylesheet" href="https://cdn.plyr.io/${PLYR}/plyr.css">
<style>
${layout}
.frame{position:relative;overflow:hidden;border-radius:${config.radius}px;background:#000;--plyr-color-main:${config.color}}
.frame>.plyr{position:absolute;inset:0;width:100%;height:100%;border-radius:${config.radius}px}
.frame .plyr__video-wrapper{height:100%}.frame video,.frame iframe{width:100%;height:100%}
.loader{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.75rem;background:rgba(0,0,0,.6);color:#fff;font:14px system-ui,sans-serif;transition:opacity .3s;pointer-events:none}
.loader.hide{opacity:0;visibility:hidden}.loader.error{pointer-events:auto;background:rgba(0,0,0,.85)}
.loader.error .spinner{display:none}.spinner{width:42px;height:42px;border-radius:50%;border:4px solid rgba(255,255,255,.25);border-top-color:${config.color};animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}.loader button{background:${config.color};color:#fff;border:0;border-radius:6px;padding:.45rem 1rem;cursor:pointer;font:inherit}
.gear{position:absolute;top:10px;right:10px;z-index:7;background:rgba(0,0,0,.55);color:#fff;border:0;border-radius:8px;width:34px;height:34px;cursor:pointer;font-size:18px}
.panel{position:absolute;right:10px;top:52px;z-index:7;background:rgba(20,20,20,.95);color:#eee;border-radius:10px;padding:.6rem;font:13px system-ui,sans-serif;min-width:200px;display:none}
.panel.open{display:block}.panel label{display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:.35rem .3rem}.panel select{background:#222;color:#eee;border:1px solid #444;border-radius:6px;padding:.2rem .4rem}
.toast{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:8;background:rgba(0,0,0,.75);color:#fff;padding:.35rem .7rem;border-radius:6px;font:13px system-ui,sans-serif;opacity:0;transition:opacity .2s;pointer-events:none}.toast.show{opacity:1}
.frame.c-cross,.frame.c-cross *{cursor:crosshair!important}.frame.c-custom,.frame.c-custom *,.frame.cur-hidden,.frame.cur-hidden *{cursor:none!important}
.cur{position:absolute;left:0;top:0;z-index:6;pointer-events:none;display:none;will-change:transform;transition:width .15s,height .15s}
.cur.dot{width:10px;height:10px;border-radius:50%;background:${config.color};box-shadow:0 0 0 2px rgba(0,0,0,.35)}
.cur.ring{width:34px;height:34px;border-radius:50%;border:2px solid ${config.color};box-shadow:0 0 0 1px rgba(0,0,0,.35)}.cur.ring.big{width:48px;height:48px}
.frame.cur-hidden .cur{display:none!important}
</style></head><body>
${full ? `<main class="box"><h1>${escapeHtml(config.title)}</h1>` : ''}
<div class="frame" id="frame">
  <div class="loader${config.showLoading ? '' : ' hide'}" id="loader" role="status" aria-live="polite"><div class="spinner" aria-hidden="true"></div><div id="loaderText">Loading video…</div></div>
  ${mediaMarkup(config)}
  <div class="cur" id="cur" aria-hidden="true"></div>
  <button class="gear" id="gear" type="button" title="Settings" aria-label="Settings" aria-expanded="false">⚙</button>
  <div class="panel" id="panel"><label for="pSpeed">Speed <select id="pSpeed"></select></label><label for="pLoop">Loop <input type="checkbox" id="pLoop"></label></div>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
</div>
${full ? '</main>' : ''}
<script src="https://cdn.plyr.io/${PLYR}/plyr.polyfilled.js"></script>
<script>
(() => {
  const CFG = ${clientConfig};
  const $ = id => document.getElementById(id);
  const loader = $('loader');
  const frame = $('frame');
  const cursor = $('cur');
  let player = null;
  let idleTimer = null;
  let loadingTimer = null;
  let toastTimer = null;

  function showLoader(message, failed = false) {
    if (!CFG.showLoading && !failed) return;
    clearTimeout(loadingTimer);
    loader.classList.remove('hide');
    loader.classList.toggle('error', failed);
    const text = $('loaderText');
    text.replaceChildren(document.createTextNode(message));
    if (failed) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => location.reload());
      text.append(document.createElement('br'), retry);
    }
  }
  function hideLoader() {
    if (CFG.showLoading) loader.classList.add('hide');
  }
  function toast(message) {
    const node = $('toast');
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 1000);
  }

  if (!CFG.showLoading) loader.style.display = 'none';
  CFG.speeds.forEach(speed => $('pSpeed').add(new Option(speed + '×', String(speed))));
  $('pSpeed').value = String(CFG.speed);
  $('pLoop').checked = CFG.loop;
  $('gear').addEventListener('click', event => {
    event.stopPropagation();
    const open = !$('panel').classList.contains('open');
    $('panel').classList.toggle('open', open);
    $('gear').setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', event => {
    if (!$('panel').contains(event.target) && event.target !== $('gear')) {
      $('panel').classList.remove('open');
      $('gear').setAttribute('aria-expanded', 'false');
    }
  });

  const customCursor = CFG.cursor === 'dot' || CFG.cursor === 'ring';
  if (CFG.cursor === 'crosshair') frame.classList.add('c-cross');
  if (CFG.cursor === 'none' || customCursor) frame.classList.add('c-custom');
  if (customCursor) cursor.classList.add(CFG.cursor);

  function isPlaying() {
    return player ? Boolean(player.playing) : Boolean(media && !media.paused);
  }
  function wakeCursor() {
    frame.classList.remove('cur-hidden');
    clearTimeout(idleTimer);
    if (CFG.cursorHide) idleTimer = setTimeout(() => {
      if (isPlaying()) frame.classList.add('cur-hidden');
    }, 2000);
  }
  frame.addEventListener('mousemove', event => {
    if (customCursor) {
      const rect = frame.getBoundingClientRect();
      cursor.style.transform = `translate(${event.clientX - rect.left}px,${event.clientY - rect.top}px) translate(-50%,-50%)`;
      cursor.style.display = 'block';
    }
    wakeCursor();
  });
  frame.addEventListener('mouseleave', () => {
    cursor.style.display = 'none';
    clearTimeout(idleTimer);
  });
  frame.addEventListener('mousedown', () => cursor.classList.add('big'));
  frame.addEventListener('mouseup', () => cursor.classList.remove('big'));

  const media = CFG.provider === 'file' ? $('player') : null;
  const useNative = media && !CFG.controls;
  if (!useNative) {
    const controls = CFG.controls ? CFG.controlList.filter(control =>
      (control !== 'settings' || CFG.showSpeed) &&
      (control !== 'fullscreen' || CFG.showFullscreen)
    ) : [];
    try {
      player = new Plyr('#player', {
        controls,
        autoplay: CFG.autoplay,
        muted: CFG.muted,
        loop: { active: CFG.loop },
        clickToPlay: true,
        keyboard: { focused: true, global: true },
        settings: CFG.showSpeed ? ['speed'] : [],
        speed: { selected: CFG.speed, options: CFG.speeds },
        youtube: { noCookie: true, rel: 0, iv_load_policy: 3, modestbranding: 1 },
        vimeo: { byline: false, portrait: false, title: false }
      });
      player.on('ready', () => {
        if (CFG.start > 0) { try { player.currentTime = CFG.start; } catch (_) {} }
        player.speed = CFG.speed;
        hideLoader();
      });
      player.on('loadstart', () => showLoader('Loading video…'));
      player.on('waiting', () => showLoader('Buffering…'));
      player.on('playing', hideLoader);
      player.on('canplay', hideLoader);
      player.on('error', () => showLoader('Could not load this video.', true));
      $('pSpeed').addEventListener('change', event => {
        player.speed = Number(event.target.value);
        toast('Speed ' + event.target.value + '×');
      });
      $('pLoop').addEventListener('change', event => {
        player.loop = event.target.checked;
        toast(event.target.checked ? 'Loop on' : 'Loop off');
      });
      frame.addEventListener('keydown', event => {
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
  } else {
    media.loop = CFG.loop;
    media.muted = CFG.muted;
    media.autoplay = CFG.autoplay;
    media.addEventListener('loadedmetadata', () => {
      if (CFG.start > 0) media.currentTime = CFG.start;
      media.playbackRate = CFG.speed;
      hideLoader();
    });
    media.addEventListener('waiting', () => showLoader('Buffering…'));
    media.addEventListener('playing', hideLoader);
    media.addEventListener('error', () => showLoader('Could not load this video.', true));
    $('pSpeed').addEventListener('change', event => { media.playbackRate = Number(event.target.value); });
    $('pLoop').addEventListener('change', event => { media.loop = event.target.checked; });
  }

  if (CFG.showLoading) loadingTimer = setTimeout(() => {
    if (!loader.classList.contains('hide') && !loader.classList.contains('error')) hideLoader();
  }, 12000);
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
  const aspectRatio = config.aspect.replace(':', ' / ');
  return res.status(201).json({
    link: `${origin}/e/${token}`,
    embedCode: `<iframe src="${origin}/embed/${token}" width="${width}" height="${height}" style="display:block;width:100%;max-width:${width}px;height:auto;aspect-ratio:${aspectRatio};border:0" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${escapeHtml(config.title)}"></iframe>`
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
