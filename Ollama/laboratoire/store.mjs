import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';

export const normalize = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const stamp = () => new Date().toISOString();
const baseName = (value) => normalize(String(value).replace(/\([^)]*\)/g, ' '));
export const referenceMatches = (name, existing) =>
  !!existing &&
  (normalize(name) === existing.normalized ||
    (baseName(name).length >= 4 && baseName(name) === baseName(existing.name)));
export const defaultDatabase = () =>
  join(
    process.env.LOCALAPPDATA || join(homedir(), '.local', 'share'),
    'RESET',
    'laboratoire',
    'recherche.sqlite',
  );

export class Store {
  constructor(path = defaultDatabase()) {
    this.path = path;
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS nodes(
        id TEXT PRIMARY KEY,name TEXT NOT NULL,normalized TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',summary TEXT NOT NULL DEFAULT '',process TEXT NOT NULL DEFAULT '',
        review TEXT NOT NULL DEFAULT '',evidence TEXT NOT NULL DEFAULT 'hypothese',attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt INTEGER NOT NULL DEFAULT 0,last_error TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS edges(parent TEXT REFERENCES nodes(id),child TEXT REFERENCES nodes(id),relation TEXT NOT NULL,
        quantity REAL,unit TEXT,note TEXT NOT NULL DEFAULT '',PRIMARY KEY(parent,child,relation),CHECK(parent<>child));
      CREATE TABLE IF NOT EXISTS sources(id TEXT PRIMARY KEY,url TEXT UNIQUE NOT NULL,title TEXT NOT NULL,excerpt TEXT NOT NULL,
        query TEXT NOT NULL,fetched_at TEXT NOT NULL,license TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS node_sources(node TEXT REFERENCES nodes(id),source TEXT REFERENCES sources(id),PRIMARY KEY(node,source));
      CREATE TABLE IF NOT EXISTS research_cache(query TEXT PRIMARY KEY,ids TEXT NOT NULL,fetched_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS proposals(id INTEGER PRIMARY KEY,node TEXT REFERENCES nodes(id),data TEXT NOT NULL,review TEXT NOT NULL,created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,level TEXT NOT NULL,message TEXT NOT NULL,node TEXT,created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS goals(id INTEGER PRIMARY KEY,root TEXT REFERENCES nodes(id),name TEXT NOT NULL,created_at TEXT NOT NULL);`);
    if (
      !this.db
        .prepare('PRAGMA table_info(proposals)')
        .all()
        .some((column) => column.name === 'worker_id')
    )
      this.db.exec("ALTER TABLE proposals ADD COLUMN worker_id TEXT NOT NULL DEFAULT ''");
    this.db
      .prepare(
        "UPDATE nodes SET status='pending',last_error='Reprise après interruption' WHERE status='processing'",
      )
      .run();
    this.seed();
  }
  meta(key, fallback = null) {
    return this.db.prepare('SELECT value FROM meta WHERE key=?').get(key)?.value ?? fallback;
  }
  setMeta(key, value) {
    this.db
      .prepare('INSERT INTO meta VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .run(key, String(value));
  }
  event(message, level = 'info', node = null) {
    this.db
      .prepare('INSERT INTO events(level,message,node,created_at) VALUES(?,?,?,?)')
      .run(level, message, node, stamp());
    this.db.exec('DELETE FROM events WHERE id < (SELECT COALESCE(MAX(id),0)-3000 FROM events)');
  }
  ensure(name, kind = 'component', id = null, status = 'pending') {
    const normalized = normalize(name);
    if (!normalized || normalized.length > 180) throw Error('Nom de composant invalide.');
    const existing = this.db.prepare('SELECT * FROM nodes WHERE normalized=?').get(normalized);
    if (existing) return existing;
    const nodeId =
      id ||
      `lab-${normalized.replaceAll(' ', '-').slice(0, 65)}-${createHash('sha256').update(normalized).digest('hex').slice(0, 8)}`;
    this.db
      .prepare(
        'INSERT INTO nodes(id,name,normalized,kind,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
      )
      .run(nodeId, name, normalized, kind, status, stamp(), stamp());
    return this.node(nodeId);
  }
  node(id) {
    return this.db.prepare('SELECT * FROM nodes WHERE id=?').get(id);
  }
  resolveDependency(dep) {
    const byName = this.db
      .prepare('SELECT * FROM nodes WHERE normalized=?')
      .get(normalize(dep.name));
    if (byName) return byName;
    const byId = dep.existing_id ? this.node(dep.existing_id) : null;
    // Un identifiant proposé par l'IA ne vaut pas preuve d'identité.
    // Ne jamais raccorder « réservoir d'encre » au boîtier d'un téléphone.
    if (referenceMatches(dep.name, byId)) return byId;
    return this.ensure(dep.name, dep.kind);
  }
  seed() {
    if (this.meta('seeded')) return;
    const resources = JSON.parse(
      readFileSync(new URL('../../src/data/exploration.json', import.meta.url), 'utf8'),
    ).resources;
    const catalog = JSON.parse(
      readFileSync(new URL('../../src/data/catalog.json', import.meta.url), 'utf8'),
    );
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const resource of resources) {
        const node = this.ensure(resource.name, 'resource', resource.id, 'raw');
        this.db
          .prepare("UPDATE nodes SET evidence='catalogue',summary=? WHERE id=?")
          .run(
            'Ressource brute du catalogue RESET. Son extraction industrielle n’est pas modélisée.',
            node.id,
          );
      }
      for (const recipe of catalog.recipes) {
        const output = catalog.items.find((item) => item.id === recipe.outputs[0].itemId);
        this.ensure(
          output.name,
          output.category === 'Installation'
            ? 'machine'
            : output.category === 'Outil'
              ? 'tool'
              : 'material',
          output.id,
          'catalogue',
        );
      }
      for (const recipe of catalog.recipes) {
        const id = recipe.outputs[0].itemId;
        this.db
          .prepare("UPDATE nodes SET evidence='catalogue',summary=?,process=? WHERE id=?")
          .run('Recette V1 provisoire importée, sans validation scientifique.', recipe.process, id);
        for (const input of recipe.inputs) {
          const item = catalog.items.find((item) => item.id === input.itemId);
          this.addEdge(
            id,
            input.itemId,
            'ingredient',
            input.quantity,
            item.displayUnit?.singular || 'pièce',
          );
        }
        for (const requirement of recipe.requiredWorldRecipeIds || []) {
          const parentRecipe = catalog.recipes.find((recipe) => recipe.id === requirement);
          this.addEdge(
            id,
            parentRecipe.outputs[0].itemId,
            'machine',
            null,
            null,
            'Prérequis mondial du catalogue, installation à confirmer.',
          );
        }
      }
      this.setMeta('seeded', '1');
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  addEdge(parent, child, relation, quantity = null, unit = null, note = '') {
    if (parent === child) throw Error('Une recette ne peut pas dépendre d’elle-même.');
    const cycle = this.db
      .prepare(
        `WITH RECURSIVE chain(id) AS (SELECT ? UNION SELECT edges.child FROM edges JOIN chain ON edges.parent=chain.id) SELECT 1 FROM chain WHERE id=?`,
      )
      .get(child, parent);
    if (cycle)
      throw Error(
        `Cycle de dépendances refusé : ${this.node(parent)?.name} → ${this.node(child)?.name}. Une voie de démarrage distincte est nécessaire.`,
      );
    this.db
      .prepare(
        'INSERT INTO edges VALUES(?,?,?,?,?,?) ON CONFLICT(parent,child,relation) DO UPDATE SET quantity=excluded.quantity,unit=excluded.unit,note=excluded.note',
      )
      .run(parent, child, relation, quantity, unit, note);
  }
  createGoal(name) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const root = this.ensure(name, 'goal');
      this.db
        .prepare('INSERT INTO goals(root,name,created_at) VALUES(?,?,?)')
        .run(root.id, name, stamp());
      this.setMeta('root', root.id);
      this.setMeta('goal', name);
      this.event(`Objectif : ${name}`, 'info', root.id);
      this.db.exec('COMMIT');
      return root.id;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  reachable() {
    const root = this.meta('root');
    if (!root) return [];
    return this.db
      .prepare(
        `WITH RECURSIVE chain(id) AS (SELECT ? UNION SELECT edges.child FROM edges JOIN chain ON edges.parent=chain.id) SELECT nodes.* FROM nodes JOIN chain ON nodes.id=chain.id`,
      )
      .all(root);
  }
  snapshot() {
    const nodes = this.reachable();
    const ids = new Set(nodes.map((node) => node.id));
    return {
      goal: this.meta('goal', ''),
      root: this.meta('root'),
      nodes,
      edges: this.db
        .prepare('SELECT * FROM edges')
        .all()
        .filter((edge) => ids.has(edge.parent) && ids.has(edge.child)),
      events: this.db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 40').all(),
      goals: this.db.prepare('SELECT * FROM goals ORDER BY id DESC LIMIT 20').all(),
      proposals: this.db.prepare('SELECT count(*) count FROM proposals').get().count,
    };
  }
  detail(id) {
    const node = this.node(id);
    if (!node) return null;
    return {
      ...node,
      sources: this.db
        .prepare(
          'SELECT sources.* FROM sources JOIN node_sources ON node_sources.source=sources.id WHERE node_sources.node=?',
        )
        .all(id),
      proposals: this.db
        .prepare('SELECT * FROM proposals WHERE node=? ORDER BY id DESC LIMIT 3')
        .all(id),
    };
  }
  saveSource(source) {
    const id = createHash('sha256').update(source.url).digest('hex').slice(0, 20);
    this.db
      .prepare(
        'INSERT INTO sources VALUES(?,?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET excerpt=excluded.excerpt,fetched_at=excluded.fetched_at',
      )
      .run(id, source.url, source.title, source.excerpt, source.query, stamp(), source.license);
    return { ...source, id };
  }
  apply(id, proposal, review, sources, options = {}) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('DELETE FROM edges WHERE parent=?').run(id);
      this.db.prepare('DELETE FROM node_sources WHERE node=?').run(id);
      const dependencies = review.verdict === 'rejeter' ? [] : proposal.dependencies;
      for (const dep of dependencies) {
        const child = this.resolveDependency(dep);
        this.addEdge(id, child.id, dep.relation, dep.quantity, dep.unit, dep.note);
      }
      if (options.maxNodes && this.snapshot().nodes.length > options.maxNodes)
        throw Error('Limite de taille atteinte pendant l’ajout des dépendances.');
      const sourceIds = new Set(sources.map((source) => source.id));
      const citations = review.evidence.filter((evidence) => {
        const source = sources.find((source) => source.id === evidence.source_id);
        return (
          sourceIds.has(evidence.source_id) &&
          evidence.quote.length >= 20 &&
          source.excerpt.toLowerCase().includes(evidence.quote.toLowerCase())
        );
      });
      for (const source of sources)
        this.db.prepare('INSERT OR IGNORE INTO node_sources VALUES(?,?)').run(id, source.id);
      const evidence = citations.length ? 'documente' : 'hypothese';
      const status = review.verdict === 'rejeter' ? 'blocked' : 'done';
      this.db
        .prepare(
          'UPDATE nodes SET status=?,summary=?,process=?,review=?,evidence=?,last_error=?,updated_at=? WHERE id=?',
        )
        .run(
          status,
          proposal.summary,
          proposal.process,
          JSON.stringify({ ...review, evidence: citations }),
          evidence,
          review.verdict === 'rejeter' ? review.comment : '',
          stamp(),
          id,
        );
      this.db
        .prepare('INSERT INTO proposals(node,data,review,created_at,worker_id) VALUES(?,?,?,?,?)')
        .run(
          id,
          JSON.stringify(proposal),
          JSON.stringify({ ...review, evidence: citations }),
          stamp(),
          options.workerId || '',
        );
      this.db.exec('COMMIT');
      return { status, evidence, children: dependencies.length };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  close() {
    this.db.close();
  }
}
