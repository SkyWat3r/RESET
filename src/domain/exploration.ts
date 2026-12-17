import { z } from 'zod';
import raw from '../data/exploration.json';

const identifier = z.string().regex(/^[a-z][a-z0-9-]*$/);
export const explorationSchema = z.object({
  version: z.literal(1),
  rules: z.object({
    slots: z.literal(3),
    minMinutes: z.literal(30),
    maxMinutes: z.literal(1440),
    stepMinutes: z.literal(30),
    basePerHour: z.number().int().min(1).max(1000),
    durationBonusPerHourBp: z.number().int().min(0).max(1000).multipleOf(2),
    durationBonusCapHours: z.number().int().min(1).max(24),
    worldBonusCapBp: z.number().int().min(0).max(10000),
  }),
  resources: z
    .array(
      z.object({
        id: identifier,
        name: z.string(),
        family: z.string(),
        unitSingular: z.string(),
        unitPlural: z.string(),
        weight: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]),
        uses: z.array(z.string()).min(1),
      }),
    )
    .length(32),
  discoveries: z
    .array(
      z.object({
        id: identifier,
        itemId: identifier,
        recipeId: identifier,
        name: z.string(),
        bonusBp: z.number().int().positive(),
        requiredWorldRecipeIds: z.array(identifier),
        inputs: z
          .array(z.object({ itemId: identifier, quantity: z.number().int().positive() }))
          .min(1),
      }),
    )
    .length(10),
});
export const exploration = explorationSchema.parse(raw);
for (const collection of [exploration.resources, exploration.discoveries]) {
  if (new Set(collection.map((entry) => entry.id)).size !== collection.length)
    throw new Error('Identifiants d’exploration dupliqués.');
}
export const resourceWeightTotal = exploration.resources.reduce(
  (sum, resource) => sum + resource.weight,
  0,
);
export const resourceFamilies = [
  ...new Set(exploration.resources.map((resource) => resource.family)),
];

/** Le snapshot est fourni par le serveur, pas par une préférence du navigateur. */
export function worldBonusBp(unlockedDiscoveryIds: readonly string[]): number {
  const unlocked = new Set(unlockedDiscoveryIds);
  return Math.min(
    exploration.rules.worldBonusCapBp,
    exploration.discoveries.reduce(
      (sum, discovery) => sum + (unlocked.has(discovery.id) ? discovery.bonusBp : 0),
      0,
    ),
  );
}

export function estimateExploration(minutes: number, bonusBp = 0) {
  const rules = exploration.rules;
  if (
    !Number.isInteger(minutes) ||
    minutes < rules.minMinutes ||
    minutes > rules.maxMinutes ||
    minutes % rules.stepMinutes !== 0
  )
    throw new Error('Durée invalide : 30 min à 24 h, par paliers de 30 min.');
  if (!Number.isInteger(bonusBp) || bonusBp < 0 || bonusBp > rules.worldBonusCapBp)
    throw new Error('Bonus mondial invalide.');
  const halfHours = minutes / 30;
  // Quantités calculées sous forme rationnelle entière ; les seuls flottants
  // sont la moyenne d'affichage, jamais un solde ou un gain d'inventaire.
  const durationBonusBp =
    (Math.min(halfHours, rules.durationBonusCapHours * 2) * rules.durationBonusPerHourBp) / 2;
  const numerator = rules.basePerHour * halfHours * (10_000 + durationBonusBp) * (10_000 + bonusBp);
  const denominator = 200_000_000;
  const minimum = Math.floor(numerator / denominator);
  return {
    numerator,
    denominator,
    minimum,
    maximum: minimum + (numerator % denominator === 0 ? 0 : 1),
    mean: numerator / denominator,
    durationBonusBp,
    bonusBp,
  };
}

/** Pour le futur serveur : fournir un tirage entier uniforme et sécurisé. */
export function roundExplorationReward(minutes: number, bonusBp: number, roll: number): number {
  const estimate = estimateExploration(minutes, bonusBp);
  if (!Number.isInteger(roll) || roll < 0 || roll >= estimate.denominator)
    throw new Error('Tirage d’arrondi invalide.');
  return estimate.minimum + (roll < estimate.numerator % estimate.denominator ? 1 : 0);
}

export function resourceForTicket(ticket: number): string {
  if (!Number.isInteger(ticket) || ticket < 0 || ticket >= resourceWeightTotal)
    throw new Error('Tirage de ressource invalide.');
  let cursor = ticket;
  for (const resource of exploration.resources) {
    if (cursor < resource.weight) return resource.id;
    cursor -= resource.weight;
  }
  throw new Error('Pool de ressources invalide.');
}

export function formatExplorationDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60),
    remaining = minutes % 60;
  return hours ? `${hours} h${remaining ? ' 30' : ''}` : '30 min';
}
