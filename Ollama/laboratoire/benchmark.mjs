import { performance } from 'node:perf_hooks';
import { mkdir, writeFile } from 'node:fs/promises';
const lab = await fetch('http://127.0.0.1:8787/api/health', { signal: AbortSignal.timeout(1000) })
  .then((r) => r.json())
  .catch(() => null);
if (lab?.running)
  throw Error('Mettre le laboratoire en pause pour mesurer sans concurrence externe.');
const request = async (object) => {
  const start = performance.now();
  const r = await fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'qwen3.5:9b',
      stream: false,
      think: false,
      messages: [
        {
          role: 'system',
          content:
            'Tu testes un serveur local. Donne seulement trois composants directs simples, sans explication.',
        },
        { role: 'user', content: `Objet : ${object}. Reponds avec une liste JSON de trois noms.` },
      ],
      format: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'string' } },
      options: { temperature: 0, num_ctx: 8192, num_predict: 140 },
      keep_alive: '20m',
    }),
    signal: AbortSignal.timeout(240000),
  });
  if (!r.ok) throw Error(await r.text());
  const d = await r.json();
  const output = JSON.parse(d.message.content);
  if (!Array.isArray(output) || output.length !== 3) throw Error('Sortie de test invalide.');
  return { seconds: (performance.now() - start) / 1000, tokens: d.eval_count };
};
await request('pioche en pierre');
let start = performance.now();
const sequential = [await request('panier tressé'), await request('marteau simple')],
  sequentialSeconds = (performance.now() - start) / 1000;
start = performance.now();
const parallel = await Promise.all([request('panier tressé'), request('marteau simple')]),
  parallelSeconds = (performance.now() - start) / 1000;
const data = {
  date: new Date().toISOString(),
  note: 'Test court de fonctionnement, pas un benchmark représentatif des recherches documentaires complètes.',
  sequentialSeconds,
  parallelSeconds,
  sequential,
  parallel,
};
await mkdir(new URL('../resultats/', import.meta.url), { recursive: true });
await writeFile(
  new URL('../resultats/parallelisme.json', import.meta.url),
  JSON.stringify(data, null, 2),
);
console.log(JSON.stringify(data, null, 2));
