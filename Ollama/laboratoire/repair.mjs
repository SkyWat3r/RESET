import { backup } from 'node:sqlite';
import { referenceMatches } from './store.mjs';

export async function repairReferences(store) {
  if (store.meta('reference-resolution-v2')) return;
  const records = store.db
    .prepare(
      `SELECT p.* FROM proposals p JOIN (SELECT node,MAX(id) latest FROM proposals GROUP BY node) x ON p.id=x.latest`,
    )
    .all();
  const suspects = records.filter((record) => {
    if (store.node(record.node)?.status !== 'done') return false;
    return JSON.parse(record.data).dependencies.some(
      (dep) => dep.existing_id && !referenceMatches(dep.name, store.node(dep.existing_id)),
    );
  });
  const failures = store.db
    .prepare(
      "SELECT id FROM nodes WHERE status='blocked' AND (last_error LIKE 'Cycle de dépendances%' OR last_error LIKE 'Référence inconnue%')",
    )
    .all();
  let saved = null;
  if ((suspects.length || failures.length) && store.path !== ':memory:') {
    saved = `${store.path}.avant-correction-${Date.now()}.sqlite`;
    await backup(store.db, saved);
  }
  let repaired = 0;
  for (const record of suspects) {
    const detail = store.detail(record.node);
    try {
      store.apply(record.node, JSON.parse(record.data), JSON.parse(record.review), detail.sources);
      repaired++;
    } catch (error) {
      // Les propositions originales et la sauvegarde restent disponibles.
      // Retirer les anciennes associations douteuses et demander une nouvelle étude.
      store.db.prepare('DELETE FROM edges WHERE parent=?').run(record.node);
      store.db
        .prepare(
          "UPDATE nodes SET status='pending',attempts=0,next_attempt=0,last_error=? WHERE id=?",
        )
        .run(`Réétude après correction des références : ${error.message}`, record.node);
    }
  }
  for (const failure of failures)
    store.db
      .prepare("UPDATE nodes SET status='pending',attempts=0,next_attempt=0 WHERE id=?")
      .run(failure.id);
  store.setMeta('reference-resolution-v2', '1');
  if (suspects.length || failures.length)
    store.event(
      `Correction des références : ${repaired} propositions réassociées par leur nom, ${failures.length} branches remises en attente. Sauvegarde : ${saved || 'base de test'}.`,
      'warning',
    );
}
