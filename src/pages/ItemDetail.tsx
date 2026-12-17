import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { Catalog } from '../domain/catalog';
import { Empty, LinkButton, PageIntro } from '../components/ui';
import { PlanDrawing } from '../components/PlanDrawing';
import { exploration } from '../domain/exploration';
import { href } from '../lib/navigation';

export function ItemDetail({ id, catalog }: { id: string; catalog: Catalog }) {
  const item = catalog.items.find((item) => item.id === id);
  if (!item)
    return (
      <Empty
        title="Objet indisponible"
        description="Cet objet n’appartient pas au catalogue affiché."
        action={<LinkButton to="inventaire">Consulter les ressources</LinkButton>}
      />
    );
  const producers = catalog.recipes.filter((recipe) =>
    recipe.outputs.some((part) => part.itemId === id),
  );
  const consumers = catalog.recipes.filter((recipe) =>
    recipe.inputs.some((part) => part.itemId === id),
  );
  const projects = catalog.projects.filter((project) =>
    project.requirements.some((part) => part.itemId === id),
  );
  return (
    <>
      <a className="back-link" href={href('inventaire')}>
        <ArrowLeft size={15} />
        Retour aux ressources
      </a>
      <PageIntro eyebrow={item.category} title={item.name} description={item.description} />
      <div className="item-detail-plan">
        <PlanDrawing symbol={item.symbol} large />
      </div>
      <div className="item-uses-layout">
        <section>
          <h2>Comment l’obtenir ?</h2>
          {producers.length ? (
            producers.map((recipe) => (
              <a className="list-row" href={href(`atelier/${recipe.id}`)} key={recipe.id}>
                <span>{recipe.name}</span>
                <ChevronRight size={16} />
              </a>
            ))
          ) : exploration.resources.some((resource) => resource.id === item.id) &&
            item.displayUnit ? (
            <>
              <p className="muted">Accessible dès le début dans le pool commun des explorations.</p>
              <a className="inline-link" href={href('explorations')}>
                Partir en exploration
              </a>
            </>
          ) : (
            <p className="muted">
              {item.category === 'Ressource'
                ? 'Ressource naturelle. Les conditions de récolte seront précisées à l’ouverture du monde.'
                : 'Aucune recette de fabrication n’est encore renseignée.'}
            </p>
          )}
        </section>
        <section>
          <h2>À quoi sert cet objet ?</h2>
          {consumers.length ? (
            consumers.map((recipe) => (
              <a className="list-row" href={href(`atelier/${recipe.id}`)} key={recipe.id}>
                <span>{recipe.name}</span>
                <ChevronRight size={16} />
              </a>
            ))
          ) : (
            <p className="muted">Aucune utilisation dans une recette n’est encore renseignée.</p>
          )}
          {projects.length > 0 && (
            <>
              <h3>Demandé dans un projet</h3>
              {projects.map((project) => (
                <a className="list-row" href={href(`projets/${project.id}`)} key={project.id}>
                  <span>{project.name}</span>
                  <ChevronRight size={16} />
                </a>
              ))}
            </>
          )}
        </section>
      </div>
    </>
  );
}
