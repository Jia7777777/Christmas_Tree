import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), 'dist');
const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.wasm':'application/wasm', '.wav':'audio/wav', '.ttf':'font/ttf', '.txt':'text/plain'
};
const server = createServer(async (request,response) => {
  if (!['GET','HEAD'].includes(request.method)) {response.writeHead(405,{Allow:'GET, HEAD'}).end();return}
  try {
    const pathname = decodeURIComponent(new URL(request.url,'http://localhost').pathname);
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root+sep) || /[:\\\0]/.test(pathname)) {response.writeHead(403).end();return}
    const info = await stat(file);
    if (!info.isFile()) {response.writeHead(404).end();return}
    response.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream','Content-Length':info.size,'X-Content-Type-Options':'nosniff'});
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error',()=>response.destroy()).pipe(response);
  } catch {response.writeHead(404).end()}
});
const openBrowser = process.argv.includes('--open');
server.listen(openBrowser ? 0 : Number(process.env.PORT || 4173),'127.0.0.1',async () => {
  const url = 'http://127.0.0.1:'+server.address().port;
  console.log('Noël · 星光圣诞  '+url+'\n按 Ctrl+C 关闭本地服务。');
  if (openBrowser && process.platform === 'win32') {
    const { spawn } = await import('node:child_process');
    spawn('explorer.exe',[url],{stdio:'ignore',windowsHide:true}).unref();
  }
});
server.on('error', error => {console.error(error.message);process.exitCode=1});
