export function history(store, graph, now = Date.now()) {
  const ids = new Set(graph.nodes.map((node) => node.id));
  const hour = 3600000,
    end = Math.floor(now / hour) * hour,
    start = end - 23 * hour;
  const bins = Array.from({ length: 24 }, (_, i) => ({
    at: start + i * hour,
    created: 0,
    studies: 0,
    errors: 0,
    total: 0,
  }));
  let baseline = 0;
  for (const node of graph.nodes) {
    const at = Date.parse(node.created_at);
    if (at < start) baseline++;
    else if (at <= now) {
      const i = Math.min(23, Math.floor((at - start) / hour));
      if (i >= 0) bins[i].created++;
    }
  }
  const proposals = store.db
    .prepare('SELECT node,MIN(created_at) first_at,COUNT(*) revisions FROM proposals GROUP BY node')
    .all()
    .filter((row) => ids.has(row.node));
  for (const row of proposals) {
    const at = Date.parse(row.first_at);
    if (at >= start && at <= now) bins[Math.min(23, Math.floor((at - start) / hour))].studies++;
  }
  const events = store.db
    .prepare('SELECT * FROM events ORDER BY id DESC LIMIT 3000')
    .all()
    .filter((row) => row.node === null || ids.has(row.node));
  for (const event of events) {
    const at = Date.parse(event.created_at);
    if (event.level === 'error' && at >= start && at <= now)
      bins[Math.min(23, Math.floor((at - start) / hour))].errors++;
  }
  let total = baseline;
  for (const bin of bins) {
    total += bin.created;
    bin.total = total;
  }
  return {
    generated_at: new Date(now).toISOString(),
    bins,
    revisions: proposals.reduce((sum, row) => sum + row.revisions, 0),
    events: events.slice(0, 200),
    note: 'Objets actuellement liés, regroupés par date de création. Études : première proposition par objet. Erreurs : journal conservé, limité à 3 000 événements.',
  };
}
