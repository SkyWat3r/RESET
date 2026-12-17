import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.mjs';
import { Engine } from '../engine.mjs';
const dep = (name, id = null) => ({
  name,
  existing_id: id,
  kind: 'component',
  relation: 'ingredient',
  quantity: null,
  unit: null,
  note: '',
});
const proposal = (dependencies) => ({
  summary: 'Test de concurrence',
  process: 'Assemblage',
  boundary: 'decomposer',
  dependencies,
  uncertainties: [],
});
const review = { verdict: 'plausible', comment: 'Fixture', missing: [], evidence: [] };

test('deux chercheurs réservent des objets distincts dans des branches différentes', async () => {
  const store = new Store(':memory:');
  store.setMeta('online', 'false');
  const root = store.createGoal('Projet de test');
  store.apply(root, proposal([dep('Branche A'), dep('Branche B')]), review, []);
  const a = store.ensure('Branche A'),
    b = store.ensure('Branche B');
  store.apply(a.id, proposal([dep('A1'), dep('A2')]), review, []);
  store.apply(b.id, proposal([dep('B1'), dep('B2')]), review, []);
  const engine = new Engine(store, { workerCount: 2, interval: 60000 }),
    release = [];
  try {
    engine.ask = async (_system, context) => {
      if (context.proposition) return review;
      return new Promise((resolve) => release.push(resolve));
    };
    engine.running = true;
    const tasks = [engine.tick(engine.slots[0]), engine.tick(engine.slots[1])];
    assert.equal(release.length, 2);
    assert.notEqual(engine.slots[0].current, engine.slots[1].current);
    assert.notEqual(engine.slots[0].branch, engine.slots[1].branch);
    assert.equal(store.snapshot().nodes.filter((node) => node.status === 'processing').length, 2);
    release.forEach((resolve) => resolve(proposal([dep('Corde', 'rope')])));
    await Promise.all(tasks);
    engine.pause();
    const rows = store.db.prepare("SELECT worker_id FROM proposals WHERE worker_id<>''").all();
    assert.deepEqual(rows.map((row) => row.worker_id).sort(), ['chercheur-1', 'chercheur-2']);
  } finally {
    await engine.close();
    store.close();
  }
});
test('une tâche unique ne peut pas être prise deux fois, pause et reprise sans résultat partiel', async () => {
  const store = new Store(':memory:');
  store.setMeta('online', 'false');
  const root = store.createGoal('Tâche unique');
  const engine = new Engine(store, { workerCount: 2, interval: 60000 });
  let calls = 0;
  try {
    engine.ask = (_a, _b, _c, signal) => {
      calls++;
      return new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(Error('Pause')), { once: true }),
      );
    };
    engine.running = true;
    const first = engine.tick(engine.slots[0]),
      second = engine.tick(engine.slots[1]);
    assert.equal(calls, 1);
    engine.pause();
    await Promise.all([first, second]);
    assert.equal(store.node(root).status, 'pending');
    assert.equal(store.node(root).attempts, 0);
    assert.equal(store.snapshot().edges.length, 0);
  } finally {
    await engine.close();
    store.close();
  }
});

test('arrêt différé : les deux objets finissent, sans nouvelle réservation ni interruption', async () => {
  const store = new Store(':memory:');
  store.setMeta('online', 'false');
  const root = store.createGoal('Arrêt différé');
  store.apply(root, proposal([dep('Branche A'), dep('Branche B'), dep('Branche C')]), review, []);
  const engine = new Engine(store, { workerCount: 2, interval: 3000 });
  const release = [];
  try {
    engine.ask = async (_system, context) => {
      if (context.proposition) return review;
      return new Promise((resolve) => release.push(resolve));
    };
    engine.running = true;
    const tasks = engine.slots.map((slot) => engine.tick(slot));
    assert.equal(release.length, 2);
    const ids = engine.slots.map((slot) => slot.current);
    engine.finishCurrent();
    engine.finishCurrent();
    assert.equal(engine.running, false);
    assert.equal(engine.status().finishing, true);
    assert.equal(store.meta('running'), 'false');
    assert(engine.slots.every((slot) => !slot.controller.signal.aborted));
    release[0](proposal([dep('Corde', 'rope')]));
    await tasks[0];
    assert.equal(engine.status().finishing, true);
    await engine.tick(engine.slots[0]);
    assert.equal(release.length, 2);
    release[1](proposal([dep('Corde', 'rope')]));
    await tasks[1];
    assert.equal(engine.status().finishing, false);
    assert.equal(engine.busy, false);
    for (const id of ids) assert.equal(store.node(id).status, 'done');
    assert(engine.slots.every((slot) => !slot.timer || slot.timer._destroyed));
    assert(store.snapshot().nodes.some((node) => node.status === 'pending'));
  } finally {
    await engine.close();
    store.close();
  }
});
test('le nombre de chercheurs est réglable en pause et conservé', async () => {
  const store = new Store(':memory:');
  const engine = new Engine(store);
  try {
    engine.setWorkerCount(2);
    assert.equal(engine.status().workers.length, 2);
    assert.equal(store.meta('workerCount'), '2');
    engine.running = true;
    assert.throws(() => engine.setWorkerCount(1), /pause/);
    engine.running = false;
    engine.setWorkerCount(1);
    assert.equal(engine.workerCount, 1);
  } finally {
    await engine.close();
    store.close();
  }
});
test('la limite de taille est contrôlée dans la transaction, même avec plusieurs producteurs', () => {
  const store = new Store(':memory:');
  try {
    const root = store.createGoal('Capacité limitée');
    assert.throws(
      () =>
        store.apply(root, proposal([dep('Nouveau composant')]), review, [], {
          workerId: 'chercheur-2',
          maxNodes: 1,
        }),
      /Limite de taille/,
    );
    assert.equal(store.snapshot().nodes.length, 1);
    assert.equal(
      store.db.prepare("SELECT count(*) n FROM proposals WHERE worker_id<>''").get().n,
      0,
    );
  } finally {
    store.close();
  }
});
