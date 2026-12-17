import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../store.mjs';
import { Engine, proposalSchema } from '../engine.mjs';
import { repairReferences } from '../repair.mjs';

const review = {
  verdict: 'plausible',
  comment: 'Proposition à vérifier.',
  missing: [],
  evidence: [],
};
const dependency = (name, id = null) => ({
  name,
  existing_id: id,
  kind: 'component',
  relation: 'ingredient',
  quantity: null,
  unit: null,
  note: '',
});
const proposal = (dependencies) => ({
  summary: 'Prototype.',
  process: 'Assemblage proposé.',
  boundary: 'decomposer',
  dependencies,
  uncertainties: [],
});

test('normalisation, catalogue initial et ingrédients directs conservés', () => {
  const store = new Store(':memory:');
  try {
    assert.equal(store.ensure('CÔRDE').id, 'rope');
    store.createGoal('Pioche expérimentale');
    store.apply(store.meta('root'), proposal([dependency('Corde', 'rope')]), review, []);
    const graph = store.snapshot();
    assert(graph.edges.some((edge) => edge.parent === graph.root && edge.child === 'rope'));
    assert(graph.edges.some((edge) => edge.parent === 'rope' && edge.child === 'plant-fibers'));
    assert(
      !graph.edges.some((edge) => edge.parent === graph.root && edge.child === 'plant-fibers'),
    );
  } finally {
    store.close();
  }
});

test('cycles et auto-dépendances refusés sans écritures partielles', () => {
  const store = new Store(':memory:');
  try {
    const a = store.ensure('Objet A'),
      b = store.ensure('Objet B');
    store.addEdge(a.id, b.id, 'ingredient');
    assert.throws(() => store.addEdge(b.id, a.id, 'machine'), /Cycle/);
    assert.throws(() => store.addEdge(a.id, a.id, 'ingredient'), /elle-même/);
    assert.throws(
      () =>
        store.apply(
          b.id,
          proposal([dependency('Objet neuf'), dependency('Objet A', a.id)]),
          review,
          [],
        ),
      /Cycle/,
    );
    assert.equal(
      store.db.prepare('SELECT count(*) n FROM nodes WHERE name=?').get('Objet neuf').n,
      0,
    );
  } finally {
    store.close();
  }
});

test('les citations inventées ne sont pas enregistrées comme appui documentaire', () => {
  const store = new Store(':memory:');
  try {
    const node = store.ensure('Bobine prototype');
    const source = store.saveSource({
      url: 'https://fr.wikipedia.org/?curid=1',
      title: 'Extrait de test',
      excerpt: 'Une bobine est un enroulement de fil conducteur.',
      query: 'bobine',
      license: 'Fixture de test',
    });
    store.apply(
      node.id,
      proposal([dependency('Cuivre de test')]),
      {
        ...review,
        evidence: [
          { source_id: source.id, quote: 'Cette phrase inventée ne figure pas dans le document.' },
        ],
      },
      [source],
    );
    assert.equal(store.detail(node.id).evidence, 'hypothese');
    assert.equal(store.detail(node.id).sources.length, 1);
    assert.equal(JSON.parse(store.detail(node.id).review).evidence.length, 0);
    store.apply(
      node.id,
      proposal([dependency('Autre composant')]),
      {
        ...review,
        evidence: [
          { source_id: source.id, quote: 'Une bobine est un enroulement de fil conducteur.' },
        ],
      },
      [source],
    );
    assert.equal(store.detail(node.id).evidence, 'documente');
    assert.equal(store.detail(node.id).sources.length, 1);
    assert.equal(store.db.prepare('SELECT count(*) n FROM edges WHERE parent=?').get(node.id).n, 1);
    assert.equal(store.detail(node.id).proposals.length, 2);
  } finally {
    store.close();
  }
});

test('reprise SQLite après interruption et conservation de la file', () => {
  const directory = mkdtempSync(join(tmpdir(), 'reset-lab-test-'));
  const path = join(directory, 'test.sqlite');
  try {
    let store = new Store(path);
    const root = store.createGoal('Téléphone de test');
    store.db.prepare("UPDATE nodes SET status='processing' WHERE id=?").run(root);
    store.setMeta('running', 'true');
    store.close();
    store = new Store(path);
    assert.equal(store.node(root).status, 'pending');
    assert.equal(store.meta('running'), 'true');
    assert.equal(store.meta('root'), root);
    store.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('moteur à deux passages, pause et absence de duplication à la reprise', async () => {
  const store = new Store(':memory:');
  store.createGoal('Téléphone de test');
  store.setMeta('online', 'false');
  const engine = new Engine(store, { interval: 60000 });
  try {
    let calls = 0;
    engine.ask = async () => (++calls % 2 ? proposal([dependency('Corde', 'rope')]) : review);
    engine.running = true;
    await engine.tick();
    engine.pause();
    assert.equal(calls, 2);
    assert.equal(store.node(store.meta('root')).status, 'done');
    assert.equal(engine.queue().node, undefined);
    assert.equal(store.snapshot().nodes.filter((node) => node.id === 'rope').length, 1);
  } finally {
    await engine.close();
    store.close();
  }
});

test('quantités négatives, grandes sorties et références mal formées rejetées', () => {
  const valid = proposal([dependency('Corde')]);
  assert(proposalSchema.safeParse(valid).success);
  valid.dependencies[0].quantity = -1;
  assert(!proposalSchema.safeParse(valid).success);
  assert(
    !proposalSchema.safeParse(proposal(Array.from({ length: 11 }, () => dependency('Corde'))))
      .success,
  );
});

test('trois erreurs bloquent un objet au lieu de réessayer sans fin', async () => {
  const store = new Store(':memory:');
  const id = store.createGoal('Objet test en erreur');
  store.setMeta('online', 'false');
  const engine = new Engine(store, { interval: 60000 });
  try {
    engine.ask = async () => {
      throw Error('Modèle indisponible');
    };
    engine.running = true;
    for (let attempt = 0; attempt < 3; attempt++) {
      store.db.prepare('UPDATE nodes SET next_attempt=0 WHERE id=?').run(id);
      await engine.tick();
    }
    assert.equal(store.node(id).status, 'blocked');
    assert.equal(store.node(id).attempts, 3);
    assert.equal(store.snapshot().edges.length, 0);
  } finally {
    await engine.close();
    store.close();
  }
});

test('pause pendant une requête : tâche récupérable et aucun résultat partiel', async () => {
  const store = new Store(':memory:');
  const id = store.createGoal('Objet test interrompu');
  store.setMeta('online', 'false');
  const engine = new Engine(store, { interval: 60000 });
  try {
    let entered;
    const ready = new Promise((resolve) => {
      entered = resolve;
    });
    engine.ask = (_system, _context, _schema, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(Error('Interrompu')), { once: true });
        entered();
      });
    engine.running = true;
    const task = engine.tick();
    await ready;
    engine.pause();
    await task;
    assert.equal(store.node(id).status, 'pending');
    assert.equal(store.node(id).attempts, 0);
    assert.equal(engine.busy, false);
    assert.equal(engine.phase, 'En pause');
  } finally {
    await engine.close();
    store.close();
  }
});

test('rejet critique : proposition conservée pour audit, dépendances non publiées', () => {
  const store = new Store(':memory:');
  try {
    const id = store.createGoal('Prototype rejeté');
    store.apply(
      id,
      proposal([dependency('Composant non crédible')]),
      { ...review, verdict: 'rejeter' },
      [],
    );
    assert.equal(store.node(id).status, 'blocked');
    assert.equal(store.snapshot().edges.length, 0);
    assert.equal(JSON.parse(store.detail(id).proposals[0].data).dependencies.length, 1);
  } finally {
    store.close();
  }
});

test('un identifiant IA incompatible ne relie pas un matériau à une batterie', () => {
  const store = new Store(':memory:');
  try {
    const root = store.createGoal('Four expérimental');
    const battery = store.ensure('Batterie lithium-ion');
    store.apply(root, proposal([dependency('Charbon végétal', battery.id)]), review, []);
    const graph = store.snapshot();
    assert.equal(graph.edges.length, 1);
    assert.notEqual(graph.edges[0].child, battery.id);
    assert.equal(store.node(graph.edges[0].child).name, 'Charbon végétal');
    assert.equal(store.resolveDependency(dependency('Corde', 'identifiant-invente')).id, 'rope');
  } finally {
    store.close();
  }
});

test('migration des anciennes références et relance limitée aux erreurs concernées', async () => {
  const store = new Store(':memory:');
  try {
    const root = store.createGoal('Imprimante de test');
    const wrong = store.ensure('Connecteurs du téléphone');
    store.addEdge(root, wrong.id, 'ingredient');
    store.db.prepare("UPDATE nodes SET status='done' WHERE id=?").run(root);
    store.db
      .prepare('INSERT INTO proposals(node,data,review,created_at) VALUES(?,?,?,?)')
      .run(
        root,
        JSON.stringify(proposal([dependency('Réservoirs d’encre', wrong.id)])),
        JSON.stringify(review),
        new Date().toISOString(),
      );
    const blocked = store.ensure('Branche bloquée');
    store.db
      .prepare(
        "UPDATE nodes SET status='blocked',last_error='Cycle de dépendances refusé',attempts=3 WHERE id=?",
      )
      .run(blocked.id);
    await repairReferences(store);
    assert.equal(store.node(store.snapshot().edges[0].child).name, 'Réservoirs d’encre');
    assert.equal(store.node(blocked.id).status, 'pending');
    assert.equal(store.node(blocked.id).attempts, 0);
    const count = store.db.prepare('SELECT count(*) n FROM proposals').get().n;
    await repairReferences(store);
    assert.equal(store.db.prepare('SELECT count(*) n FROM proposals').get().n, count);
  } finally {
    store.close();
  }
});
