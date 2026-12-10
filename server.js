const express = require('express');
const path = require('node:path');

const app = express();
const publicDirectory = path.join(__dirname, 'public');
app.disable('x-powered-by');
app.use(express.static(publicDirectory, { extensions: ['html'] }));
app.get('/health', (_req, res) => res.json({ ok: true }));
app.use((_req, res) => res.status(404).send('Not found'));

const port = Number(process.env.PORT) || 3000;
if (require.main === module) {
  app.listen(port, () => console.log(`Videolink ready on http://localhost:${port}`));
}
module.exports = app;
