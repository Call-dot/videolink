// Videolink is a static application; this endpoint only handles stale clients.
module.exports = (_req, res) => {
  res.statusCode = 410;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: 'This API is no longer used. Reload Videolink and create a new share link.' }));
};
