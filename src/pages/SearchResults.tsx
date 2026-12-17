import { Search, ChevronRight, Hammer, HeartHandshake } from 'lucide-react';
import type { Catalog } from '../domain/catalog';
import { PageIntro, Empty } from '../components/ui';
import { href, normalize } from '../lib/navigation';
import { ItemArt } from '../components/Visuals';

export function SearchResults({
  catalog,
  query,
  setQuery,
}: {
  catalog: Catalog;
  query: string;
  setQuery: (value: string) => void;
}) {
  const term = normalize(query.trim());
  const items = term
    ? catalog.items.filter((i) => normalize(`${i.name} ${i.description}`).includes(term))
    : [];
  const recipes = term
    ? catalog.recipes.filter((r) => normalize(`${r.name} ${r.description}`).includes(term))
    : [];
  const projects = term
    ? catalog.projects.filter((p) => normalize(`${p.name} ${p.description}`).includes(term))
    : [];
  const total = items.length + recipes.length + projects.length;
  return (
    <>
      <PageIntro
        eyebrow="EXPLORER LES SAVOIRS"
        title="Rechercher dans le monde"
        description="Retrouvez une ressource, une recette ou un projet."
      />
      <label className="field-search search-page-input">
        <Search size={19} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Par exemple : bois, planche, four…"
          aria-label="Votre recherche"
          autoFocus
        />
      </label>
      {term && (
        <p className="muted">
          {total} résultat{total > 1 ? 's' : ''} pour « {query} »
        </p>
      )}
      {total ? (
        <div className="panel detail-body">
          {items.map((item) => (
            <a className="list-row" href={href(`objets/${item.id}`)} key={item.id}>
              <ItemArt symbol={item.symbol} small />
              <span>
                <strong>{item.name}</strong>
                <small>{item.category}</small>
              </span>
              <ChevronRight size={17} />
            </a>
          ))}
          {recipes.map((recipe) => (
            <a className="list-row" href={href(`atelier/${recipe.id}`)} key={recipe.id}>
              <Hammer size={22} />
              <span>
                <strong>{recipe.name}</strong>
                <small>Recette</small>
              </span>
              <ChevronRight size={17} />
            </a>
          ))}
          {projects.map((project) => (
            <a className="list-row" href={href(`projets/${project.id}`)} key={project.id}>
              <HeartHandshake size={22} />
              <span>
                <strong>{project.name}</strong>
                <small>Projet collectif</small>
              </span>
              <ChevronRight size={17} />
            </a>
          ))}
        </div>
      ) : (
        <div className="panel">
          <Empty
            icon={Search}
            title={term ? 'Aucun résultat pour le moment' : 'Une idée en tête ?'}
            description={
              term
                ? 'Essayez un autre mot. Le catalogue sera enrichi au fil de la construction du monde.'
                : 'Saisissez un mot pour explorer le catalogue et ses premières possibilités.'
            }
          />
        </div>
      )}
    </>
  );
}
