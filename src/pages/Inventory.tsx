import { useState } from 'react';
import { Search, Package, ChevronRight } from 'lucide-react';
import type { Catalog } from '../domain/catalog';
import { PageIntro, Empty } from '../components/ui';
import { PlanDrawing } from '../components/PlanDrawing';
import { href, normalize } from '../lib/navigation';

export function Inventory({ catalog }: { catalog: Catalog }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [sort, setSort] = useState('name');
  const items = catalog.items
    .filter(
      (item) =>
        (category === 'Toutes' || item.category === category) &&
        normalize(`${item.name} ${item.description}`).includes(normalize(search)),
    )
    .sort((a, b) =>
      sort === 'category'
        ? a.category.localeCompare(b.category, 'fr') || a.name.localeCompare(b.name, 'fr')
        : a.name.localeCompare(b.name, 'fr'),
    );
  const reset = () => {
    setSearch('');
    setCategory('Toutes');
    setSort('name');
  };
  return (
    <>
      <PageIntro
        eyebrow="Obtenir"
        title="Mes ressources"
        description="Consultez les objets et leurs utilisations."
      />
      <p className="stock-notice">
        Votre inventaire sera disponible à l’ouverture du monde. Les objets ci-dessous appartiennent
        au catalogue.
      </p>
      {catalog.items.length ? (
        <>
          <div className="resource-toolbar">
            <label className="field-search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher un objet…"
                aria-label="Filtrer les ressources"
              />
            </label>
            <label className="compact-select">
              <span>Catégorie</span>
              <select
                aria-label="Catégorie"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {['Toutes', ...new Set(catalog.items.map((item) => item.category))].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="compact-select">
              <span>Trier par</span>
              <select
                aria-label="Trier par"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="name">Nom</option>
                <option value="category">Catégorie</option>
              </select>
            </label>
          </div>
          <p className="list-count" role="status">
            {items.length} objet{items.length > 1 ? 's' : ''}
          </p>
          <div className="resource-card-grid">
            {items.map((item) => (
              <a className="resource-game-card" href={href(`objets/${item.id}`)} key={item.id}>
                <div className="resource-card-art">
                  <span className="plan-category">{item.category}</span>
                  <PlanDrawing symbol={item.symbol} />
                </div>
                <div className="resource-card-body">
                  <h2>{item.name}</h2>
                  <p>{item.description}</p>
                  <span className="card-open">
                    Voir les usages
                    <ChevronRight size={15} />
                  </span>
                </div>
              </a>
            ))}
          </div>
          {!items.length && (
            <Empty
              icon={Search}
              title="Aucun objet correspondant"
              description="Essayez un autre mot ou une autre catégorie."
              action={
                <button className="button secondary" onClick={reset}>
                  Réinitialiser les filtres
                </button>
              }
            />
          )}
        </>
      ) : (
        <div className="panel">
          <Empty
            icon={Package}
            title="Le catalogue est encore vide"
            description="Les ressources et les objets seront ajoutés avec les premières recettes."
          />
        </div>
      )}
    </>
  );
}
