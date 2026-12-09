const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { productFolder, manifest, createProductImageIndex } = require('./vg-card-images.cjs');
const root = path.resolve(__dirname, '..');
const vanguardProducts = path.join(root, 'ヴァンガード', productFolder);
const previewPort = 4174;
const portfolioPort = 4173;
const portfolioServerPath = path.resolve(root, '..', 'まなりん', 'ポートフォリオサイト', 'serve.cjs');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jsonc': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const preview = http.createServer((req, res) => {
  let file;
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === '/ヴァンガード/' + productFolder + '/' + manifest && url.searchParams.has('name')) {
      createProductImageIndex(vanguardProducts, url.searchParams.get('name')).then(index => {
        res.writeHead(200, {'Content-Type': types['.json'], 'Cache-Control': 'no-store'});
        res.end(JSON.stringify(index));
      }).catch(() => res.writeHead(503).end());
      return;
    }
    file = path.resolve(root, '.' + pathname);
    if (file === root) file = path.join(root, 'top.html');
    else if (pathname.endsWith('/')) file = path.join(file, 'index.html');
  }
  catch { res.writeHead(400).end(); return; }
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) { res.writeHead(404).end(); return; }
    let start = 0, end = stat.size - 1, status = 200;
    const headers = { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
    if (req.headers.range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if (!match || (start = Number(match[1])) >= stat.size || (end = match[2] ? Number(match[2]) : end) < start) { res.writeHead(416).end(); return; }
      end = Math.min(end, stat.size - 1); status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers['Content-Length'] = Math.max(0, end - start + 1);
    res.writeHead(status, headers);
    if (req.method === 'HEAD' || stat.size === 0) res.end();
    else fs.createReadStream(file, { start, end }).pipe(res);
  });
});

async function startPortfolio() {
  if (!fs.existsSync(portfolioServerPath)) return;
  const { createServer } = require(portfolioServerPath);
  const portfolio = await createServer();
  portfolio.once('error', error => {
    if (error.code !== 'EADDRINUSE') console.error('ポートフォリオの起動に失敗しました。', error.message);
  });
  portfolio.listen(portfolioPort, '127.0.0.1', () => {
    console.log(`ポートフォリオ: http://127.0.0.1:${portfolioPort}/`);
  });
}

preview.listen(previewPort, '127.0.0.1', () => {
  console.log(`通常版: http://127.0.0.1:${previewPort}/top.html`);
  startPortfolio().catch(error => console.error('ポートフォリオの起動に失敗しました。', error.message));
});
