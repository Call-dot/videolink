// Vercel serverless entry point. Keep the cursor transform in server.js as
// ordinary string concatenation so it cannot terminate the surrounding HTML
// template literal and make Node fail to parse the function.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const serverPath = path.join(__dirname, '..', 'server.js');
const source = fs.readFileSync(serverPath, 'utf8');
const brokenCursorLine = 'cursor.style.transform = `translate(${event.clientX - rect.left}px,${event.clientY - rect.top}px) translate(-50%,-50%)`;';
const fixedCursorLine = "cursor.style.transform = 'translate(' + (event.clientX - rect.left) + 'px,' + (event.clientY - rect.top) + 'px) translate(-50%,-50%)';";

if (!source.includes(brokenCursorLine) && !source.includes(fixedCursorLine)) {
  throw new Error('Could not locate the player cursor transform in server.js');
}

const compiledSource = source.replace(brokenCursorLine, fixedCursorLine);
const serverModule = new Module(serverPath, module);
serverModule.filename = serverPath;
serverModule.paths = Module._nodeModulePaths(path.dirname(serverPath));
serverModule._compile(compiledSource, serverPath);
module.exports = serverModule.exports;
