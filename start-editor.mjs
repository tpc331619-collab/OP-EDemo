import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';

const PORT = 4321;
const ROOT = process.cwd();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'POST' && urlPath === '/api/deploy') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        const { fileName = 'visitor-proxy.js', content } = JSON.parse(body);
        const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '');
        if (!safeName.endsWith('.js') || typeof content !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: '無效的檔案格式' }));
          return;
        }
        const target = path.join(ROOT, 'manuals', safeName);
        fs.writeFileSync(target, content, 'utf8');

        exec('firebase deploy --only hosting', { cwd: ROOT }, (err, stdout, stderr) => {
          res.writeHead(err ? 500 : 200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(
            JSON.stringify({
              ok: !err,
              output: stdout || stderr || (err ? err.message : ''),
            })
          );
        });
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return;
  }

  const relPath = urlPath === '/' ? 'editor.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.join(ROOT, relPath);
  if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    const url = `http://127.0.0.1:${PORT}/editor.html`;
    console.log(`本機編輯器已在執行中，直接為您開啟：${url}`);
    exec(`start "" "${url}"`);
    return;
  }
  throw err;
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PORT}/editor.html`;
  console.log(`本機編輯器已啟動：${url}`);
  console.log('關閉此視窗即可停止編輯器。');
  exec(`start "" "${url}"`);
});
