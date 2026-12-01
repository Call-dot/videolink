const fileInput = document.querySelector('#video-file');
const dropZone = document.querySelector('#drop-zone');
const preview = document.querySelector('#preview-video');
const emptyPreview = document.querySelector('#preview-empty');
const accentInput = document.querySelector('#accent');
const radiusInput = document.querySelector('#radius');
const status = document.querySelector('#upload-status');
const uploadButton = document.querySelector('#upload-button');
let selectedFile = null;
let localPreviewUrl = null;

function settings() {
  return {
    accent: accentInput.value,
    radius: radiusInput.value,
    controls: document.querySelector('#controls').checked,
    loop: document.querySelector('#loop').checked,
    autoplay: document.querySelector('#autoplay').checked
  };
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

function setFile(file) {
  if (!file) return;
  if (!file.type.startsWith('video/')) {
    status.textContent = 'That file does not look like a video. Try MP4, MOV, or WebM.';
    status.classList.add('error');
    return;
  }
  if (file.size > 100 * 1024 * 1024) {
    status.textContent = 'This video is larger than the 100 MB Vercel limit.';
    status.classList.add('error');
    return;
  }
  selectedFile = file;
  if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
  localPreviewUrl = URL.createObjectURL(file);
  preview.src = localPreviewUrl;
  preview.hidden = false;
  emptyPreview.hidden = true;
  document.querySelector('#upload-title').textContent = file.name;
  document.querySelector('#upload-subtitle').textContent = `${(file.size / (1024 * 1024)).toFixed(1)} MB · Click to change`;
  document.querySelector('#preview-filename').textContent = file.name;
  status.textContent = 'Videos up to 100 MB · MP4, MOV, WebM';
  status.classList.remove('error');
}

fileInput.addEventListener('change', () => setFile(fileInput.files[0]));
['dragenter', 'dragover'].forEach(event => dropZone.addEventListener(event, event => { event.preventDefault(); dropZone.classList.add('dragging'); }));
['dragleave', 'drop'].forEach(event => dropZone.addEventListener(event, event => { event.preventDefault(); dropZone.classList.remove('dragging'); }));
dropZone.addEventListener('drop', event => setFile(event.dataTransfer.files[0]));
accentInput.addEventListener('input', applyPreviewSettings);
radiusInput.addEventListener('input', applyPreviewSettings);
document.querySelectorAll('.toggle-row input').forEach(input => input.addEventListener('change', applyPreviewSettings));
document.querySelectorAll('.swatch').forEach(button => button.addEventListener('click', () => { accentInput.value = button.dataset.color; applyPreviewSettings(); }));

uploadButton.addEventListener('click', async () => {
  if (!selectedFile) {
    status.textContent = 'Choose a video first, then we’ll make your share link.';
    status.classList.add('error');
    fileInput.click();
    return;
  }
  const s = settings();
  const body = new FormData();
  body.append('video', selectedFile);
  uploadButton.disabled = true;
  uploadButton.innerHTML = '<span>Uploading video…</span><span class="spinner"></span>';
  status.textContent = 'Uploading securely. Keep this page open for a moment…';
  status.classList.remove('error');
  try {
    const response = await fetch('/api/videos', { method: 'POST', body });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Upload failed. Please try again.');
    const params = new URLSearchParams({ accent: s.accent.slice(1), radius: s.radius, controls: String(s.controls), loop: String(s.loop), autoplay: String(s.autoplay) });
    const base = `${location.protocol}//${location.host}`;
    const shareUrl = `${base}/watch/${encodeURIComponent(result.id)}?${params}`;
    const embedUrl = `${base}/embed/${encodeURIComponent(result.id)}?${params}`;
    document.querySelector('#share-link').value = shareUrl;
    document.querySelector('#embed-code').value = `<iframe src="${embedUrl}" title="${selectedFile.name.replace(/[&<>"']/g, '')}" width="640" height="360" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
    document.querySelector('#share-panel').hidden = false;
    document.querySelector('#share-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    status.textContent = `Uploaded ${result.name} · ${(result.size / (1024 * 1024)).toFixed(1)} MB`;
  } catch (error) {
    status.textContent = error.message;
    status.classList.add('error');
  } finally {
    uploadButton.disabled = false;
    uploadButton.innerHTML = '<span>Upload &amp; get link</span><span>↗</span>';
  }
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
