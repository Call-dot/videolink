// Vercel serverless entry point. Express serves the public directory and app routes.
// Vercel rewrites incoming requests here; server.js only listens when run directly.
module.exports = require('../server.js');
