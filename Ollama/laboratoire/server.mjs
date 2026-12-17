import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, openSync, writeFileSync, readFileSync, closeSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { Store, defaultDatabase } from './store.mjs';
import { Engine } from './engine.mjs';
import { repairReferences } from './repair.mjs';
import { history } from './analytics.mjs';

const argumentsList = process.argv.slice(2);
const getArgument = (name, fallback) =>
  argumentsList.includes(name) ? argumentsList[argumentsList.indexOf(name) + 1] : fallback;
const port = Number(getArgument('--port', process.env.RESET_LAB_PORT || 8787));
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Port invalide.');
const databasePath = getArgument('--db', process.env.RESET_LAB_DB || defaultDatabase());
const lockPath = databasePath === ':memory:' ? null : `${databasePath}.lock`;
if (lockPath) {
  mkdirSync(dirname(lockPath), { recursive: true });
  try {
    const previous = JSON.parse(readFileSync(lockPath, 'utf8'));
    let alive = true;
    try {
      process.kill(previous.pid, 0);
    } catch (error) {
      if (error.code === 'ESRCH') alive = false;
      else throw error;
    }
    if (alive) throw Error(`Cette base est déjà ouverte par le processus ${previous.pid}.`);
    unlinkSync(lockPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const descriptor = openSync(lockPath, 'wx');
  writeFileSync(
    descriptor,
    JSON.stringify({ pid: process.pid, created_at: new Date().toISOString() }),
  );
  closeSync(descriptor);
}
const releaseLock = () => {
  if (lockPath) {
    try {
      if (JSON.parse(readFileSync(lockPath, 'utf8')).pid === process.pid) unlinkSync(lockPath);
    } catch {}
  }
};
process.once('exit', releaseLock);
const store = new Store(databasePath);
await repairReferences(store);
if (!store.meta('root')) store.createGoal('Téléphone mobile');
const engine = new Engine(store, {
  interval: Number(store.meta('interval', '12000')),
  maxNodes: Number(store.meta('maxNodes', '1500')),
  maxDepth: Number(store.meta('maxDepth', '22')),
  workerCount: Number(store.meta('workerCount', '2')),
});
const clients = new Set();
const state = () => ({
  app: 'reset-laboratoire',
  ...store.snapshot(),
  engine: engine.status(),
  database: store.path,
});
const notify = () => {
  for (const client of clients) client.write(`data: ${JSON.stringify({ time: Date.now() })}\n\n`);
};
engine.listeners.add(notify);
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/data.js', ['data.js', 'text/javascript; charset=utf-8']],
  ['/graph.js', ['graph.js', 'text/javascript; charset=utf-8']],
]);
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  'Cache-Control': 'no-store',
};
function json(response, code, value) {
  response.writeHead(code, {
    ...securityHeaders,
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(value));
}
async function body(request) {
  let chunks = '';
  for await (const chunk of request) {
    chunks += chunk;
    if (Buffer.byteLength(chunks) > 8192) throw Error('Requête trop volumineuse.');
  }
  return JSON.parse(chunks || '{}');
}
const server = createServer(async (request, response) => {
  try {
    const permittedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
    if (!permittedHosts.has(request.headers.host))
      return json(response, 403, { error: 'Hôte non autorisé.' });
    const origin = request.headers.origin;
    if (origin && ![`http://127.0.0.1:${port}`, `http://localhost:${port}`].includes(origin))
      return json(response, 403, { error: 'Origine non autorisée.' });
    const url = new URL(request.url, `http://127.0.0.1:${port}`);
    if (request.method === 'GET') {
      if (url.pathname === '/api/state') return json(response, 200, state());
      if (url.pathname === '/api/analytics')
        return json(response, 200, history(store, store.snapshot()));
      if (url.pathname === '/api/health')
        return json(response, 200, {
          app: 'reset-laboratoire',
          running: engine.running,
          busy: engine.busy,
        });
      if (url.pathname === '/api/node') {
        const detail = store.detail(url.searchParams.get('id'));
        return json(response, detail ? 200 : 404, detail || { error: 'Objet introuvable.' });
      }
      if (url.pathname === '/api/export') {
        response.setHeader('Content-Disposition', 'attachment; filename="reset-laboratoire.json"');
        return json(response, 200, {
          ...state(),
          sources: store.db.prepare('SELECT * FROM sources').all(),
          proposals: store.db.prepare('SELECT * FROM proposals').all(),
        });
      }
      if (url.pathname === '/api/events') {
        response.writeHead(200, {
          ...securityHeaders,
          'Content-Type': 'text/event-stream',
          Connection: 'keep-alive',
        });
        response.write('data: {}\n\n');
        clients.add(response);
        request.on('close', () => clients.delete(response));
        return;
      }
      const asset = assets.get(url.pathname);
      if (asset) {
        response.writeHead(200, { ...securityHeaders, 'Content-Type': asset[1] });
        response.end(await readFile(new URL(`public/${asset[0]}`, import.meta.url)));
        return;
      }
      return json(response, 404, { error: 'Page introuvable.' });
    }
    if (
      request.method !== 'POST' ||
      !request.headers['content-type']?.startsWith('application/json')
    )
      return json(response, 405, { error: 'Requête JSON POST attendue.' });
    const input = await body(request);
    if (url.pathname === '/api/start') {
      engine.start();
      store.event('Exploration démarrée.');
    } else if (url.pathname === '/api/finish') {
      engine.finishCurrent();
      store.event('Finir les objets en cours puis mettre les chercheurs en pause.');
    } else if (url.pathname === '/api/pause') {
      engine.pause();
      store.event('Pause demandée.');
    } else if (url.pathname === '/api/shutdown') {
      engine.pause();
      json(response, 200, { ok: true });
      setTimeout(shutdown, 50);
      return;
    } else if (url.pathname === '/api/goal') {
      if (engine.busy || engine.running)
        return json(response, 409, {
          error: 'Mettez le moteur en pause avant de changer d’objectif.',
        });
      if (typeof input.name !== 'string' || input.name.trim().length < 3 || input.name.length > 120)
        return json(response, 400, { error: 'Objectif attendu : 3 à 120 caractères.' });
      store.createGoal(input.name.trim());
    } else if (url.pathname === '/api/retry') {
      const node = store.node(input.id);
      if (!node || !['blocked', 'done'].includes(node.status))
        return json(response, 400, { error: 'Cet objet ne peut pas être relancé.' });
      // Les dépendances précédentes restent visibles jusqu'à une nouvelle proposition acceptée.
      store.db
        .prepare("UPDATE nodes SET status='pending',attempts=0,next_attempt=0 WHERE id=?")
        .run(node.id);
      store.event(`Nouvelle étude demandée : ${node.name}`, 'info', node.id);
    } else if (url.pathname === '/api/settings') {
      if (input.workerCount !== undefined) {
        if (![1, 2].includes(input.workerCount))
          return json(response, 400, { error: 'Un ou deux chercheurs sont possibles.' });
        if (input.workerCount !== engine.workerCount && (engine.running || engine.busy))
          return json(response, 409, {
            error: 'Mettez le moteur en pause avant de changer le nombre de chercheurs.',
          });
      }
      for (const [key, min, max] of [
        ['interval', 3000, 60000],
        ['maxNodes', 100, 5000],
        ['maxDepth', 5, 40],
      ]) {
        if (input[key] !== undefined) {
          if (!Number.isInteger(input[key]) || input[key] < min || input[key] > max)
            return json(response, 400, { error: `${key} hors limites.` });
        }
      }
      if (typeof input.online === 'boolean') store.setMeta('online', input.online);
      for (const key of ['interval', 'maxNodes', 'maxDepth'])
        if (input[key] !== undefined) {
          store.setMeta(key, input[key]);
          engine[key] = input[key];
        }
      if (input.workerCount !== undefined) engine.setWorkerCount(input.workerCount);
    } else return json(response, 404, { error: 'Action inconnue.' });
    notify();
    json(response, 200, { ok: true, engine: engine.status() });
  } catch (error) {
    if (!response.headersSent) json(response, 400, { error: error.message });
    else response.end();
  }
});
const heartbeat = setInterval(() => {
  for (const client of clients) client.write(': heartbeat\n\n');
}, 15000);
server.listen(port, '127.0.0.1', () => {
  console.log(`RESET Laboratoire : http://127.0.0.1:${port}\nBase : ${store.path}`);
  if (argumentsList.includes('--no-run')) engine.pause();
  else if (argumentsList.includes('--run') || store.meta('running') === 'true') engine.start();
});
server.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
  clearInterval(heartbeat);
  store.close();
});
async function shutdown() {
  clearInterval(heartbeat);
  await engine.close();
  for (const client of clients) client.end();
  server.close(() => {
    store.close();
    process.exit(0);
  });
  server.closeIdleConnections();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
