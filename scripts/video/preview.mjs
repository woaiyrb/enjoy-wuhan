import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../output/playwright/documentary/', import.meta.url));
const preview = fileURLToPath(new URL('./preview.html', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.srt': 'text/plain; charset=utf-8' };
http.createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const name = pathname === '/' ? 'preview.html' : pathname.slice(1);
    if (name !== path.basename(name) || !types[path.extname(name)]) { res.writeHead(404); res.end(); return; }
    const filename = name === 'preview.html' ? preview : path.join(root, name);
    const info = await stat(filename);
    if (!info.isFile()) throw new Error('not a file');
    const headers = { 'Content-Type': types[path.extname(name)], 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
    const range = req.headers.range;
    let start = 0, end = info.size - 1;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) { res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }); res.end(); return; }
      if (!match[1]) start = Math.max(0, info.size - Number(match[2]));
      else { start = Number(match[1]); if (match[2]) end = Math.min(end, Number(match[2])); }
      if (start > end || start >= info.size) { res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }); res.end(); return; }
      headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
    }
    headers['Content-Length'] = end - start + 1;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD') res.end();
    else createReadStream(filename, { start, end }).pipe(res);
  } catch { res.writeHead(404); res.end(); }
}).listen(4390, '127.0.0.1', () => console.log('视频预览：http://127.0.0.1:4390/'));
