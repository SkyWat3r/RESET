import { ArrowLeft, ChevronRight, HeartHandshake } from 'lucide-react';
import type { Catalog } from '../domain/catalog';
import { Empty, LinkButton, PageIntro } from '../components/ui';
import { Ingredient } from '../components/Ingredient';
import { PlanDrawing, projectSymbol } from '../components/PlanDrawing';
import { formatItemQuantity } from '../domain/catalog';
import { href } from '../lib/navigation';

export function Projects({ catalog, id }: { catalog: Catalog; id?: string }) {
  const project = catalog.projects.find((project) => project.id === id);
  if (id && !project)
    return (
      <Empty
        title="Projet indisponible"
        description="Ce projet n’appartient pas au catalogue affiché."
        action={<LinkButton to="projets">Tous les projets</LinkButton>}
      />
    );
  if (project)
    return (
      <>
        <a className="back-link" href={href('projets')}>
          <ArrowLeft size={15} />
          Tous les projets
        </a>
        <PageIntro
          eyebrow={project.category}
          title={project.name}
          description={project.description}
        />
        <div className="project-workspace">
          <section className="project-needs" aria-labelledby="needs-title">
            <div className="project-detail-plan">
              <PlanDrawing symbol={projectSymbol(project.id)} large />
            </div>
            <h2 id="needs-title">Ce que nous allons réunir</h2>
            <p className="muted">Dépliez un matériau pour savoir comment l’obtenir.</p>
            <div className="dependency-list">
              {project.requirements.map((part) => (
                <Ingredient
                  key={part.itemId}
                  catalog={catalog}
                  itemId={part.itemId}
                  quantity={part.quantity}
                />
              ))}
            </div>
          </section>
          <aside className="contribution-panel">
            <h2>Contribuer</h2>
            <p>Vous pourrez donner une partie des matériaux demandés.</p>
            <button className="button" disabled>
              Contributions à venir
            </button>
            <small>Le stock et les contributions seront disponibles à l’ouverture du monde.</small>
            <a className="inline-link" href={href('inventaire')}>
              Consulter les ressources
            </a>
          </aside>
        </div>
      </>
    );
  return (
    <>
      <PageIntro
        eyebrow="Contribuer"
        title="Les projets collectifs"
        description="Choisissez un projet et consultez les matériaux à réunir."
      />
      {catalog.projects.length ? (
        <div className="project-card-grid">
          {catalog.projects.map((project) => (
            <a className="project-game-card" key={project.id} href={href(`projets/${project.id}`)}>
              <div className="project-card-plan">
                <span className="plan-category">{project.category}</span>
                <PlanDrawing symbol={projectSymbol(project.id)} />
              </div>
              <div className="project-card-content">
                <h2>{project.name}</h2>
                <p>{project.description}</p>
                <span className="card-field-label">Matériaux à réunir</span>
                <dl className="project-card-materials">
                  {project.requirements.map((part) => {
                    const item = catalog.items.find((item) => item.id === part.itemId)!;
                    return (
                      <div key={item.id}>
                        <dt>{item.name}</dt>
                        <dd>{formatItemQuantity(part.quantity, item)}</dd>
                      </div>
                    );
                  })}
                </dl>
                <span className="card-open">
                  Voir les besoins
                  <ChevronRight size={16} />
                </span>
              </div>
            </a>
          ))}
        </div>
      ) : (
        <div className="panel">
          <Empty
            icon={HeartHandshake}
            title="Aucun projet pour le moment"
            description="Les premiers projets apparaîtront avec le catalogue."
          />
        </div>
      )}
    </>
  );
}
