export const kindStyles = {
  goal: { accent: '#ffe4a3', fill: '#493b21', header: '#5c4827', border: '#c4a467' },
  resource: { accent: '#9af0b1', fill: '#17462e', header: '#205b3b', border: '#51c385' },
  material: { accent: '#acd7ff', fill: '#1b3d65', header: '#285582', border: '#62a9ed' },
  component: { accent: '#8ff0ed', fill: '#13454e', header: '#1b5962', border: '#43c8ce' },
  machine: { accent: '#ffd0a3', fill: '#623619', header: '#774421', border: '#f6a45b' },
  tool: { accent: '#ffe0a5', fill: '#51401c', header: '#654c22', border: '#deb559' },
  energy: { accent: '#fff0a1', fill: '#514819', header: '#635822', border: '#e4cd4e' },
  knowledge: { accent: '#e5ccff', fill: '#46305f', header: '#583c77', border: '#b48af0' },
};
export const statusStyles = {
  pending: { accent: '#c3d7f1', fill: '#28384e', header: '#354a65', border: '#7b9abd' },
  processing: { accent: '#a3f3ff', fill: '#124854', header: '#185d6c', border: '#51d4eb' },
  done: { accent: '#a7f1c5', fill: '#1b4934', header: '#255b42', border: '#60d59a' },
  blocked: { accent: '#ffd0c1', fill: '#613327', header: '#784332', border: '#f09b7e' },
  raw: { accent: '#e1edb0', fill: '#3b4927', header: '#4d5c33', border: '#afc76c' },
  catalogue: { accent: '#e1edb0', fill: '#3b4927', header: '#4d5c33', border: '#afc76c' },
};
export const kindNames = {
  goal: 'Objectif',
  resource: 'Ressource',
  material: 'Matériau',
  component: 'Composant',
  tool: 'Outil',
  machine: 'Machine',
  energy: 'Énergie',
  knowledge: 'Savoir / service',
};
export const stateNames = {
  pending: 'À étudier',
  processing: 'En cours',
  done: 'Étudié par l’IA',
  blocked: 'À revoir',
  raw: 'Base naturelle',
  catalogue: 'Recette V1',
};
export const relationNames = {
  ingredient: 'Ingrédient',
  machine: 'Machine / outil',
  energy: 'Énergie',
  knowledge: 'Savoir / service',
};
export const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
export const completed = (node) => ['done', 'raw', 'catalogue'].includes(node.status);
export function indexGraph(graph) {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const children = new Map(graph.nodes.map((node) => [node.id, []]));
  const parents = new Map(graph.nodes.map((node) => [node.id, []]));
  for (const edge of graph.edges) {
    children.get(edge.parent)?.push(edge);
    parents.get(edge.child)?.push(edge);
  }
  const depths = new Map([[graph.root, 0]]),
    previous = new Map(),
    queue = [graph.root];
  for (let i = 0; i < queue.length; i++)
    for (const edge of children.get(queue[i]) || []) {
      if (!depths.has(edge.child)) {
        depths.set(edge.child, depths.get(queue[i]) + 1);
        previous.set(edge.child, queue[i]);
        queue.push(edge.child);
      }
    }
  return { byId, children, parents, depths, previous };
}
export function pathTo(index, id) {
  const path = [],
    seen = new Set();
  while (id && !seen.has(id)) {
    seen.add(id);
    path.unshift(id);
    id = index.previous.get(id);
  }
  return path;
}
export function errorCategory(message) {
  if (/cycle|elle-même/i.test(message)) return 'Dépendances circulaires';
  if (/limite de taille|profondeur atteinte/i.test(message)) return 'Limites atteintes';
  if (/référence|identifiant/i.test(message)) return 'Références à revoir';
  if (/Ollama|HTTP|timeout|abort|fetch/i.test(message)) return 'Service ou connexion';
  if (/JSON|tronquée|quantité|décomposition vide|classée à tort|format/i.test(message))
    return 'Réponse du modèle';
  return 'Relecture / autre';
}
export function summarize(graph) {
  const counts = { pending: 0, processing: 0, done: 0, blocked: 0, raw: 0, catalogue: 0 },
    types = {},
    reasons = {};
  let cited = 0;
  for (const node of graph.nodes) {
    counts[node.status] = (counts[node.status] || 0) + 1;
    types[node.kind] = (types[node.kind] || 0) + 1;
    if (node.evidence === 'documente') cited++;
    if (node.status === 'blocked') {
      const reason = errorCategory(node.last_error);
      reasons[reason] = (reasons[reason] || 0) + 1;
    }
  }
  const total = graph.nodes.length,
    treated = counts.done + counts.raw + counts.catalogue,
    index = indexGraph(graph);
  // Plus long chemin dans le DAG, distinct de la distance minimale utilisée par la file.
  const incoming = new Map(graph.nodes.map((node) => [node.id, index.parents.get(node.id).length])),
    levels = new Map(graph.nodes.map((node) => [node.id, 0]));
  const queue = graph.nodes.filter((node) => incoming.get(node.id) === 0).map((node) => node.id);
  for (let i = 0; i < queue.length; i++)
    for (const edge of index.children.get(queue[i]) || []) {
      levels.set(
        edge.child,
        Math.max(levels.get(edge.child) || 0, (levels.get(queue[i]) || 0) + 1),
      );
      incoming.set(edge.child, incoming.get(edge.child) - 1);
      if (incoming.get(edge.child) === 0) queue.push(edge.child);
    }
  return {
    total,
    links: graph.edges.length,
    counts,
    types,
    reasons,
    treated,
    cited,
    coverage: total ? (treated / total) * 100 : 0,
    depth: Math.max(0, ...levels.values()),
    leaves: graph.nodes.filter((node) => !index.children.get(node.id).length).length,
    machines: (types.machine || 0) + (types.tool || 0),
    natural: counts.raw,
  };
}
export function matches(
  node,
  {
    query = '',
    status = 'all',
    kind = 'all',
    evidence = 'all',
    pinnedOnly = false,
    pins = [],
  } = {},
) {
  return (
    normalize(node.name).includes(normalize(query)) &&
    (status === 'all' ||
      (status === 'treated'
        ? completed(node)
        : status === 'base'
          ? ['raw', 'catalogue'].includes(node.status)
          : node.status === status)) &&
    (kind === 'all' || node.kind === kind) &&
    (evidence === 'all' || node.evidence === evidence) &&
    (!pinnedOnly || pins.includes(node.id))
  );
}
export function visibleGraph(
  graph,
  { mode = 'overview', selected = graph.root, depth = 2, collapsed = new Set(), filters = {} } = {},
) {
  const index = indexGraph(graph),
    included = new Set(),
    addPath = (id) => pathTo(index, id).forEach((id) => included.add(id));
  const start = mode === 'branch' || mode === 'neighbors' ? selected : graph.root;
  const max = mode === 'all' ? Infinity : mode === 'neighbors' ? 1 : depth;
  const queue = [[start, 0]];
  included.add(start);
  for (let i = 0; i < queue.length; i++) {
    const [id, level] = queue[i];
    if (level >= max || collapsed.has(id)) continue;
    for (const edge of index.children.get(id) || []) {
      if (!included.has(edge.child)) {
        included.add(edge.child);
        queue.push([edge.child, level + 1]);
      }
    }
  }
  addPath(start);
  if (mode === 'neighbors')
    for (const edge of index.parents.get(start) || []) {
      included.add(edge.parent);
      addPath(edge.parent);
    }
  const filtering =
    !!filters.query ||
    ['status', 'kind', 'evidence'].some((key) => filters[key] && filters[key] !== 'all') ||
    filters.pinnedOnly;
  const hits = new Set(graph.nodes.filter((node) => matches(node, filters)).map((node) => node.id));
  if (filtering) {
    included.clear();
    included.add(graph.root);
    for (const id of hits) addPath(id);
  }
  const nodes = graph.nodes.filter((node) => included.has(node.id)),
    ids = new Set(nodes.map((node) => node.id));
  return {
    nodes,
    edges: graph.edges.filter((edge) => ids.has(edge.parent) && ids.has(edge.child)),
    root: graph.root,
    hits: filtering ? hits : null,
    index,
  };
}
// Réduction visuelle uniquement : toutes les relations restent dans la base/fiches.
export function discoveryTimeline(graph, proposals = []) {
  const start = Date.parse(graph.nodes.find((n) => n.id === graph.root)?.created_at) || 0;
  const index = indexGraph({ ...graph, edges: graph.edges || [] });
  const encounters = new Map();
  for (const proposal of proposals) {
    if (!index.byId.has(proposal.node)) continue;
    const at = Date.parse(proposal.created_at);
    if (!Number.isFinite(at)) continue;
    let data, review;
    try {
      data = typeof proposal.data === 'string' ? JSON.parse(proposal.data) : proposal.data;
      review = typeof proposal.review === 'string' ? JSON.parse(proposal.review) : proposal.review;
    } catch {
      continue;
    }
    if (review?.verdict === 'rejeter' || !Array.isArray(data?.dependencies)) continue;
    for (const edge of index.children.get(proposal.node) || []) {
      const child = index.byId.get(edge.child);
      const name = normalize(child.name);
      const found = data.dependencies.some(
        (dep) =>
          typeof dep.name === 'string' &&
          (normalize(dep.name) === name ||
            (dep.existing_id === child.id &&
              normalize(dep.name).split('(')[0].trim() === name.split('(')[0].trim())),
      );
      if (!found) continue;
      const key = JSON.stringify([edge.parent, edge.child]);
      encounters.set(key, Math.min(encounters.get(key) ?? Infinity, at));
    }
  }
  // Première arrivée dans cet objectif, plutôt que création préalable en catalogue.
  const arrivals = new Map([[graph.root, start]]),
    queue = [graph.root];
  for (let i = 0; i < queue.length; i++) {
    const parent = index.byId.get(queue[i]);
    if (!parent) continue;
    for (const edge of index.children.get(parent.id) || []) {
      const child = index.byId.get(edge.child);
      const encountered = encounters.get(JSON.stringify([edge.parent, edge.child]));
      const at = Math.max(
        arrivals.get(parent.id),
        encountered ?? (Date.parse(parent.created_at) || start),
        Date.parse(child.created_at) || start,
      );
      if (at >= (arrivals.get(child.id) ?? Infinity)) continue;
      arrivals.set(child.id, at);
      queue.push(child.id);
    }
  }
  const ordered = graph.nodes
    .map((node, order) => ({
      node,
      order,
      at: Math.max(start, arrivals.get(node.id) ?? (Date.parse(node.created_at) || start)),
    }))
    .sort(
      (a, b) =>
        a.at - b.at ||
        Number(b.node.id === graph.root) - Number(a.node.id === graph.root) ||
        a.order - b.order,
    );
  const groups = [];
  for (const entry of ordered) {
    if (groups.at(-1)?.at !== entry.at) groups.push({ at: entry.at, nodes: [] });
    groups.at(-1).nodes.push(entry.node);
  }
  const weight = groups.reduce((sum, group) => sum + 1 + Math.sqrt(group.nodes.length), 0);
  let elapsed = 0;
  const births = new Map();
  for (const group of groups) {
    group.progress = elapsed / Math.max(1, weight);
    for (const node of group.nodes) births.set(node.id, group.progress);
    elapsed += 1 + Math.sqrt(group.nodes.length);
  }
  return { groups, births, total: ordered.length };
}
export function selectionFocus(index, selected, root) {
  if (!selected || selected === root || !index.byId.has(selected)) return null;
  const related = new Set([selected]);
  // Parcours séparés : ne pas redescendre dans les autres branches via un ancêtre.
  for (const [relations, target] of [
    [index.children, 'child'],
    [index.parents, 'parent'],
  ]) {
    const visited = new Set([selected]),
      queue = [selected];
    for (let i = 0; i < queue.length; i++)
      for (const edge of relations.get(queue[i]) || []) {
        const id = edge[target];
        if (visited.has(id)) continue;
        visited.add(id);
        related.add(id);
        queue.push(id);
      }
  }
  return related;
}
export function displayLinks(edges, selected, index, mode = 'light') {
  if (mode === 'all') return edges;
  const path = new Set();
  let child = selected;
  const seen = new Set();
  while (child && !seen.has(child)) {
    seen.add(child);
    const parent = index.previous.get(child);
    if (!parent) break;
    path.add(JSON.stringify([parent, child]));
    child = parent;
  }
  const stride = edges.length > 120 ? 12 : 1;
  return edges.filter(
    (edge, i) =>
      edge.parent === selected ||
      edge.child === selected ||
      path.has(JSON.stringify([edge.parent, edge.child])) ||
      (mode !== 'selection' && i % stride === 0),
  );
}
export function layeredLayout(graph) {
  const index = indexGraph(graph),
    incoming = new Map(graph.nodes.map((node) => [node.id, index.parents.get(node.id).length]));
  const levels = new Map(graph.nodes.map((node) => [node.id, 0])),
    queue = graph.nodes.filter((node) => !incoming.get(node.id)).map((node) => node.id);
  for (let i = 0; i < queue.length; i++)
    for (const edge of index.children.get(queue[i]) || []) {
      levels.set(
        edge.child,
        Math.max(levels.get(edge.child) || 0, (levels.get(queue[i]) || 0) + 1),
      );
      incoming.set(edge.child, incoming.get(edge.child) - 1);
      if (!incoming.get(edge.child)) queue.push(edge.child);
    }
  // Les objets partagés restent près de leur usage le plus direct : une longue
  // chaîne du logiciel ne doit pas repousser l'écran et la batterie au niveau 15.
  const distances = new Map();
  const reachable = index.byId.has(graph.root) ? [graph.root] : [];
  if (reachable.length) distances.set(graph.root, 0);
  for (let i = 0; i < reachable.length; i++)
    for (const edge of index.children.get(reachable[i]) || []) {
      if (distances.has(edge.child)) continue;
      distances.set(edge.child, distances.get(reachable[i]) + 1);
      reachable.push(edge.child);
    }
  for (const [id, distance] of distances) levels.set(id, distance);
  const columns = new Map();
  for (const node of graph.nodes) {
    const level = levels.get(node.id) || 0;
    if (!columns.has(level)) columns.set(level, []);
    columns.get(level).push(node);
  }
  const ordered = [...columns].sort((a, b) => a[0] - b[0]),
    ranks = new Map();
  for (let pass = 0; pass < 3; pass++)
    for (const [, nodes] of pass % 2 ? [...ordered].reverse() : ordered) {
      const score = (node) => {
        const related = (pass % 2 ? index.children : index.parents).get(node.id) || [];
        const values = related
          .map((edge) => ranks.get(pass % 2 ? edge.child : edge.parent))
          .filter((value) => value !== undefined);
        return values.length
          ? values.reduce((a, b) => a + b, 0) / values.length
          : ranks.get(node.id) || 0;
      };
      nodes.sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name, 'fr'));
      nodes.forEach((node, i) => ranks.set(node.id, i));
    }
  const height = Math.max(1, ...ordered.map(([, nodes]) => nodes.length)) * 112;
  return ordered.flatMap(([level, nodes]) =>
    nodes.map((node, i) => ({
      ...node,
      x: level * 354,
      y: (height - nodes.length * 112) / 2 + i * 112,
      width: 268,
      height: 86,
      level,
    })),
  );
}
