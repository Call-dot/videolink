const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

app.use(express.static(PUBLIC_DIR));

app.get('/watch', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'watch.html')));
app.get('/embed', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'embed.html')));
app.get('/health', (_req, res) => res.json({ ok: true }));

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: 'Something went wrong while serving this request.' });
});

if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => console.log(`VideoLink is ready at http://localhost:${PORT}`));
}

module.exports = app;
