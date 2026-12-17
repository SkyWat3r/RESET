import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { summarize, visibleGraph, layeredLayout } from '../public/data.js';
const base = process.env.RESET_LAB_TEST_URL || 'http://127.0.0.1:8788';
if (new URL(base).port === '8787')
  throw Error('Utiliser une copie de QA : ces essais manipulent les préférences et réglages.');
const browser = await chromium.launch({ channel: 'chrome' }),
  browserContext = await browser.newContext({ viewport: { width: 2560, height: 1440 } }),
  page = await browserContext.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
try {
  await page.goto(base);
  await page.waitForFunction(
    () =>
      document.getElementById('connection').textContent === 'En direct' &&
      document.querySelector('#detail h2'),
  );
  const state = await (await fetch(base + '/api/state')).json(),
    stats = summarize(state);
  assert(state.nodes.length > 1 && state.edges.length > 0);
  assert.equal(state.engine.running, false, 'La copie de QA doit rester en pause.');
  assert.equal(await page.locator('#researchers .researcher').count(), state.engine.workerCount);
  await fetch(base + '/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerCount: 1 }),
  });
  await page.waitForFunction(
    () => document.querySelectorAll('#researchers .researcher').length === 1,
  );
  await fetch(base + '/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerCount: 2 }),
  });
  await page.waitForFunction(
    () => document.querySelectorAll('#researchers .researcher').length === 2,
  );
  assert.equal(
    await page.locator('#count-nodes').textContent(),
    new Intl.NumberFormat('fr-FR').format(stats.total),
  );
  assert.equal(
    await page.locator('#coverage').textContent(),
    new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
      stats.coverage,
    ) + ' %',
  );
  await page.waitForSelector('#history-chart svg');
  assert.equal(await page.locator('#history-table tbody tr').count(), 24);
  await page.getByLabel('Graphique d’activité').selectOption('work');
  assert((await page.locator('#history-caption').textContent()).includes('erreurs'));
  await page.getByLabel('Graphique d’activité').selectOption('growth');
  await page.getByRole('button', { name: 'Masquer les graphiques', exact: true }).click();
  assert.equal(await page.locator('#insights').isVisible(), false);
  await page.getByRole('button', { name: 'Afficher les graphiques', exact: true }).click();
  const family = state.nodes.some((node) => node.kind === 'machine') ? 'machine' : 'material';
  await page.locator(`#map-legend .family-filter[data-family=${family}]`).click();
  assert.equal(await page.getByLabel('Type d’objet', { exact: true }).inputValue(), family);
  await page.getByRole('tab', { name: 'Objets', exact: true }).click();
  for (const row of await page.locator('#objects-body tr').all())
    assert.equal(await row.getAttribute('data-kind'), family);
  assert(await page.locator('#objects-body .kind-badge').first().isVisible());
  await page.getByRole('button', { name: 'Réinitialiser', exact: true }).click();
  await page.getByRole('tab', { name: 'Arbre', exact: true }).click();
  await page.getByLabel('Couleur des objets', { exact: true }).selectOption('status');
  assert(await page.locator('#map-legend .family-filter[data-family=pending]').isVisible());
  await page.getByLabel('Couleur des objets', { exact: true }).selectOption('kind');
  await page.getByRole('button', { name: 'Tout voir', exact: true }).click();
  await page.locator('#graph').scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  // Replier/déplier le nœud racine en cliquant son contrôle dans le vrai canvas.
  const display = visibleGraph(state, { depth: 1 }),
    positions = layeredLayout(display),
    root = positions.find((node) => node.id === state.root),
    bounds = await page.locator('#graph').boundingBox();
  const width = Math.max(...positions.map((node) => node.x + node.width)),
    height = Math.max(...positions.map((node) => node.y + node.height));
  const scale = Math.max(
    0.015,
    Math.min(1.1, (bounds.width - 80) / (width + 20), (bounds.height - 70) / (height + 20)),
  );
  const x = bounds.x + (bounds.width - width * scale) / 2 + (root.x + root.width - 20) * scale,
    y = bounds.y + (bounds.height - height * scale) / 2 + (root.y + 40) * scale;
  await page.mouse.click(x, y);
  assert((await page.locator('#visible-count').textContent()).startsWith('1 affichés'));
  // « Graphe complet » doit rouvrir aussi une racine précédemment repliée.
  await page.getByLabel('Portée de l’arbre').selectOption('all');
  assert(
    (await page.locator('#visible-count').textContent()).startsWith(
      state.nodes.length + ' affichés',
    ),
  );
  const zoom = await page.locator('#zoom-value').textContent();
  const lightCount = Number((await page.locator('#link-summary').textContent()).split(' / ')[0]);
  if (state.edges.length > 120) assert(lightCount < state.edges.length / 3);
  await page.getByLabel('Densité des liens').selectOption('all');
  assert(
    (await page.locator('#link-summary').textContent()).startsWith(
      `${state.edges.length} / ${state.edges.length}`,
    ),
  );
  await page.getByLabel('Densité des liens').selectOption('selection');
  const directCount = state.edges.filter(
    (edge) => edge.parent === state.root || edge.child === state.root,
  ).length;
  assert((await page.locator('#link-summary').textContent()).startsWith(`${directCount} / `));
  await page.getByLabel('Densité des liens').selectOption('light');
  await page.getByRole('button', { name: 'Augmenter le zoom' }).click();
  await page.waitForFunction(
    (previous) => document.getElementById('zoom-value').textContent !== previous,
    zoom,
  );
  assert.notEqual(await page.locator('#zoom-value').textContent(), zoom);
  await page.getByRole('button', { name: 'Tout voir', exact: true }).click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Image PNG' }).click();
  const download = await downloadEvent;
  await download.saveAs('artifacts/laboratoire-v2-export.png');
  // Les cartes statistiques filtrent réellement la table.
  await page.locator('.metric[data-status=pending]').click();
  await page.waitForFunction(
    () => document.getElementById('tab-table').getAttribute('aria-selected') === 'true',
  );
  assert.equal(await page.getByLabel('État des objets').inputValue(), 'pending');
  for (const tag of await page.locator('#objects-body .tag').allTextContents())
    assert.equal(tag, 'À étudier');
  if (stats.counts.pending > 40) {
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    assert((await page.locator('#page-count').textContent()).startsWith('Page 2'));
  }
  await page.getByRole('button', { name: 'Réinitialiser', exact: true }).click();
  await page.getByLabel('Trier', { exact: true }).selectOption('dependencies');
  const first = page.locator('#objects-body tr').first().getByRole('button'),
    name = await first.textContent();
  await first.click();
  await page.waitForFunction(
    (name) => document.querySelector('#detail h2')?.textContent === name,
    name,
  );
  assert(page.url().includes('#objet='));
  await page.getByRole('button', { name: 'Épingler', exact: true }).click();
  await page.getByLabel('Épinglés', { exact: true }).check();
  assert.equal(await page.locator('#objects-body tr').count(), 1);
  await page.getByLabel('Épinglés', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Désépingler', exact: true }).click();
  // Les volets de lecture ne se ferment pas lors d'une actualisation SSE.
  const sourceSummary = page.locator('#detail details[data-key=sources]>summary');
  await sourceSummary.click();
  await page.evaluate(async () => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ interval: 12000 }),
    });
  });
  await page.waitForTimeout(250);
  assert.equal(
    await page.locator('#detail details[data-key=sources]').evaluate((e) => e.open),
    true,
  );
  const deepUrl = page.url();
  await page.reload();
  await page.waitForFunction(
    (name) => document.querySelector('#detail h2')?.textContent === name,
    name,
  );
  assert.equal(page.url(), deepUrl);
  await page.getByRole('tab', { name: 'Journal', exact: true }).click();
  await page.getByLabel('Afficher', { exact: true }).selectOption('error');
  for (const item of await page.locator('#events li').all())
    if (!(await item.textContent()).includes('Aucun événement'))
      assert((await item.getAttribute('class')).includes('error'));
  await page.getByRole('tab', { name: 'Arbre', exact: true }).click();
  await page.getByRole('button', { name: 'Réinitialiser', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Trouver un objet' }).fill('zzzzintrouvable');
  assert.equal(await page.locator('#map-empty').isVisible(), true);
  await page.getByRole('button', { name: 'Réinitialiser', exact: true }).click();
  await page.getByRole('button', { name: 'Objectif', exact: true }).click();
  await page.getByRole('button', { name: 'Plein écran', exact: true }).click();
  assert(await page.evaluate(() => !!document.fullscreenElement));
  await page.evaluate(() => document.exitFullscreen());
  await mkdir('artifacts', { recursive: true });
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: 'artifacts/laboratoire-v2-qhd.png', fullPage: true });
  for (const tab of ['Arbre', 'Objets', 'Journal']) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    assert.deepEqual(audit.violations, [], `Accessibilité : ${tab}`);
  }
  await page.getByRole('tab', { name: 'Arbre', exact: true }).click();
  for (const width of [320, 390, 640, 760, 1000, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 1080 });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Débordement à ${width}px`,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'artifacts/laboratoire-v2-mobile.png', fullPage: true });
  const mobileAudit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  assert.deepEqual(mobileAudit.violations, []);
  const forbidden = await fetch(base + '/api/start', {
    method: 'POST',
    headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(forbidden.status, 403);
  const exported = await (await fetch(base + '/api/export')).json();
  assert.equal(exported.root, state.root);
  assert(Array.isArray(exported.sources));
  assert.deepEqual(errors, []);
  assert.equal((await (await fetch(base + '/api/health')).json()).running, false);
  console.log(
    'Interface V2 validée : statistiques, historique, arbre repliable, filtres, table, épingles, SSE, volets conservés, liens directs, journal, PNG, plein écran, axe et neuf largeurs.',
  );
} finally {
  await browser.close();
}
