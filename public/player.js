(() => {
  'use strict';

  const player = document.getElementById('player');
  const titleNode = document.getElementById('player-title');
  const errorNode = document.getElementById('player-error');
  const ASPECTS = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 };
  const CURSORS = new Set(['default', 'crosshair', 'dot', 'ring', 'none']);

  function decodeConfig(token) {
    if (!token || !/^[\w-]+$/.test(token)) return null;
    try {
      const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
      const binary = atob(base64 + '='.repeat((4 - base64.length % 4) % 4));
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch { return null; }
  }

  function resolveVideo(value) {
    let url;
    try { url = new URL(value); } catch { return null; }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.match(/^\/([\w-]{11})\/?$/)?.[1];
      return id ? { type: 'youtube', id } : null;
    }
    if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
      const id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? { type: 'youtube', id } : null;
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const id = url.pathname.match(/^\/(?:video\/)?(\d+)\/?$/)?.[1];
      return id ? { type: 'vimeo', id } : null;
    }
    if (/\.(mp4|webm|ogg|mov)$/i.test(url.pathname)) return { type: 'file', url: url.href };
    return null;
  }

  function showError() {
    player.hidden = true;
    errorNode.hidden = false;
  }

  const params = new URLSearchParams(window.location.search);
  const config = decodeConfig(params.get('c'));
  if (!config || typeof config.url !== 'string') {
    showError();
    return;
  }
  const source = resolveVideo(config.url);
  if (!source) {
    showError();
    return;
  }

  const title = typeof config.title === 'string' ? config.title.slice(0, 100) : 'Video';
  titleNode.textContent = title || 'Video';
  document.title = `${title || 'Video'} — Videolink`;
  const aspect = ASPECTS[config.aspect] ? config.aspect : '16:9';
  const color = /^#[0-9a-f]{6}$/i.test(config.color) ? config.color : '#6d28d9';
  const radius = Number.isFinite(Number(config.radius)) ? Math.max(0, Math.min(32, Number(config.radius))) : 16;
  const cursor = CURSORS.has(config.cursor) ? config.cursor : 'default';
  player.style.setProperty('--video-accent', color);
  player.style.setProperty('--video-radius', `${radius}px`);
  player.style.aspectRatio = String(ASPECTS[aspect]);
  player.classList.add(`cursor-${cursor}`);

  if (source.type === 'youtube' || source.type === 'vimeo') {
    const frame = document.createElement('iframe');
    frame.title = title || 'Video player';
    frame.allow = 'autoplay; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    const query = new URLSearchParams();
    query.set('autoplay', config.autoplay ? '1' : '0');
    query.set('loop', config.loop ? '1' : '0');
    if (source.type === 'youtube') {
      query.set('playsinline', '1');
      query.set('controls', config.controls === false ? '0' : '1');
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(source.id)}?${query}`;
    } else {
      query.set('title', '0');
      query.set('byline', '0');
      query.set('portrait', '0');
      frame.src = `https://player.vimeo.com/video/${encodeURIComponent(source.id)}?${query}`;
    }
    player.append(frame);
  } else {
    const video = document.createElement('video');
    video.src = source.url;
    video.controls = config.controls !== false;
    video.autoplay = config.autoplay === true;
    video.muted = config.autoplay === true;
    video.loop = config.loop === true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.addEventListener('error', showError, { once: true });
    player.append(video);
  }
})();
