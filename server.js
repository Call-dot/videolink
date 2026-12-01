const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const { put, head } = require('@vercel/blob');

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('video/')) return cb(null, true);
    cb(new Error('Please choose a video file.'));
  }
});

app.use(express.static(PUBLIC_DIR));

app.post('/api/videos', (req, res) => {
  upload.single('video')(req, res, async (error) => {
    if (error) {
      const status = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: status === 413 ? 'Video must be smaller than 100 MB.' : error.message });
    }
    if (!req.file) return res.status(400).json({ error: 'Choose a video to upload.' });

    try {
      if (!process.env.BLOB_READ_WRITE_TOKEN) {
        return res.status(500).json({ error: 'Vercel Blob storage is not configured.' });
      }

      const id = crypto.randomBytes(12).toString('hex');
      const extension = path.extname(req.file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.mp4';
      const blob = await put(`videos/${id}${extension}`, req.file.buffer, {
        access: 'public',
        contentType: req.file.mimetype,
        addRandomSuffix: false,
        token: process.env.BLOB_READ_WRITE_TOKEN
      });

      res.status(201).json({
        id,
        name: req.file.originalname,
        size: req.file.size,
        url: blob.url
      });
    } catch (uploadError) {
      console.error(uploadError);
      res.status(500).json({ error: 'The video could not be uploaded to storage.' });
    }
  });
});

app.get('/api/videos/:id', async (req, res) => {
  if (!/^[a-f0-9]{24}$/.test(req.params.id)) return res.status(404).json({ error: 'Video not found.' });
  try {
    const items = await head(`videos/${req.params.id}.mp4`, { token: process.env.BLOB_READ_WRITE_TOKEN }).catch(() => null);
    if (items) return res.json({ url: items.url });

    const webm = await head(`videos/${req.params.id}.webm`, { token: process.env.BLOB_READ_WRITE_TOKEN }).catch(() => null);
    if (webm) return res.json({ url: webm.url });

    const mov = await head(`videos/${req.params.id}.mov`, { token: process.env.BLOB_READ_WRITE_TOKEN }).catch(() => null);
    if (mov) return res.json({ url: mov.url });

    res.status(404).json({ error: 'Video not found.' });
  } catch {
    res.status(404).json({ error: 'Video not found.' });
  }
});

app.get('/watch/:id', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'watch.html')));
app.get('/embed/:id', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'embed.html')));
app.get('/health', (_req, res) => res.json({ ok: true }));

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: 'Something went wrong while serving this request.' });
});

if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => console.log(`VideoLink is ready at http://localhost:${PORT}`));
}

module.exports = app;
