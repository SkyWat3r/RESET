import { useState } from 'react';
import { Search, Star, ArrowLeft, Hammer } from 'lucide-react';
import type { Catalog } from '../domain/catalog';
import { PageIntro, Empty, LinkButton } from '../components/ui';
import { CraftCard } from '../components/CraftCard';
import { href, normalize } from '../lib/navigation';
import { RecipeDetail } from './RecipeDetail';

export function Workshop({
  catalog,
  favorites,
  toggleFavorite,
  selectedId,
}: {
  catalog: Catalog;
  favorites: string[];
  toggleFavorite: (id: string) => void;
  selectedId?: string;
}) {
  const [category, setCategory] = useState('Toutes');
  const [search, setSearch] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const recipes = catalog.recipes.filter((recipe) => {
    const output = catalog.items.find((item) => item.id === recipe.outputs[0].itemId)!;
    return (
      normalize(`${recipe.name} ${output.name} ${recipe.process}`).includes(normalize(search)) &&
      (category === 'Toutes' || output.category === category) &&
      (!onlyFavorites || favorites.includes(recipe.id))
    );
  });
  const selected = selectedId
    ? catalog.recipes.find((recipe) => recipe.id === selectedId)
    : recipes[0];
  return (
    <>
      <PageIntro
        eyebrow="Transformer"
        title="L’atelier"
        description="Choisissez une recette pour consulter ses matériaux et préparer un lot."
      />
      {!catalog.recipes.length ? (
        <div className="panel">
          <Empty
            icon={Hammer}
            title="Votre atelier attend ses premières recettes"
            description="Les fabrications seront ajoutées avec le catalogue."
          />
        </div>
      ) : (
        <div className={`workshop-layout ${selectedId ? 'show-recipe' : ''}`}>
          <section className="workshop-browser" aria-label="Catalogue des recettes">
            <div className="workshop-filters">
              <label className="field-search">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Rechercher une recette…"
                  aria-label="Filtrer les recettes"
                />
              </label>
              <div className="workshop-filter-row">
                <label className="compact-select">
                  <span>Catégorie</span>
                  <select
                    aria-label="Catégorie de recette"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                  >
                    {[
                      'Toutes',
                      ...new Set(
                        catalog.recipes.map(
                          (recipe) =>
                            catalog.items.find((item) => item.id === recipe.outputs[0].itemId)!
                              .category,
                        ),
                      ),
                    ].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <button
                  className={`favorites-filter ${onlyFavorites ? 'selected' : ''}`}
                  aria-pressed={onlyFavorites}
                  onClick={() => setOnlyFavorites(!onlyFavorites)}
                >
                  <Star size={14} fill={onlyFavorites ? 'currentColor' : 'none'} />
                  Favoris
                </button>
              </div>
            </div>
            <p className="list-count" role="status">
              {recipes.length} recette{recipes.length > 1 ? 's' : ''}
            </p>
            <div className="craft-card-grid workshop-cards">
              {recipes.map((recipe) => (
                <CraftCard
                  key={recipe.id}
                  recipe={recipe}
                  catalog={catalog}
                  selected={selected?.id === recipe.id}
                  favorite={favorites.includes(recipe.id)}
                  toggleFavorite={toggleFavorite}
                />
              ))}
            </div>
            {!recipes.length && (
              <Empty
                icon={Search}
                title="Aucune recette correspondante"
                description="Essayez un autre mot ou réinitialisez les filtres."
                action={
                  <button
                    className="button secondary"
                    onClick={() => {
                      setCategory('Toutes');
                      setSearch('');
                      setOnlyFavorites(false);
                    }}
                  >
                    Réinitialiser les filtres
                  </button>
                }
              />
            )}
          </section>
          <div className="workshop-selection">
            <a className="workshop-back back-link" href={href('atelier')}>
              <ArrowLeft size={15} />
              Retour aux recettes
            </a>
            {selected ? (
              <RecipeDetail
                key={selected.id}
                id={selected.id}
                catalog={catalog}
                favorite={favorites.includes(selected.id)}
                toggleFavorite={toggleFavorite}
              />
            ) : (
              <Empty
                icon={Hammer}
                title={selectedId ? 'Recette indisponible' : 'Sélectionnez une recette'}
                description={
                  selectedId
                    ? 'Cette recette n’appartient pas au catalogue affiché.'
                    : 'Les détails et les matériaux apparaîtront ici.'
                }
                action={
                  selectedId ? (
                    <LinkButton to="atelier" secondary>
                      Voir les recettes
                    </LinkButton>
                  ) : undefined
                }
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
