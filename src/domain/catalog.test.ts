import { describe, expect, it } from 'vitest';
import { formatQuantity, parseCatalog } from './catalog';
import preview from '../data/preview.json';
import content from '../data/catalog.json';
const empty = { version: 1, items: [], recipes: [], machines: [], technologies: [], projects: [] };

describe('contrat du catalogue', () => {
  it('accepte un monde sans contenu et le catalogue d’aperçu', () => {
    expect(parseCatalog(empty).recipes).toHaveLength(0);
    expect(parseCatalog(preview).recipes).toHaveLength(3);
    expect(parseCatalog(content).items).toHaveLength(42);
  });
  it('refuse les références cassées avant de les afficher', () => {
    const invalid = structuredClone(preview);
    invalid.recipes[0].inputs[0].itemId = 'missing';
    expect(() => parseCatalog(invalid)).toThrow('Référence inconnue');
  });
  it('refuse deux objets avec le même identifiant', () => {
    const invalid = structuredClone(preview);
    invalid.items.push(invalid.items[0]);
    expect(() => parseCatalog(invalid)).toThrow('Identifiants dupliqués');
  });
  it('refuse les fractions, les quantités négatives et les entiers non sûrs', () => {
    for (const quantity of [0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      const invalid = structuredClone(preview);
      invalid.recipes[0].inputs[0].quantity = quantity;
      expect(() => parseCatalog(invalid)).toThrow();
    }
  });
  it('refuse une boucle de prérequis technologiques', () => {
    const invalid = structuredClone(preview);
    invalid.technologies[0].prerequisites = ['electricity'];
    expect(() => parseCatalog(invalid)).toThrow('Cycle de technologies');
  });
  it('exige une source avant de déclarer une recette validée', () => {
    const invalid = structuredClone(preview);
    invalid.recipes[0].status = 'validated';
    expect(() => parseCatalog(invalid)).toThrow('Une recette validée doit avoir une source');
  });
  it('refuse une première fabrication préalable inconnue', () => {
    const invalid = {
      ...preview,
      recipes: preview.recipes.map((recipe, index) => ({
        ...recipe,
        requiredWorldRecipeIds: index === 0 ? ['missing'] : [],
      })),
    };
    expect(() => parseCatalog(invalid)).toThrow('Référence inconnue');
  });
  it('refuse un cycle de premières fabrications préalables', () => {
    const invalid = {
      ...preview,
      recipes: preview.recipes.map((recipe, index) => ({
        ...recipe,
        requiredWorldRecipeIds:
          index === 0 ? [preview.recipes[1].id] : index === 1 ? [preview.recipes[0].id] : [],
      })),
    };
    expect(() => parseCatalog(invalid)).toThrow('Cycle de découvertes');
  });
});

describe('affichage des unités entières', () => {
  it('adapte les masses, volumes et pièces sans changer les données', () => {
    expect(formatQuantity(1_000_000, 'mg')).toBe('1 kg');
    expect(formatQuantity(250_000, 'mg')).toBe('250 g');
    expect(formatQuantity(500, 'mg')).toBe('500 mg');
    expect(formatQuantity(1_000_000_000, 'mg')).toBe('1 t');
    expect(formatQuantity(1500, 'ml')).toBe('1,5 L');
    expect(formatQuantity(1, 'pièce')).toBe('1 pièce');
    expect(formatQuantity(12, 'pièce')).toBe('12 pièces');
  });
});
