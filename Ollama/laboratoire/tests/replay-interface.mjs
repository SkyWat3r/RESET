import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { discoveryTimeline } from '../public/data.js';
const base = process.env.RESET_LAB_TEST_URL || 'http://127.0.0.1:8788';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const context = await browser.newContext({ viewport: { width: 2560, height: 1440 } });
  const page = await context.newPage();
  const errors = [],
    writes = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (request.method() === 'POST') writes.push(request.url());
  });
  await page.goto(base);
  await page.waitForSelector('#detail .typed-link');
  const state = await (await fetch(base + '/api/state')).json();
  const exported = await (await fetch(base + '/api/export')).json();
  const timeline = discoveryTimeline(exported, exported.proposals);
  await page.locator('#replay-open').click();
  await page.waitForSelector('#replay-controls', { state: 'visible' });
  await page.waitForTimeout(200);
  await page.locator('#replay-toggle').click();
  assert.equal(await page.locator('#replay-toggle').textContent(), 'Reprendre');
  const paused = await page.locator('#replay-seek').inputValue();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#replay-seek').inputValue(), paused);
  await page.locator('#replay-seek').evaluate((input) => {
    input.value = '500';
    input.dispatchEvent(new Event('input'));
  });
  const expected = timeline.groups
    .filter((g) => g.progress <= 0.5)
    .reduce((sum, g) => sum + g.nodes.length, 0);
  assert.equal(
    await page.locator('#replay-count').textContent(),
    `${expected} / ${timeline.total} objets`,
  );
  await page.waitForTimeout(100);
  await page.screenshot({ path: 'artifacts/laboratoire-relecture-qhd.png' });
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  assert.deepEqual(audit.violations, []);
  await page.locator('#replay-duration').selectOption('15');
  await page.locator('#replay-restart').click();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const background = await page.locator('#replay-seek').inputValue();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#replay-seek').inputValue(), background);
  await page.evaluate(() => {
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(
    () => document.getElementById('replay-current').textContent === 'Relecture terminée',
    null,
    { timeout: 20000 },
  );
  assert.equal(
    await page.locator('#replay-count').textContent(),
    `${timeline.total} / ${timeline.total} objets`,
  );
  for (const width of [320, 390, 760, 1280, 2560]) {
    await page.setViewportSize({ width, height: 1080 });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Débordement relecture ${width}`,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'artifacts/laboratoire-relecture-mobile.png', fullPage: true });
  const mobileAudit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  assert.deepEqual(mobileAudit.violations, []);
  await page.locator('#replay-close').click();
  assert.equal(await page.locator('#replay-controls').isVisible(), false);
  assert.equal(await page.locator('#scope').isDisabled(), false);
  await page.locator('#replay-open').click();
  await page.getByRole('tab', { name: 'Objets', exact: true }).click();
  assert.equal(await page.locator('#replay-controls').isVisible(), false);
  assert.deepEqual(writes, [], 'La relecture ne modifie ni le moteur ni la base.');
  assert.deepEqual(errors, []);
  console.log(
    'Relecture validée : ordre, pause, curseur, vitesses, fin, sortie, mobile/axe et aucune mutation.',
  );
} finally {
  await browser.close();
}
