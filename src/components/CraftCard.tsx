import { Star } from 'lucide-react';
import {
  formatItemQuantity,
  formatRecipeDuration,
  type Catalog,
  type Recipe,
} from '../domain/catalog';
import { href } from '../lib/navigation';
import { PlanDrawing } from './PlanDrawing';

export function CraftCard({
  recipe,
  catalog,
  selected,
  favorite,
  toggleFavorite,
}: {
  recipe: Recipe;
  catalog: Catalog;
  selected?: boolean;
  favorite?: boolean;
  toggleFavorite?: (id: string) => void;
}) {
  const output = catalog.items.find((item) => item.id === recipe.outputs[0].itemId)!;
  return (
    <article className={`craft-card ${selected ? 'selected' : ''}`}>
      <a
        className="craft-card-link"
        href={href(`atelier/${recipe.id}`)}
        aria-label={`Consulter ${output.name}`}
        aria-current={selected ? 'true' : undefined}
      >
        <div className="craft-card-art">
          <span className="plan-category">{output.category}</span>
          <PlanDrawing symbol={output.symbol} />
        </div>
        <div className="craft-card-content">
          <div className="craft-card-title">
            <h3>{output.name}</h3>
            <span>{formatItemQuantity(recipe.outputs[0].quantity, output)}</span>
          </div>
          <div className="craft-card-materials">
            <span className="card-field-label">Matériaux</span>
            {recipe.inputs.map((input) => {
              const item = catalog.items.find((item) => item.id === input.itemId)!;
              return (
                <span key={item.id}>
                  <strong>{item.name}</strong>
                  <small>{formatItemQuantity(input.quantity, item)}</small>
                </span>
              );
            })}
          </div>
          <dl className="craft-card-meta">
            <div>
              <dt>Procédé</dt>
              <dd>{recipe.process}</dd>
            </div>
            <div>
              <dt>Durée</dt>
              <dd>{formatRecipeDuration(recipe.durationSeconds)}</dd>
            </div>
          </dl>
        </div>
      </a>
      {toggleFavorite && (
        <button
          className={`icon-button craft-card-favorite ${favorite ? 'is-favorite' : ''}`}
          aria-label={`${favorite ? 'Retirer' : 'Ajouter'} ${recipe.name} ${favorite ? 'des' : 'aux'} favoris`}
          aria-pressed={favorite}
          onClick={() => toggleFavorite(recipe.id)}
        >
          <Star size={16} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      )}
    </article>
  );
}
