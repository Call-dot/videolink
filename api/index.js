// Videolink is a static application. Kept only as a friendly response for any
// stale client that still calls the former server-side embed endpoint.
module.exports = (_req, res) => {
  res.status(410).json({ error: 'The embed API was retired. Reload Videolink and create a new share link.' });
};
