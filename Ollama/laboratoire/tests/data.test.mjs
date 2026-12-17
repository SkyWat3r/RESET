import test from 'node:test';
import assert from 'node:assert/strict';
import {
  summarize,
  visibleGraph,
  indexGraph,
  pathTo,
  layeredLayout,
  matches,
  kindStyles,
  statusStyles,
  displayLinks,
  selectionFocus,
  discoveryTimeline,
} from '../public/data.js';
import { history } from '../analytics.mjs';
import { Store } from '../store.mjs';
test('les libellés et noms des cartes canvas gardent un contraste AA sur chaque couleur', () => {
  const luminance = (hex) =>
    hex
      .slice(1)
      .match(/../g)
      .map((value) => parseInt(value, 16) / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
      .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => {
    const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  for (const [kind, style] of Object.entries({ ...kindStyles, ...statusStyles })) {
    assert(contrast(style.accent, style.header) >= 4.5, `Catégorie ${kind}`);
    assert(contrast('#f4f6ff', style.fill) >= 4.5, `Nom ${kind}`);
  }
});
const node = (id, status = 'pending', kind = 'component') => ({
  id,
  name: id,
  status,
  kind,
  evidence: 'hypothese',
  last_error: '',
});
const graph = {
  root: 'phone',
  nodes: [
    node('phone', 'done', 'goal'),
    node('battery', 'done'),
    node('motor', 'blocked', 'machine'),
    node('copper', 'raw', 'resource'),
    node('wire'),
    node('power', 'processing', 'energy'),
  ],
  edges: [
    { parent: 'phone', child: 'battery', relation: 'ingredient' },
    { parent: 'phone', child: 'motor', relation: 'machine' },
    { parent: 'battery', child: 'wire', relation: 'ingredient' },
    { parent: 'wire', child: 'copper', relation: 'ingredient' },
    { parent: 'motor', child: 'power', relation: 'energy' },
    { parent: 'power', child: 'copper', relation: 'ingredient' },
  ],
};
test('liens allégés : environ un sur douze, sans perdre les besoins/usages de la sélection ni son chemin', () => {
  const nodes = Array.from({ length: 240 }, (_, i) => node(`item-${i}`));
  const edges = nodes.slice(1).map((n, i) => ({ parent: `item-${i}`, child: n.id }));
  const index = indexGraph({ root: 'item-0', nodes, edges });
  const light = displayLinks(edges, 'item-0', index);
  assert(light.length <= Math.ceil(edges.length / 12) + 1);
  assert(light.includes(edges[0]));
  const selected = displayLinks(edges, 'item-15', index, 'selection');
  assert(selected.includes(edges[14]) && selected.includes(edges[15]));
  for (const edge of edges.slice(0, 15)) assert(selected.includes(edge));
  assert.equal(displayLinks(edges, 'item-0', index, 'all'), edges);
  assert.deepEqual(displayLinks(edges, 'item-0', index), light);
});
test('focus de sélection : ascendants et besoins conservés sans éclairer les branches voisines', () => {
  const index = indexGraph(graph);
  const focused = selectionFocus(index, 'wire', graph.root);
  assert.deepEqual([...focused].sort(), ['battery', 'copper', 'phone', 'wire']);
  assert(!focused.has('motor') && !focused.has('power'));
  assert.equal(selectionFocus(index, graph.root, graph.root), null);
  assert.equal(selectionFocus(index, 'absent', graph.root), null);
});
test('la relecture suit les rencontres et ne montre pas les ressources préchargées au départ', () => {
  const date = (seconds) => new Date(1700000000000 + seconds * 1000).toISOString();
  const timeline = discoveryTimeline({
    root: 'phone',
    nodes: [
      { id: 'later', created_at: date(30) },
      { id: 'raw', created_at: date(-100) },
      { id: 'battery', created_at: date(10) },
      { id: 'phone', created_at: date(0) },
      { id: 'screen', created_at: date(10) },
    ],
    edges: [
      { parent: 'phone', child: 'battery' },
      { parent: 'phone', child: 'screen' },
      { parent: 'phone', child: 'later' },
      { parent: 'later', child: 'raw' },
    ],
  });
  assert.equal(timeline.total, 5);
  assert.deepEqual(
    timeline.groups.map((g) => g.nodes.map((n) => n.id)),
    [['phone'], ['battery', 'screen'], ['later', 'raw']],
  );
  assert.equal(timeline.births.get('phone'), 0);
  assert.equal(timeline.births.get('battery'), timeline.births.get('screen'));
  assert(timeline.births.get('later') > timeline.births.get('battery'));
  assert(timeline.groups.at(-1).progress < 1);
  assert.equal(discoveryTimeline({ root: null, nodes: [] }).groups.length, 0);
});
test('une recette préexistante et ses ressources apparaissent à la première proposition acceptée qui les utilise', () => {
  const date = (s) => new Date(1700000000000 + s * 1000).toISOString();
  const graph = {
    root: 'phone',
    nodes: [
      { id: 'phone', name: 'Téléphone', created_at: date(0) },
      { id: 'machine', name: 'Machine', created_at: date(10) },
      { id: 'recipe', name: 'Recette', created_at: date(-100) },
      { id: 'wood', name: 'Bois brut', created_at: date(-100) },
    ],
    edges: [
      { parent: 'phone', child: 'machine' },
      { parent: 'machine', child: 'recipe' },
      { parent: 'recipe', child: 'wood' },
    ],
  };
  const proposal = (at, verdict = 'plausible') => ({
    node: 'machine',
    created_at: date(at),
    data: JSON.stringify({ dependencies: [{ name: 'Recette', existing_id: 'recipe' }] }),
    review: JSON.stringify({ verdict }),
  });
  const timeline = discoveryTimeline(graph, [proposal(80), proposal(5, 'rejeter'), proposal(40)]);
  assert.deepEqual(
    timeline.groups[0].nodes.map((n) => n.id),
    ['phone'],
  );
  assert.equal(
    timeline.groups.find((g) => g.nodes.some((n) => n.id === 'recipe')).at,
    Date.parse(date(40)),
  );
  assert.equal(timeline.births.get('wood'), timeline.births.get('recipe'));
});
test('les statistiques mesurent la file connue, séparent les états et comptent les types', () => {
  const stats = summarize(graph);
  assert.equal(stats.total, 6);
  assert.equal(stats.treated, 3);
  assert.equal(stats.coverage, 50);
  assert.equal(stats.counts.processing, 1);
  assert.equal(stats.counts.blocked, 1);
  assert.equal(stats.machines, 1);
  assert.equal(stats.depth, 3);
  assert.equal(stats.natural, 1);
  assert.equal(summarize({ root: null, nodes: [], edges: [] }).coverage, 0);
});
test('vue progressive, repli des branches et chemin vers un objet partagé', () => {
  assert.deepEqual(
    visibleGraph(graph, { depth: 1 }).nodes.map((n) => n.id),
    ['phone', 'battery', 'motor'],
  );
  const branch = visibleGraph(graph, { mode: 'branch', selected: 'wire', depth: 1 });
  assert(branch.nodes.some((n) => n.id === 'phone'));
  assert(branch.nodes.some((n) => n.id === 'copper'));
  assert(!branch.nodes.some((n) => n.id === 'motor'));
  assert.equal(
    visibleGraph(graph, { mode: 'all', collapsed: new Set(['battery', 'motor']) }).nodes.length,
    3,
  );
  assert.deepEqual(pathTo(indexGraph(graph), 'wire'), ['phone', 'battery', 'wire']);
});
test('les filtres gardent les ascendants comme repères et trouvent les objets hors de la vue courante', () => {
  const filtered = visibleGraph(graph, { depth: 1, filters: { query: 'copper' } });
  assert.equal(filtered.hits.size, 1);
  assert(filtered.nodes.some((n) => n.id === 'copper'));
  assert(filtered.nodes.some((n) => n.id === 'phone'));
  assert(matches({ ...node('Métal'), name: 'Électricité' }, { query: 'electricite' }));
  assert(!matches(node('A'), { pinnedOnly: true, pins: [] }));
});
test('les liens vont vers la droite, sans superposition de nœuds dans une colonne', () => {
  const positions = layeredLayout(graph),
    byId = new Map(positions.map((n) => [n.id, n]));
  for (const edge of graph.edges) assert(byId.get(edge.child).x > byId.get(edge.parent).x);
  for (const a of positions)
    for (const b of positions)
      if (a.id !== b.id && a.x === b.x) assert(Math.abs(a.y - b.y) >= a.height);
});
test('les besoins directs restent au premier niveau même si une autre branche les réutilise', () => {
  const shared = {
    root: 'phone',
    nodes: ['phone', 'os', 'software', 'battery', 'screen'].map((id) => node(id)),
    edges: [
      { parent: 'phone', child: 'os' },
      { parent: 'phone', child: 'battery' },
      { parent: 'phone', child: 'screen' },
      { parent: 'os', child: 'software' },
      { parent: 'software', child: 'battery' },
      { parent: 'battery', child: 'screen' },
    ],
  };
  const positions = layeredLayout(visibleGraph(shared, { mode: 'all' }));
  assert.equal(positions.length, shared.nodes.length);
  for (const id of ['os', 'battery', 'screen'])
    assert.equal(positions.find((n) => n.id === id).level, 1);
  for (const a of positions)
    for (const b of positions)
      if (a.id !== b.id && a.x === b.x) assert(Math.abs(a.y - b.y) >= a.height);
});
test('historique : pas de fausses études lors des révisions, données limitées au graphe actuel', () => {
  const store = new Store(':memory:');
  try {
    const root = store.createGoal('Objectif historique'),
      now = Date.now(),
      at = new Date(now - 1000).toISOString();
    store.db.prepare('UPDATE nodes SET created_at=? WHERE id=?').run(at, root);
    const proposal = {
        summary: 'Test',
        process: 'Assemblage',
        boundary: 'decomposer',
        dependencies: [],
        uncertainties: [],
      },
      review = { verdict: 'plausible', comment: 'Test', missing: [], evidence: [] };
    for (let i = 0; i < 2; i++)
      store.db
        .prepare('INSERT INTO proposals(node,data,review,created_at) VALUES(?,?,?,?)')
        .run(root, JSON.stringify(proposal), JSON.stringify(review), at);
    const other = store.ensure('Objet hors du graphe');
    store.db
      .prepare('INSERT INTO proposals(node,data,review,created_at) VALUES(?,?,?,?)')
      .run(other.id, JSON.stringify(proposal), JSON.stringify(review), at);
    store.event('Erreur de test', 'error', root);
    const data = history(store, store.snapshot(), now + 100);
    assert.equal(data.revisions, 2);
    assert.equal(
      data.bins.reduce((s, b) => s + b.studies, 0),
      1,
    );
    assert.equal(data.bins.at(-1).total, 1);
    assert.equal(
      data.bins.reduce((s, b) => s + b.errors, 0),
      1,
    );
  } finally {
    store.close();
  }
});
