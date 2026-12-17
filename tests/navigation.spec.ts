import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('maquette historique', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (localStorage.getItem('reset:legacy-preview-v1') === null)
        localStorage.setItem('reset:legacy-preview-v1', 'true');
    });
  });

  test('parcours catalogue, favoris, lots, recherche et états vides', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Tout est à reconstruire.' })).toBeVisible();
    await page.getByRole('link', { name: 'Toutes les recettes' }).click();
    await expect(page.getByRole('heading', { name: 'L’atelier' })).toBeVisible();
    await page.getByRole('button', { name: 'Ajouter Débiter une planche aux favoris' }).click();
    await page.getByRole('button', { name: 'Favoris', exact: true }).click();
    await expect(
      page
        .getByRole('region', { name: 'Catalogue des recettes' })
        .getByRole('link', { name: /^Consulter / }),
    ).toHaveCount(1);
    await page.getByRole('link', { name: 'Consulter Planche', exact: true }).click();
    await page.getByRole('spinbutton', { name: 'Aperçu du lot' }).fill('3');
    await expect(page.locator('.dependency-list').first()).toContainText('3 kg');
    await expect(page.getByRole('button', { name: 'Fabrication à venir' })).toBeDisabled();
    await page.reload();
    await expect(page.getByRole('button', { name: 'En favori' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Rechercher dans le catalogue' }).fill('bois');
    await page.getByRole('textbox', { name: 'Rechercher dans le catalogue' }).press('Enter');
    await expect(page.getByRole('heading', { name: 'Rechercher dans le monde' })).toBeVisible();
    await expect(page.locator('.list-row').first()).toContainText('Bois');
    await page.getByRole('button', { name: 'Masquer les exemples' }).click();
    await expect(page.locator('.list-row').first()).toContainText('Bois brut');
    await page.getByRole('link', { name: 'Fabriquer', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Consulter Corde', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'L’atelier' })).toBeVisible();
    await page.getByRole('button', { name: 'Voir les exemples' }).click();
    await expect(
      page
        .getByRole('region', { name: 'Catalogue des recettes' })
        .getByRole('link', { name: /^Consulter / }),
    ).toHaveCount(3);
    await page.getByRole('button', { name: 'Guide du pionnier' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();
    expect(errors).toEqual([]);
  });

  test('navigation mobile et absence de débordement', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Tout est à reconstruire.' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole('button', { name: 'Ouvrir la navigation' }).click();
    await page.getByRole('link', { name: 'Monde', exact: true }).click();
    await page.getByRole('link', { name: 'Technologies', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'L’arbre des technologies' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole('button', { name: /Travail des matériaux/ }).click();
    await expect(page.getByRole('heading', { name: 'Recettes associées' })).toBeVisible();
    await page.getByRole('link', { name: 'Projets collectifs' }).click();
    await page.getByRole('link', { name: /Le premier four/ }).click();
    await expect(page.getByRole('heading', { name: 'Ce que nous allons réunir' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Contributions à venir' })).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });

  test('composition QHD et adaptation aux largeurs intermédiaires', async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await page.goto('/');
    const main = await page.locator('main').boundingBox();
    expect(main!.width).toBeGreaterThan(2300);
    await expect(page.getByRole('heading', { name: 'Premières fabrications' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Examiner le projet' })).toBeVisible();
    expect(
      await page
        .locator('.home-craft-cards .craft-card-title h3')
        .first()
        .evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
    ).toBeGreaterThanOrEqual(15);
    await expect(page.locator('.home-explorations .exploration-slot')).toHaveCount(3);
    await page.getByRole('button', { name: 'Masquer les exemples' }).click();
    await expect(page.getByRole('heading', { name: 'Le premier four', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Examiner le projet' })).toBeVisible();
    for (const width of [320, 390, 640, 768, 900, 960, 1024, 1280, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 1440 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `Débordement à ${width}px`,
      ).toBe(true);
    }
  });

  test('contrôles automatiques d’accessibilité des écrans principaux et du guide', async ({
    page,
  }) => {
    for (const route of [
      'civilisation',
      'atelier',
      'atelier/make-plank',
      'technologies',
      'projets',
      'projets/first-kiln',
      'inventaire',
      'objets/wood',
      'profil',
    ]) {
      await page.goto(`/#/${route}`);
      await page.evaluate(() => document.fonts.ready);
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(result.violations, `Accessibilité de ${route}`).toEqual([]);
    }
    await page.getByRole('button', { name: 'Guide du pionnier' }).click();
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(result.violations).toEqual([]);
  });

  test('filtres du catalogue et ingrédients reliés aux fabrications', async ({ page }) => {
    await page.goto('/#/inventaire');
    await page.getByLabel('Catégorie', { exact: true }).selectOption('Outil');
    await expect(page.locator('.resource-game-card')).toHaveCount(1);
    await expect(page.locator('.resource-game-card')).toContainText('Outil primitif');
    await page.getByLabel('Catégorie', { exact: true }).selectOption('Toutes');
    await page.getByLabel('Trier par').selectOption('category');
    await page.getByRole('textbox', { name: 'Filtrer les ressources' }).fill('argile');
    await expect(page.locator('.resource-game-card')).toHaveCount(1);
    await page.getByRole('textbox', { name: 'Filtrer les ressources' }).fill('inexistant');
    await expect(page.getByRole('heading', { name: 'Aucun objet correspondant' })).toBeVisible();
    await page.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
    await expect(page.locator('.resource-game-card')).toHaveCount(6);
    await page.goto('/#/projets/first-kiln');
    await page
      .locator('.ingredient-disclosure')
      .filter({ hasText: 'Brique' })
      .locator('summary')
      .click();
    await page.getByRole('link', { name: 'Façonner une brique' }).click();
    await expect(page.getByRole('heading', { name: 'Façonner une brique' })).toBeVisible();
    await page.getByRole('spinbutton', { name: 'Aperçu du lot' }).fill('2');
    await expect(page.locator('.recipe-results')).toContainText('2 pièces');
    await page.locator('.ingredient-disclosure summary').click();
    await expect(page.locator('.ingredient-source')).toContainText('Ressource naturelle');
    await page.getByText('Détails et sources', { exact: true }).click();
    await expect(
      page.getByText('Recette en préparation. Quantités et procédé à valider.'),
    ).toBeVisible();
  });

  test('recette mobile avec retour à la liste sans perdre les filtres', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/atelier');
    await page.getByRole('textbox', { name: 'Filtrer les recettes' }).fill('planche');
    await page.getByRole('link', { name: 'Consulter Planche' }).click();
    await expect(page.getByRole('heading', { name: 'Débiter une planche' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Filtrer les recettes' })).not.toBeVisible();
    await page.getByRole('link', { name: 'Retour aux recettes' }).click();
    await expect(page.getByRole('textbox', { name: 'Filtrer les recettes' })).toHaveValue(
      'planche',
    );
    await expect(page.getByRole('link', { name: 'Consulter Planche' })).toBeVisible();
  });

  test('cartes-plan utilisant les assets de bannière et de fond fournis', async ({ page }) => {
    const images: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'image') images.push(new URL(request.url()).pathname);
    });
    const banner = page.waitForResponse((response) =>
      response.url().includes('/assets/images/banners/reset-world.png'),
    );
    const blueprint = page.waitForResponse((response) =>
      response.url().includes('/assets/images/ui/blueprint.png'),
    );
    await page.goto('/');
    expect((await banner).status()).toBe(200);
    expect((await blueprint).status()).toBe(200);
    const card = page.locator('.home-craft-cards .craft-card').first();
    await expect(card).toContainText('Matériaux');
    await expect(card).toContainText('Procédé');
    await expect(card).toContainText('Durée');
    const plan = await card.locator('.plan-drawing').boundingBox();
    const fields = await card.locator('.craft-card-materials').boundingBox();
    expect(fields!.y).toBeGreaterThan(plan!.y + plan!.height);
    for (const route of [
      'atelier/make-brick',
      'inventaire',
      'projets',
      'projets/first-kiln',
      'objets/wood',
    ]) {
      await page.goto(`/#/${route}`);
      await expect(page.locator('.plan-drawing').first()).toBeVisible();
      await expect(page.locator('img')).toHaveCount(0);
    }
    const rasterImages = [
      ...new Set(images.filter((path) => /\.(png|jpe?g|webp|avif)$/i.test(path))),
    ].sort();
    expect(rasterImages).toEqual([
      '/assets/images/banners/reset-world.png',
      '/assets/images/ui/blueprint.png',
    ]);
  });
});

test('contenu V1 par défaut, trois départs indépendants et découvertes consultables', async ({
  page,
}) => {
  await page.goto('/#/explorations');
  await expect(
    page.getByRole('heading', { name: 'Partir en exploration', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.exploration-slot')).toHaveCount(3);
  await page.getByLabel('Durée', { exact: true }).nth(0).selectOption('480');
  await expect(page.locator('.exploration-estimate').first()).toContainText('111–112');
  await expect(page.getByLabel('Durée', { exact: true }).nth(1)).toHaveValue('60');
  await page.getByLabel('Durée', { exact: true }).nth(2).selectOption('1440');
  await expect(page.locator('.exploration-estimate').nth(2)).toContainText('334–335');
  for (const button of await page.getByRole('button', { name: 'Départs à venir' }).all())
    await expect(button).toBeDisabled();
  await expect(page.locator('.exploration-resource-list>a')).toHaveCount(32);
  await page.getByLabel('Famille de ressources').selectOption('Minerais et combustibles naturels');
  await expect(page.locator('.exploration-resource-list>a')).toHaveCount(5);
  await expect(page.locator('.discovery-list>details')).toHaveCount(10);
  await page.locator('.discovery-list summary').filter({ hasText: 'Corde' }).click();
  await expect(page.locator('.discovery-list details[open]')).toContainText('3 bottes');
  await page
    .locator('.discovery-list details[open]')
    .getByRole('link', { name: 'Consulter la recette' })
    .click();
  await expect(page.getByRole('heading', { name: 'Fabriquer : Corde' })).toBeVisible();
  await expect(page.locator('.recipe-requirements')).toContainText('À définir');
  await expect(page.locator('.recipe-plan-result .plan-drawing')).toContainText('Image à venir');
  await expect(page.locator('.recipe-plan-result svg')).toHaveCount(0);
  await page.goto('/#/atelier/make-clay-pot');
  await expect(page.locator('.recipe-requirements')).toContainText('Découverte requise');
  await expect(page.locator('.dependency-list')).toContainText('3 mottes');
  await expect(page.locator('.dependency-list')).toContainText('1 litre');
  await page.goto('/#/inventaire');
  await expect(page.locator('.resource-game-card')).toHaveCount(42);
});

test('explorations accessibles et sans débordement sur mobile et QHD', async ({ page }) => {
  await page.goto('/#/explorations');
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(audit.violations).toEqual([]);
  for (const width of [320, 390, 640, 760, 900, 960, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 1440 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Débordement à ${width}px`,
    ).toBe(true);
  }
});

test('quatre entrées, explorations sur l’accueil et rubriques regroupées', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(navigation.getByRole('link')).toHaveText([
    'Accueil',
    'Ressources',
    'Fabriquer',
    'Monde',
  ]);
  await expect(page.locator('.home-explorations .exploration-slot')).toHaveCount(3);
  await page.getByLabel('Durée', { exact: true }).first().selectOption('480');
  await expect(page.locator('.exploration-estimate').first()).toContainText('111–112');
  await expect(page.getByLabel('Durée', { exact: true }).nth(1)).toHaveValue('60');
  const cards = page.locator('.home-craft-cards .craft-card');
  await expect(cards).toHaveCount(5);
  const boxes = await cards.evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().top),
  );
  expect(new Set(boxes).size).toBe(1);
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(audit.violations).toEqual([]);
  for (const width of [320, 390, 760, 960, 1280, 1920, 2560]) {
    await page.setViewportSize({ width, height: 1440 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Accueil à ${width}px`,
    ).toBe(true);
  }
  await navigation.getByRole('link', { name: 'Monde', exact: true }).click();
  await page.getByRole('link', { name: 'Technologies', exact: true }).click();
  await expect(navigation.getByRole('link', { name: 'Monde', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('link', { name: 'Journal du monde', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Marché', exact: true })).toBeVisible();
  await navigation.getByRole('link', { name: 'Fabriquer', exact: true }).click();
  await page.getByRole('link', { name: 'Machines', exact: true }).click();
  await expect(navigation.getByRole('link', { name: 'Fabriquer', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.goto('/#/objets/wood');
  await expect(navigation.getByRole('link', { name: 'Ressources', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.goto('/');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Ouvrir la navigation' }).click();
  await expect(navigation.getByRole('link')).toHaveCount(4);
  await navigation.getByRole('link', { name: 'Monde', exact: true }).click();
  await page.getByRole('link', { name: 'Journal du monde', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Le journal du monde', exact: true }),
  ).toBeVisible();
});
