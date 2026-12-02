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
    color: accentInput.value,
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
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  let match;
  if (host === 'youtu.be') {
    match = url.pathname.match(/^\/([\w-]{11})\/?$/);
    if (match) return { provider: 'youtube', id: match[1], url };
  }
  if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return { provider: 'youtube', id, url };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    match = url.pathname.match(/^\/(?:video\/)?(\d+)\/?$/);
    if (match) return { provider: 'vimeo', id: match[1], url };
  }
  if (/\.(mp4|webm|ogg|mov)$/i.test(url.pathname)) return { provider: 'file', url };
  return null;
}

function providerEmbedUrl(source, options) {
  const query = new URLSearchParams();
  const flag = value => value ? '1' : '0';
  if (source.provider === 'youtube') {
    query.set('autoplay', flag(options.autoplay));
    query.set('mute', flag(options.muted || options.autoplay));
    query.set('loop', flag(options.loop));
    query.set('controls', flag(options.controls));
    if (options.loop) query.set('playlist', source.id);
    return `https://www.youtube-nocookie.com/embed/${source.id}?${query}`;
  }
  if (source.provider === 'vimeo') {
    query.set('autoplay', flag(options.autoplay));
    query.set('muted', flag(options.muted || options.autoplay));
    query.set('loop', flag(options.loop));
    query.set('controls', flag(options.controls));
    return `https://player.vimeo.com/video/${source.id}?${query}`;
  }
  return source.url.href;
}

function applyPreviewSettings() {
  const options = settings();
  const frame = document.querySelector('#preview-frame');
  frame.style.setProperty('--accent', options.color);
  frame.style.setProperty('--radius', `${options.radius}px`);
  preview.controls = options.controls;
  preview.loop = options.loop;
  preview.muted = options.muted || options.autoplay;
  document.querySelector('#accent-value').textContent = options.color.toUpperCase();
  document.querySelector('#radius-value').textContent = `${options.radius}px`;
  document.querySelectorAll('.swatch').forEach(button => button.classList.toggle('selected', button.dataset.color.toLowerCase() === options.color.toLowerCase()));
  const source = resolveVideo(urlInput.value);
  if (previewFrame && source && source.provider !== 'file') previewFrame.src = providerEmbedUrl(source, options);
}

function updatePreview() {
  const source = resolveVideo(urlInput.value);
  if (!source) {
    if (!urlInput.value.trim()) {
      status.textContent = 'Paste a YouTube, Vimeo, or direct video URL';
      status.classList.remove('error');
      return;
    }
    status.textContent = 'Unsupported link. Use YouTube, Vimeo, or a direct MP4/WebM URL.';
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
  status.textContent = `${source.provider === 'file' ? 'Direct video' : source.provider} link ready to customize`;
  document.querySelector('#preview-filename').textContent = source.url.hostname;
  status.classList.remove('error');
}

urlInput.addEventListener('input', updatePreview);
accentInput.addEventListener('input', applyPreviewSettings);
radiusInput.addEventListener('input', applyPreviewSettings);
document.querySelectorAll('.toggle-row input').forEach(input => input.addEventListener('change', () => { applyPreviewSettings(); updatePreview(); }));
document.querySelectorAll('.swatch').forEach(button => button.addEventListener('click', () => { accentInput.value = button.dataset.color; applyPreviewSettings(); }));

createButton.addEventListener('click', async () => {
  if (!resolveVideo(urlInput.value)) {
    status.textContent = 'Enter a YouTube, Vimeo, or direct video URL first.';
    status.classList.add('error');
    urlInput.focus();
    return;
  }

  createButton.disabled = true;
  status.textContent = 'Creating your share link…';
  status.classList.remove('error');
  try {
    const response = await fetch('/api/embeds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoUrl: urlInput.value.trim(), options: settings() })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not create an embed link.');
    document.querySelector('#share-link').value = result.link;
    document.querySelector('#embed-code').value = result.embedCode;
    document.querySelector('#share-panel').hidden = false;
    document.querySelector('#share-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    status.textContent = 'Your share link and embed code are ready';
  } catch (error) {
    status.textContent = error.message;
    status.classList.add('error');
  } finally {
    createButton.disabled = false;
  }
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
