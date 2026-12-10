(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const RECENT_KEY = 'videolink:recent:v2';
  const MAX_RECENT = 6;

  function resolveVideo(value) {
    let url;
    try { url = new URL(value.trim()); } catch { return null; }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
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

  function encodeConfig(config) {
    const bytes = new TextEncoder().encode(JSON.stringify(config));
    let binary = '';
    bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function readRecent() {
    try {
      const value = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(value) ? value.filter((item) => item && typeof item.url === 'string').slice(0, MAX_RECENT) : [];
    } catch { return []; }
  }

  function renderRecent() {
    const list = readRecent();
    const root = $('recent');
    root.replaceChildren();
    $('recent-empty').hidden = list.length > 0;
    $('clear-recent').hidden = list.length === 0;
    list.forEach((item) => {
      const row = document.createElement('li');
      const info = document.createElement('div');
      info.className = 'recent-info';
      const title = document.createElement('strong');
      title.textContent = item.title || 'Video';
      const link = document.createElement('a');
      link.href = item.url;
      link.textContent = 'Open share page';
      link.target = '_blank';
      link.rel = 'noopener';
      info.append(title, link);
      const copy = document.createElement('button');
      copy.className = 'secondary';
      copy.type = 'button';
      copy.textContent = 'Copy';
      copy.addEventListener('click', () => copyText(item.url, copy));
      row.append(info, copy);
      root.append(row);
    });
  }

  async function copyText(value, button) {
    try {
      await navigator.clipboard.writeText(value);
      if (button) {
        const previous = button.textContent;
        button.textContent = 'Copied';
        setTimeout(() => { button.textContent = previous; }, 1200);
      }
    } catch {
      const field = document.createElement('textarea');
      field.value = value;
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      document.execCommand('copy');
      field.remove();
    }
  }

  $('builder').addEventListener('submit', (event) => {
    event.preventDefault();
    const error = $('error');
    error.textContent = '';
    const rawUrl = $('video-url').value;
    const source = resolveVideo(rawUrl);
    if (!source) {
      error.textContent = 'Enter a supported YouTube, Vimeo, or public MP4/WebM/OGG/MOV URL.';
      $('video-url').focus();
      return;
    }

    const config = {
      url: rawUrl.trim(),
      title: $('video-title').value.trim().slice(0, 100) || 'Video',
      aspect: $('aspect').value,
      color: /^#[0-9a-f]{6}$/i.test($('accent').value) ? $('accent').value : '#6d28d9',
      radius: Number($('radius').value),
      cursor: $('cursor').value,
      controls: $('controls').checked,
      autoplay: $('autoplay').checked,
      loop: $('loop').checked
    };
    const shareUrl = new URL('/player.html', window.location.origin);
    shareUrl.searchParams.set('c', encodeConfig(config));
    const shareLink = shareUrl.href;
    const frameWidth = config.aspect === '9:16' ? 360 : 640;
    const frameHeight = Math.round(frameWidth / ({ '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 }[config.aspect]));
    const embed = `<iframe src="${shareLink}" width="${frameWidth}" height="${frameHeight}" style="display:block;width:100%;max-width:${frameWidth}px;aspect-ratio:${config.aspect.replace(':', ' / ')};border:0" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${config.title.replace(/[&<>"']/g, '')}"></iframe>`;

    $('share-link').value = shareLink;
    $('embed-code').value = embed;
    $('open-link').href = shareLink;
    $('preview').style.aspectRatio = config.aspect.replace(':', ' / ');
    $('preview').querySelector('iframe').src = shareLink;
    $('result').hidden = false;

    const recent = [{ url: shareLink, title: config.title, created: Date.now() }, ...readRecent().filter((item) => item.url !== shareLink)].slice(0, MAX_RECENT);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch { /* Private browsing/storage disabled. */ }
    renderRecent();
    $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', () => copyText($(button.dataset.copy).value, button));
  });
  $('clear-recent').addEventListener('click', () => {
    try { localStorage.removeItem(RECENT_KEY); } catch { /* Storage may be disabled. */ }
    renderRecent();
  });
  renderRecent();
})();
