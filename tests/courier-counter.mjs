// Local QA client only. Uses restaurant login and the same authorized UB-D1 operations as the desktop.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const page = readFileSync(new URL('./courier-counter.html', import.meta.url));
createServer((req, res) => {
  if (!['localhost:8083', '127.0.0.1:8083'].includes(req.headers.host) || req.url !== '/') {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'DENY',
  });
  res.end(page);
}).listen(8083, '127.0.0.1', () => console.log('Local cashier test client http://localhost:8083'));
