import { describe, expect, it } from 'vitest';
import {
  exploration,
  estimateExploration,
  worldBonusBp,
  resourceWeightTotal,
  resourceForTicket,
  roundExplorationReward,
} from './exploration';
import { parseCatalog, formatItemQuantity, formatRecipeDuration } from './catalog';
import rawCatalog from '../data/catalog.json';
const catalog = parseCatalog(rawCatalog);

describe('contenu Exploration V1', () => {
  it('reprend 32 matières brutes, 112 poids et les dix recettes du document', () => {
    expect(exploration.resources).toHaveLength(32);
    expect(resourceWeightTotal).toBe(112);
    expect(exploration.discoveries).toHaveLength(10);
    for (const resource of exploration.resources) {
      expect(catalog.items.find((item) => item.id === resource.id)?.category).toBe('Ressource');
      expect(
        catalog.recipes.some((recipe) =>
          recipe.outputs.some((output) => output.itemId === resource.id),
        ),
      ).toBe(false);
    }
    for (const discovery of exploration.discoveries) {
      const recipe = catalog.recipes.find((recipe) => recipe.id === discovery.recipeId)!;
      expect(recipe.inputs).toEqual(discovery.inputs);
      expect(recipe.requiredWorldRecipeIds).toEqual(discovery.requiredWorldRecipeIds);
      expect(recipe.outputs).toEqual([{ itemId: discovery.itemId, quantity: 1 }]);
      expect(exploration.resources.some((resource) => resource.id === discovery.itemId)).toBe(
        false,
      );
      expect(recipe.durationSeconds).toBe(null);
    }
  });
  it('affiche des unités de jeu entières, sans présenter les valeurs absentes comme zéro', () => {
    expect(
      formatItemQuantity(
        3,
        catalog.items.find((item) => item.id === 'clay')!,
      ),
    ).toBe('3 mottes');
    expect(
      formatItemQuantity(
        1,
        catalog.items.find((item) => item.id === 'fresh-water')!,
      ),
    ).toBe('1 litre');
    expect(
      formatItemQuantity(
        2,
        catalog.items.find((item) => item.id === 'quartz')!,
      ),
    ).toBe('2 cristaux');
    expect(formatRecipeDuration(null)).toBe('À définir');
  });
});

describe('rendements et bonus collectifs', () => {
  it('respecte la formule et le plafond de durée à huit heures', () => {
    for (const [minutes, mean] of [
      [30, 6.06],
      [60, 12.24],
      [180, 38.16],
      [480, 111.36],
      [1440, 334.08],
    ])
      expect(estimateExploration(minutes).mean).toBeCloseTo(mean, 8);
    expect(estimateExploration(1440).durationBonusBp).toBe(1600);
    expect(estimateExploration(1440).mean / 24).toBeCloseTo(estimateExploration(480).mean / 8, 8);
  });
  it('additionne les découvertes une seule fois et atteint 30 % au maximum', () => {
    expect(worldBonusBp(['discovery-rope', 'discovery-stone-pickaxe', 'discovery-rope'])).toBe(700);
    expect(worldBonusBp(exploration.discoveries.map((discovery) => discovery.id))).toBe(3000);
    expect(estimateExploration(480, 700).mean).toBeCloseTo(119.1552, 8);
    expect(() => estimateExploration(60, 3001)).toThrow();
  });
  it('refuse les durées hors plage ou hors palier', () => {
    for (const minutes of [0, 29, 31, 45, 1441, 1500, NaN, Infinity])
      expect(() => estimateExploration(minutes)).toThrow();
  });
  it('préserve la fraction lors de l’arrondi probabiliste entier', () => {
    expect(roundExplorationReward(60, 0, 47_999_999)).toBe(13);
    expect(roundExplorationReward(60, 0, 48_000_000)).toBe(12);
    expect(() => roundExplorationReward(60, 0, -1)).toThrow();
    expect(() => roundExplorationReward(60, 0, 200_000_000)).toThrow();
  });
  it('attribue exactement le poids prévu à chaque ressource, jamais un objet fabriqué', () => {
    const counts = new Map<string, number>();
    for (let ticket = 0; ticket < resourceWeightTotal; ticket++) {
      const id = resourceForTicket(ticket);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const resource of exploration.resources)
      expect(counts.get(resource.id)).toBe(resource.weight);
    expect(() => resourceForTicket(resourceWeightTotal)).toThrow();
  });
});
