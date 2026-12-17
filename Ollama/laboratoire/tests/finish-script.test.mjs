import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

test('le script ne décharge le modèle qu’après la fin des chercheurs et conserve le site', async () => {
  let finishing = false,
    reads = 0,
    unloaded = false;
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/finish') {
      finishing = true;
      return res.end('{}');
    }
    if (req.url === '/api/state') {
      if (finishing) reads++;
      return res.end(
        JSON.stringify({
          app: 'reset-laboratoire',
          engine: {
            model: 'modele-fixture',
            running: !finishing,
            busy: reads < 2,
          },
        }),
      );
    }
    if (req.url === '/api/generate') {
      assert(finishing && reads >= 2);
      let body = '';
      for await (const part of req) body += part;
      assert.deepEqual(JSON.parse(body), { model: 'modele-fixture', keep_alive: 0, stream: false });
      unloaded = true;
      return res.end('{}');
    }
    res.statusCode = 404;
    res.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const result = await promisify(execFile)(
      process.execPath,
      [fileURLToPath(new URL('../terminer-puis-stopper.mjs', import.meta.url))],
      {
        env: { ...process.env, RESET_LAB_URL: url, RESET_OLLAMA_URL: url },
        timeout: 10000,
      },
    );
    assert(unloaded);
    assert.match(result.stdout, /Terminé/);
    assert(server.listening);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
