import { useState } from 'react';
import { Star } from 'lucide-react';
import { formatItemQuantity, formatRecipeDuration, type Catalog } from '../domain/catalog';
import { Ingredient } from '../components/Ingredient';
import { PlanDrawing } from '../components/PlanDrawing';
import { href } from '../lib/navigation';

export function RecipeDetail({
  id,
  catalog,
  favorite,
  toggleFavorite,
}: {
  id: string;
  catalog: Catalog;
  favorite: boolean;
  toggleFavorite: (id: string) => void;
}) {
  const [batch, setBatch] = useState('1');
  const recipe = catalog.recipes.find((recipe) => recipe.id === id)!;
  const quantity = Math.max(1, Math.min(1000, Math.floor(Number(batch) || 1)));
  const output = catalog.items.find((item) => item.id === recipe.outputs[0].itemId)!;
  return (
    <section className="recipe-sheet" aria-label={`Recette : ${recipe.name}`}>
      <header className="recipe-sheet-header">
        <div className="recipe-sheet-title">
          <div>
            <span className="section-label">{output.category}</span>
            <h2>{recipe.name}</h2>
          </div>
        </div>
        <button
          className={`button secondary recipe-save ${favorite ? 'is-favorite' : ''}`}
          aria-pressed={favorite}
          onClick={() => toggleFavorite(id)}
        >
          <Star size={15} fill={favorite ? 'currentColor' : 'none'} />
          {favorite ? 'En favori' : 'Garder en favori'}
        </button>
      </header>
      <p className="recipe-description">{recipe.description}</p>
      <section className="recipe-section recipe-plan-result" aria-labelledby="recipe-result">
        <PlanDrawing symbol={output.symbol} large />
        <h3 id="recipe-result">Vous obtenez</h3>
        <div className="recipe-results">
          {recipe.outputs.map((part) => {
            const item = catalog.items.find((item) => item.id === part.itemId)!;
            return (
              <a href={href(`objets/${item.id}`)} key={item.id}>
                <strong>{item.name}</strong>
                <b>{formatItemQuantity(part.quantity * quantity, item)}</b>
              </a>
            );
          })}
        </div>
      </section>
      <div className="recipe-batch">
        <label htmlFor="batch">Aperçu du lot</label>
        <div>
          <input
            id="batch"
            type="number"
            min="1"
            max="1000"
            step="1"
            value={batch}
            onChange={(event) => setBatch(event.target.value)}
            onBlur={() => setBatch(String(quantity))}
          />
          <span>fabrication{quantity > 1 ? 's' : ''}</span>
        </div>
      </div>

      <section className="recipe-section" aria-labelledby="recipe-inputs">
        <h3 id="recipe-inputs">Matériaux nécessaires</h3>
        <div className="dependency-list">
          {recipe.inputs.map((input) => (
            <Ingredient
              key={input.itemId}
              catalog={catalog}
              itemId={input.itemId}
              quantity={input.quantity * quantity}
            />
          ))}
        </div>
      </section>
      <dl className="recipe-requirements">
        <div>
          <dt>Procédé</dt>
          <dd>{recipe.process}</dd>
        </div>
        <div>
          <dt>Poste de travail</dt>
          <dd>
            {catalog.machines.find((machine) => machine.id === recipe.machineId)?.name ??
              (recipe.durationSeconds === null ? 'À préciser' : 'Travail manuel')}
          </dd>
        </div>
        <div>
          <dt>Durée du lot</dt>
          <dd>
            {formatRecipeDuration(
              recipe.durationSeconds === null ? null : recipe.durationSeconds * quantity,
            )}
          </dd>
        </div>
        {recipe.requiredWorldRecipeIds.length > 0 && (
          <div>
            <dt>Découverte requise</dt>
            <dd>
              {recipe.requiredWorldRecipeIds.map((recipeId) => (
                <a key={recipeId} href={href(`atelier/${recipeId}`)}>
                  {catalog.recipes.find((entry) => entry.id === recipeId)?.name}
                </a>
              ))}
            </dd>
          </div>
        )}
      </dl>
      <div className="recipe-action">
        <button className="button" disabled>
          Fabrication à venir
        </button>
        <p>Votre stock et la fabrication seront disponibles à l’ouverture du monde.</p>
      </div>
      <details className="recipe-more">
        <summary>Détails et sources</summary>
        <dl className="metadata">
          <div>
            <dt>Énergie du lot</dt>
            <dd>{recipe.energyKj === null ? 'À définir' : `${recipe.energyKj * quantity} kJ`}</dd>
          </div>
          <div>
            <dt>Rendement indicatif</dt>
            <dd>{recipe.yieldPercent === null ? 'À définir' : `${recipe.yieldPercent} %`}</dd>
          </div>
          <div>
            <dt>Version</dt>
            <dd>{recipe.version}</dd>
          </div>
          <div>
            <dt>Technologie</dt>
            <dd>
              {recipe.technologyIds.length
                ? recipe.technologyIds.map((techId) => (
                    <a href={href('technologies')} key={techId}>
                      {catalog.technologies.find((tech) => tech.id === techId)?.name}
                    </a>
                  ))
                : 'Aucune'}
            </dd>
          </div>
        </dl>
        <p className="muted">
          {recipe.status === 'validated'
            ? 'Recette validée.'
            : 'Recette en préparation. Quantités et procédé à valider.'}
        </p>
        {recipe.sources.map((source, index) => (
          <a className="inline-link" href={source} target="_blank" rel="noreferrer" key={source}>
            Source {index + 1}
          </a>
        ))}
      </details>
    </section>
  );
}
