const urlInput = document.querySelector('#video-url');
const preview = document.querySelector('#preview-video');
const emptyPreview = document.querySelector('#preview-empty');
const accentInput = document.querySelector('#accent');
const radiusInput = document.querySelector('#radius');
const status = document.querySelector('#upload-status');
const createButton = document.querySelector('#upload-button');

function settings() {
  return {
    accent: accentInput.value,
    radius: radiusInput.value,
    controls: document.querySelector('#controls').checked,
    loop: document.querySelector('#loop').checked,
    autoplay: document.querySelector('#autoplay').checked
  };
}

function isValidVideoUrl(value) {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function applyPreviewSettings() {
  const s = settings();
  document.querySelector('#preview-frame').style.setProperty('--accent', s.accent);
  document.querySelector('#preview-frame').style.setProperty('--radius', `${s.radius}px`);
  preview.controls = s.controls;
  preview.loop = s.loop;
  preview.muted = s.autoplay;
  document.querySelector('#accent-value').textContent = s.accent.toUpperCase();
  document.querySelector('#radius-value').textContent = `${s.radius}px`;
  document.querySelectorAll('.swatch').forEach(button => button.classList.toggle('selected', button.dataset.color.toLowerCase() === s.accent.toLowerCase()));
}

function updatePreview() {
  const value = urlInput.value.trim();
  if (!isValidVideoUrl(value)) {
    status.textContent = 'Paste a direct public video URL beginning with https://';
    status.classList.add('error');
    return;
  }

  preview.src = value;
  preview.hidden = false;
  emptyPreview.hidden = true;
  document.querySelector('#preview-filename').textContent = new URL(value).hostname;
  status.textContent = 'Use a direct MP4, WebM, or MOV link';
  status.classList.remove('error');
}

urlInput.addEventListener('input', updatePreview);
urlInput.addEventListener('paste', () => setTimeout(updatePreview, 0));
accentInput.addEventListener('input', applyPreviewSettings);
radiusInput.addEventListener('input', applyPreviewSettings);
document.querySelectorAll('.toggle-row input').forEach(input => input.addEventListener('change', applyPreviewSettings));
document.querySelectorAll('.swatch').forEach(button => button.addEventListener('click', () => { accentInput.value = button.dataset.color; applyPreviewSettings(); }));

createButton.addEventListener('click', () => {
  const videoUrl = urlInput.value.trim();
  if (!isValidVideoUrl(videoUrl)) {
    status.textContent = 'Enter a valid direct video URL before creating your link.';
    status.classList.add('error');
    urlInput.focus();
    return;
  }

  const s = settings();
  const params = new URLSearchParams({
    src: videoUrl,
    accent: s.accent.slice(1),
    radius: s.radius,
    controls: String(s.controls),
    loop: String(s.loop),
    autoplay: String(s.autoplay)
  });
  const base = `${location.protocol}//${location.host}`;
  const shareUrl = `${base}/watch?${params}`;
  const embedUrl = `${base}/embed?${params}`;

  document.querySelector('#share-link').value = shareUrl;
  document.querySelector('#embed-code').value = `<iframe src="${embedUrl}" title="Video player" width="640" height="360" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
  document.querySelector('#share-panel').hidden = false;
  document.querySelector('#share-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  status.textContent = 'Your share and embed links are ready';
  status.classList.remove('error');
});

document.querySelectorAll('.copy-button').forEach(button => button.addEventListener('click', async () => {
  const input = document.getElementById(button.dataset.copy);
  try {
    await navigator.clipboard.writeText(input.value);
  } catch {
    input.focus(); input.select(); document.execCommand('copy');
  }
  const old = button.textContent;
  button.textContent = 'Copied!';
  setTimeout(() => { button.textContent = old; }, 1400);
}));

applyPreviewSettings();
