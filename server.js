const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const PUBLIC_DIR = path.join(__dirname, 'public');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, _file, cb) => cb(null, `${crypto.randomBytes(12).toString('hex')}${path.extname(_file.originalname).toLowerCase()}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('video/')) return cb(null, true);
    cb(new Error('Please choose a video file.'));
  }
});

app.use(express.static(PUBLIC_DIR));
app.use('/uploads', express.static(UPLOAD_DIR, { immutable: true, maxAge: '1y', fallthrough: false }));

app.post('/api/videos', (req, res) => {
  upload.single('video')(req, res, (error) => {
    if (error) {
      const status = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: status === 413 ? 'Video must be smaller than 500 MB.' : error.message });
    }
    if (!req.file) return res.status(400).json({ error: 'Choose a video to upload.' });
    res.status(201).json({
      id: path.parse(req.file.filename).name,
      name: path.basename(req.file.originalname),
      size: req.file.size,
      url: `/uploads/${req.file.filename}`
    });
  });
});

app.get('/watch/:id', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'watch.html')));
app.get('/embed/:id', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'embed.html')));
app.get('/health', (_req, res) => res.json({ ok: true }));

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: 'Something went wrong while serving this request.' });
});

app.listen(PORT, () => console.log(`VideoLink is ready at http://localhost:${PORT}`));
