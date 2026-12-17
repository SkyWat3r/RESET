import { ChevronDown, ArrowUpRight } from 'lucide-react';
import { formatItemQuantity, type Catalog } from '../domain/catalog';
import { href } from '../lib/navigation';
import { ItemArt } from './Visuals';
import { exploration } from '../domain/exploration';

/** Un seul niveau à la fois : les chaînes restent lisibles, même avec du recyclage. */
export function Ingredient({
  catalog,
  itemId,
  quantity,
}: {
  catalog: Catalog;
  itemId: string;
  quantity: number;
}) {
  const item = catalog.items.find((item) => item.id === itemId)!;
  const recipes = catalog.recipes.filter((recipe) =>
    recipe.outputs.some((output) => output.itemId === itemId),
  );
  const explored =
    exploration.resources.some((resource) => resource.id === item.id) && Boolean(item.displayUnit);
  return (
    <details className="ingredient-disclosure">
      <summary>
        <ItemArt symbol={item.symbol} small />
        <span className="ingredient-name">
          <strong>{item.name}</strong>
          <small>{item.category}</small>
        </span>
        <b>{formatItemQuantity(quantity, item)}</b>
        <span className="ingredient-toggle">
          Obtenir
          <ChevronDown size={14} />
        </span>
      </summary>
      <div className="ingredient-source">
        {recipes.length ? (
          <>
            <p>Recette{recipes.length > 1 ? 's' : ''} pour obtenir cet objet :</p>
            {recipes.map((recipe) => (
              <a key={recipe.id} href={href(`atelier/${recipe.id}`)}>
                {recipe.name}
                <ArrowUpRight size={14} />
              </a>
            ))}
          </>
        ) : explored ? (
          <>
            <p>Ressource naturelle accessible dès la première exploration.</p>
            <a href={href('explorations')}>Partir en exploration</a>
          </>
        ) : (
          <p>
            {item.category === 'Ressource'
              ? 'Ressource naturelle. Les conditions de récolte seront précisées à l’ouverture du monde.'
              : 'Aucune recette de fabrication n’est encore renseignée.'}
          </p>
        )}
        <a className="ingredient-item-link" href={href(`objets/${item.id}`)}>
          Voir les usages de {item.name.toLocaleLowerCase('fr')}
          <ArrowUpRight size={13} />
        </a>
      </div>
    </details>
  );
}
