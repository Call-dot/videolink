// Compatibility endpoint for older Videolink pages. This is a native Vercel
// Node function, so use Node's ServerResponse API rather than Express helpers.
const ALLOWED_ASPECTS = new Set(['16:9', '4:3', '1:1', '9:16']);
const ALLOWED_CURSORS = new Set(['default', 'crosshair', 'dot', 'ring', 'none']);

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function resolveVideo(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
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
  return /\.(mp4|webm|ogg|mov)$/i.test(url.pathname) ? { type: 'file', url: url.href } : null;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

module.exports = (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Use POST to create a share link.' });
  }

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const videoUrl = typeof body.videoUrl === 'string' ? body.videoUrl.trim() : '';
    if (!resolveVideo(videoUrl)) {
      return sendJson(res, 400, { error: 'Unsupported URL. Use YouTube, Vimeo, or a direct MP4/WebM/OGG/MOV link.' });
    }

    const options = body.options && typeof body.options === 'object' ? body.options : {};
    const title = String(options.title || 'Video').slice(0, 100);
    const aspect = ALLOWED_ASPECTS.has(options.aspect) ? options.aspect : '16:9';
    const color = typeof options.color === 'string' && /^#[0-9a-f]{6}$/i.test(options.color) ? options.color : '#6d28d9';
    const radiusValue = Number(options.radius);
    const radius = Number.isFinite(radiusValue) ? Math.min(32, Math.max(0, radiusValue)) : 16;
    const cursor = ALLOWED_CURSORS.has(options.cursor) ? options.cursor : 'default';
    const config = {
      url: videoUrl,
      title,
      aspect,
      color,
      radius,
      cursor,
      controls: options.controls !== false,
      autoplay: options.autoplay === true,
      loop: options.loop === true
    };
    const token = Buffer.from(JSON.stringify(config)).toString('base64url');
    const forwardedHost = req.headers['x-forwarded-host'];
    const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) || req.headers.host;
    if (!host) return sendJson(res, 500, { error: 'Could not determine the site URL.' });
    const forwardedProto = req.headers['x-forwarded-proto'];
    const protocol = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) || 'https';
    const link = `${protocol}://${host}/player.html?c=${encodeURIComponent(token)}`;
    const ratio = ({ '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 })[aspect];
    const width = aspect === '9:16' ? 360 : 640;
    const height = Math.round(width / ratio);
    const embedCode = `<iframe src="${link}" width="${width}" height="${height}" style="display:block;width:100%;max-width:${width}px;aspect-ratio:${aspect.replace(':', ' / ')};border:0" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${escapeHtml(title)}"></iframe>`;
    return sendJson(res, 201, { link, embedCode });
  } catch (error) {
    console.error('Failed to create Videolink share URL:', error);
    return sendJson(res, 500, { error: 'Could not create the share link. Please try again.' });
  }
};
