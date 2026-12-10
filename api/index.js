// Vercel serverless entry point. The generated player script is nested inside a
// template literal in server.js; escape its cursor transform template literal
// before compiling so Node can parse the Express app.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const serverPath = path.join(__dirname, '..', 'server.js');
const source = fs.readFileSync(serverPath, 'utf8').replace(
  'cursor.style.transform = `translate(${event.clientX - rect.left}px,${event.clientY - rect.top}px) translate(-50%,-50%)`;',
  'cursor.style.transform = \\`translate(${event.clientX - rect.left}px,${event.clientY - rect.top}px) translate(-50%,-50%)\\`;'
);

const serverModule = new Module(serverPath, module);
serverModule.filename = serverPath;
serverModule.paths = Module._nodeModulePaths(path.dirname(serverPath));
serverModule._compile(source, serverPath);
module.exports = serverModule.exports;
