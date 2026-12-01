const urlInput = document.querySelector('#video-url');
const preview = document.querySelector('#preview-video');
const emptyPreview = document.querySelector('#preview-empty');
const accentInput = document.querySelector('#accent');
const radiusInput = document.querySelector('#radius');
const status = document.querySelector('#upload-status');
const createButton = document.querySelector('#upload-button');
let previewFrame = null;

function settings() {
  return {
    title: document.querySelector('#video-title')?.value.trim() || 'Video',
    accent: accentInput.value,
    radius: radiusInput.value,
    controls: document.querySelector('#controls').checked,
    loop: document.querySelector('#loop').checked,
    autoplay: document.querySelector('#autoplay').checked,
    muted: document.querySelector('#muted')?.checked ?? document.querySelector('#autoplay').checked
  };
}

function resolveVideo(value) {
  let url;
  try { url = new URL(value.trim()); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol)) return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  let match;
  if (host === 'youtu.be') {
    match = url.pathname.match(/^\/([\w-]{11})/);
    if (match) return { provider: 'youtube', id: match[1], url };
  }
  if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return { provider: 'youtube', id, url };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    match = url.pathname.match(/(?:video\/)?(\d+)/);
    if (match) return { provider: 'vimeo', id: match[1], url };
  }
  if (/\.(mp4|webm|ogg|mov)$/i.test(url.pathname)) return { provider: 'file', url };
  return null;
}

function providerEmbedUrl(source, options) {
  const query = new URLSearchParams();
  if (source.provider === 'youtube') {
    query.set('autoplay', options.autoplay ? '1' : '0');
    query.set('mute', options.muted ? '1' : '0');
    query.set('loop', options.loop ? '1' : '0');
    query.set('controls', options.controls ? '1' : '0');
    if (options.loop) query.set('playlist', source.id);
    return `https://www.youtube-nocookie.com/embed/${source.id}?${query}`;
  }
  if (source.provider === 'vimeo') {
    query.set('autoplay', options.autoplay ? '1' : '0');
    query.set('muted', options.muted ? '1' : '0');
    query.set('loop', options.loop ? '1' : '0');
    query.set('controls', options.controls ? '1' : '0');
    return `https://player.vimeo.com/video/${source.id}?${query}`;
  }
  return source.url.href;
}

function applyPreviewSettings() {
  const s = settings();
  const frame = document.querySelector('#preview-frame');
  frame.style.setProperty('--accent', s.accent);
  frame.style.setProperty('--radius', `${s.radius}px`);
  preview.controls = s.controls;
  preview.loop = s.loop;
  preview.muted = s.muted || s.autoplay;
  document.querySelector('#accent-value').textContent = s.accent.toUpperCase();
  document.querySelector('#radius-value').textContent = `${s.radius}px`;
  document.querySelectorAll('.swatch').forEach(button => button.classList.toggle('selected', button.dataset.color.toLowerCase() === s.accent.toLowerCase()));
  const source = resolveVideo(urlInput.value);
  if (previewFrame && source && source.provider !== 'file') {
    previewFrame.src = providerEmbedUrl(source, s);
  }
}

function updatePreview() {
  const source = resolveVideo(urlInput.value);
  if (!source) {
    if (!urlInput.value.trim()) {
      status.textContent = 'Paste a YouTube, Vimeo, or direct video URL';
      status.classList.remove('error');
      return;
    }
    status.textContent = 'That link is not supported. Use YouTube, Vimeo, or a direct MP4/WebM link.';
    status.classList.add('error');
    return;
  }

  emptyPreview.hidden = true;
  if (source.provider === 'file') {
    if (previewFrame) { previewFrame.remove(); previewFrame = null; }
    preview.hidden = false;
    preview.src = source.url.href;
  } else {
    preview.hidden = true;
    if (!previewFrame) {
      previewFrame = document.createElement('iframe');
      previewFrame.title = 'Video preview';
      previewFrame.allow = 'autoplay; fullscreen; picture-in-picture';
      previewFrame.allowFullscreen = true;
      previewFrame.loading = 'lazy';
      document.querySelector('#preview-frame').append(previewFrame);
    }
    previewFrame.hidden = false;
    previewFrame.src = providerEmbedUrl(source, settings());
  }

  const providerName = source.provider === 'file' ? 'Direct video' : source.provider === 'youtube' ? 'YouTube' : 'Vimeo';
  document.querySelector('#preview-filename').textContent = `${providerName} · ${source.url.hostname}`;
  status.textContent = `${providerName} link ready to customize`;
  status.classList.remove('error');
}

urlInput.addEventListener('input', updatePreview);
accentInput.addEventListener('input', applyPreviewSettings);
radiusInput.addEventListener('input', applyPreviewSettings);
document.querySelectorAll('.toggle-row input').forEach(input => input.addEventListener('change', () => { applyPreviewSettings(); updatePreview(); }));
document.querySelectorAll('.swatch').forEach(button => button.addEventListener('click', () => { accentInput.value = button.dataset.color; applyPreviewSettings(); }));

createButton.addEventListener('click', () => {
  const source = resolveVideo(urlInput.value);
  if (!source) {
    status.textContent = 'Enter a YouTube, Vimeo, or direct video URL first.';
    status.classList.add('error');
    urlInput.focus();
    return;
  }

  const s = settings();
  const params = new URLSearchParams({
    src: source.url.href,
    title: s.title,
    accent: s.accent.slice(1),
    radius: s.radius,
    controls: String(s.controls),
    loop: String(s.loop),
    autoplay: String(s.autoplay),
    muted: String(s.muted)
  });
  const base = `${location.protocol}//${location.host}`;
  const shareUrl = `${base}/watch?${params}`;
  const embedUrl = `${base}/embed?${params}`;
  const safeTitle = s.title.replace(/[&<>"']/g, '');

  document.querySelector('#share-link').value = shareUrl;
  document.querySelector('#embed-code').value = `<iframe src="${embedUrl}" title="${safeTitle}" width="640" height="360" style="border:0;max-width:100%" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
  document.querySelector('#share-panel').hidden = false;
  document.querySelector('#share-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  status.textContent = 'Your share link and embed code are ready';
  status.classList.remove('error');
});

document.querySelectorAll('.copy-button').forEach(button => button.addEventListener('click', async () => {
  const input = document.getElementById(button.dataset.copy);
  try { await navigator.clipboard.writeText(input.value); }
  catch { input.focus(); input.select(); document.execCommand('copy'); }
  const old = button.textContent;
  button.textContent = 'Copied!';
  setTimeout(() => { button.textContent = old; }, 1400);
}));

applyPreviewSettings();
