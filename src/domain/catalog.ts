import { z } from 'zod';

const id = z.string().regex(/^[a-z][a-z0-9-]*$/);
const quantity = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const amount = z.object({ itemId: id, quantity });
export const itemSchema = z.object({
  id,
  version: z.number().int().positive(),
  name: z.string().min(1),
  description: z.string(),
  category: z.enum(['Ressource', 'Matériau', 'Composant', 'Outil', 'Installation']),
  unit: z.enum(['mg', 'ml', 'pièce']),
  symbol: z.string(),
  displayUnit: z.object({ singular: z.string().min(1), plural: z.string().min(1) }).optional(),
  family: z.string().optional(),
});
export const recipeSchema = z
  .object({
    id,
    version: z.number().int().positive(),
    name: z.string(),
    description: z.string(),
    inputs: z.array(amount).min(1),
    outputs: z.array(amount).min(1),
    machineId: id.nullable(),
    process: z.string(),
    technologyIds: z.array(id),
    energyKj: z.number().int().nonnegative().nullable(),
    durationSeconds: z.number().int().nonnegative().nullable(),
    yieldPercent: z.number().int().min(1).max(100).nullable(),
    requiredWorldRecipeIds: z.array(id).default([]),
    status: z.enum(['draft', 'review', 'validated']),
    sources: z.array(z.string().url()),
  })
  .superRefine((recipe, ctx) => {
    if (recipe.status === 'validated' && !recipe.sources.length)
      ctx.addIssue({ code: 'custom', message: 'Une recette validée doit avoir une source.' });
  });
export const catalogSchema = z.object({
  version: z.literal(1),
  items: z.array(itemSchema),
  recipes: z.array(recipeSchema),
  machines: z.array(z.object({ id, name: z.string(), description: z.string() })),
  technologies: z.array(
    z.object({ id, name: z.string(), description: z.string(), prerequisites: z.array(id) }),
  ),
  projects: z.array(
    z.object({
      id,
      name: z.string(),
      description: z.string(),
      category: z.string(),
      requirements: z.array(amount),
    }),
  ),
});
export type Catalog = z.infer<typeof catalogSchema>;
export type Recipe = z.infer<typeof recipeSchema>;
export type Item = z.infer<typeof itemSchema>;

export function parseCatalog(input: unknown): Catalog {
  const catalog = catalogSchema.parse(input);
  for (const collection of [
    catalog.items,
    catalog.recipes,
    catalog.machines,
    catalog.technologies,
    catalog.projects,
  ]) {
    const ids = collection.map((entry) => entry.id);
    if (new Set(ids).size !== ids.length)
      throw new Error('Identifiants dupliqués dans le catalogue.');
  }
  const requireId = (ids: Set<string>, key: string) => {
    if (!ids.has(key)) throw new Error(`Référence inconnue : ${key}`);
  };
  const items = new Set(catalog.items.map((i) => i.id));
  const machines = new Set(catalog.machines.map((i) => i.id));
  const technologies = new Set(catalog.technologies.map((i) => i.id));
  const recipes = new Set(catalog.recipes.map((recipe) => recipe.id));
  for (const recipe of catalog.recipes) {
    [...recipe.inputs, ...recipe.outputs].forEach((part) => requireId(items, part.itemId));
    if (recipe.machineId) requireId(machines, recipe.machineId);
    recipe.technologyIds.forEach((key) => requireId(technologies, key));
    recipe.requiredWorldRecipeIds.forEach((key) => requireId(recipes, key));
  }
  catalog.projects.forEach((project) =>
    project.requirements.forEach((part) => requireId(items, part.itemId)),
  );
  catalog.technologies.forEach((tech) =>
    tech.prerequisites.forEach((key) => requireId(technologies, key)),
  );
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (key: string) => {
    if (visiting.has(key)) throw new Error(`Cycle de technologies : ${key}`);
    if (visited.has(key)) return;
    visiting.add(key);
    catalog.technologies.find((t) => t.id === key)!.prerequisites.forEach(visit);
    visiting.delete(key);
    visited.add(key);
  };
  catalog.technologies.forEach((tech) => visit(tech.id));
  const worldVisiting = new Set<string>();
  const worldVisited = new Set<string>();
  const visitWorldRecipe = (key: string) => {
    if (worldVisiting.has(key)) throw new Error(`Cycle de découvertes : ${key}`);
    if (worldVisited.has(key)) return;
    worldVisiting.add(key);
    catalog.recipes
      .find((recipe) => recipe.id === key)!
      .requiredWorldRecipeIds.forEach(visitWorldRecipe);
    worldVisiting.delete(key);
    worldVisited.add(key);
  };
  catalog.recipes.forEach((recipe) => visitWorldRecipe(recipe.id));
  // Les cycles matière (recyclage) sont autorisés. Leur viabilité productive
  // exige une analyse serveur tenant compte des sources et recettes alternatives.
  return catalog;
}

export function formatQuantity(value: number, unit: Item['unit']): string {
  const number = (n: number) =>
    new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(n);
  if (unit === 'pièce') return `${number(value)} ${value > 1 ? 'pièces' : 'pièce'}`;
  if (unit === 'ml') return value >= 1000 ? `${number(value / 1000)} L` : `${number(value)} mL`;
  if (value >= 1_000_000_000) return `${number(value / 1_000_000_000)} t`;
  if (value >= 1_000_000) return `${number(value / 1_000_000)} kg`;
  return value >= 1000 ? `${number(value / 1000)} g` : `${number(value)} mg`;
}

export function formatItemQuantity(value: number, item: Item): string {
  if (!item.displayUnit) return formatQuantity(value, item.unit);
  return `${new Intl.NumberFormat('fr-FR').format(value)} ${value > 1 ? item.displayUnit.plural : item.displayUnit.singular}`;
}

export function formatRecipeDuration(seconds: number | null): string {
  return seconds === null ? 'À définir' : `${seconds} s`;
}
