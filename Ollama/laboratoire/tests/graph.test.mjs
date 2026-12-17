import test from 'node:test';
import assert from 'node:assert/strict';
import { GraphView } from '../public/graph.js';
import { indexGraph } from '../public/data.js';

test('Tout voir conserve le cadrage complet aux mises à jour, puis respecte le zoom manuel', () => {
  const view = Object.create(GraphView.prototype);
  Object.assign(view, {
    canvas: { clientWidth: 1200, clientHeight: 600 },
    positions: [],
    camera: { x: 0, y: 0, scale: 1 },
    draw() {},
  });
  const snapshot = (count) => ({
    root: 'phone',
    nodes: Array.from({ length: count }, (_, i) => ({
      id: i ? `item-${i}` : 'phone',
      name: `Item ${i}`,
    })),
    edges: Array.from({ length: count - 1 }, (_, i) => ({
      parent: 'phone',
      child: `item-${i + 1}`,
    })),
  });
  for (const count of [3, 60]) {
    const data = snapshot(count);
    view.setData(data, indexGraph(data), 'phone');
    for (const n of view.positions) {
      assert(n.x * view.camera.scale + view.camera.x >= 0);
      assert(n.y * view.camera.scale + view.camera.y >= 0);
      assert((n.x + n.width) * view.camera.scale + view.camera.x <= view.canvas.clientWidth);
      assert((n.y + n.height) * view.camera.scale + view.camera.y <= view.canvas.clientHeight);
    }
  }
  view.zoom(2);
  const scale = view.camera.scale;
  const next = snapshot(80);
  view.setData(next, indexGraph(next), 'phone');
  assert.equal(view.camera.scale, scale);
  assert.equal(view.autoFit, false);
  view.fit();
  assert.equal(view.autoFit, true);
  assert(view.camera.scale < scale);
  const positions = view.positions;
  let draws = 0;
  view.draw = () => draws++;
  view.setData(next, indexGraph(next), 'phone');
  assert.equal(draws, 0, 'Une notification sans changement ne redessine pas le graphe.');
  assert.equal(view.positions, positions, 'La disposition est conservée.');
});

test('les déplacements multiples dans une frame ne provoquent qu’un seul dessin', () => {
  const previous = globalThis.requestAnimationFrame;
  let scheduled,
    count = 0;
  globalThis.requestAnimationFrame = (callback) => {
    scheduled = callback;
    return 1;
  };
  try {
    const view = Object.create(GraphView.prototype);
    view.drawNow = () => count++;
    view.draw();
    view.draw();
    view.draw();
    assert.equal(count, 0);
    scheduled();
    assert.equal(count, 1);
    view.draw();
    scheduled();
    assert.equal(count, 2);
  } finally {
    globalThis.requestAnimationFrame = previous;
  }
});

test('les objets sans rapport sont atténués et sélectionner l’objectif restaure leur opacité', () => {
  const view = Object.create(GraphView.prototype);
  Object.assign(view, { positions: [], camera: { x: 0, y: 0, scale: 1 }, draw() {}, fit() {} });
  const data = {
    root: 'phone',
    nodes: ['phone', 'antenna', 'wire', 'battery'].map((id) => ({ id, name: id })),
    edges: [
      { parent: 'phone', child: 'antenna' },
      { parent: 'antenna', child: 'wire' },
      { parent: 'phone', child: 'battery' },
    ],
  };
  const index = indexGraph(data);
  view.setData(data, index, 'antenna');
  for (const id of ['phone', 'antenna', 'wire']) assert.equal(view.nodeOpacity(id), 1);
  assert.equal(view.nodeOpacity('battery'), 0.16);
  view.setData(data, index, 'phone');
  for (const node of data.nodes) assert.equal(view.nodeOpacity(node.id), 1);
  view.setData(data, index, null);
  assert.equal(view.selected, null);
  for (const node of data.nodes) assert.equal(view.nodeOpacity(node.id), 1);
  const positions = view.positions;
  const births = new Map([
    ['phone', 0],
    ['antenna', 0.3],
    ['wire', 0.7],
    ['battery', 0.8],
  ]);
  view.setReplay({ births, progress: 0.5, duration: 30, reduced: true });
  assert.equal(view.nodeOpacity('antenna'), 1);
  assert.equal(view.nodeOpacity('wire'), 0);
  view.setReplay({ births, progress: 1, duration: 30, reduced: true });
  for (const node of data.nodes) assert.equal(view.nodeOpacity(node.id), 1);
  assert.equal(view.positions, positions, 'La relecture ne recalcule pas la disposition.');
  view.setReplay(null);
  assert.equal(view.nodeOpacity('wire'), 1);
});
