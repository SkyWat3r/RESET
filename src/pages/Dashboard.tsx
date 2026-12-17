import { ArrowRight } from 'lucide-react';
import { formatItemQuantity, type Catalog } from '../domain/catalog';
import { href } from '../lib/navigation';
import { CraftCard } from '../components/CraftCard';
import { HomeExplorations } from './Explorations';

export function Dashboard({ catalog, preview }: { catalog: Catalog; preview: boolean }) {
  const project = catalog.projects[0];
  return (
    <div className="civilisation-screen simple-home">
      <section className="world-masthead" aria-label="Un monde à reconstruire">
        <div className="masthead-copy">
          <span className="masthead-chapter">RESET / Les origines</span>
          <h1>Tout est à reconstruire.</h1>
          <p>Explorez. Fabriquez. Avancez ensemble.</p>
        </div>
      </section>
      <HomeExplorations />
      <section className="home-section" aria-labelledby="crafts-title">
        <div className="home-section-heading">
          <h2 id="crafts-title">Premières fabrications</h2>
          <a className="inline-link" href={href('atelier')}>
            Toutes les recettes <ArrowRight size={15} />
          </a>
        </div>
        <div className="craft-card-grid home-craft-cards">
          {catalog.recipes.slice(0, 5).map((recipe) => (
            <CraftCard key={recipe.id} recipe={recipe} catalog={catalog} />
          ))}
        </div>
      </section>
      {project && (
        <section className="home-project-strip" aria-labelledby="collective-title">
          <div>
            <span className="section-label">
              {preview ? 'Projet collectif · exemple' : 'Ensemble'}
            </span>
            <h2 id="collective-title">{project.name}</h2>
          </div>
          <dl className="project-materials">
            {project.requirements.map((requirement) => {
              const item = catalog.items.find((item) => item.id === requirement.itemId)!;
              return (
                <div key={item.id}>
                  <dt>
                    <a href={href(`objets/${item.id}`)}>{item.name}</a>
                  </dt>
                  <dd>{formatItemQuantity(requirement.quantity, item)}</dd>
                </div>
              );
            })}
          </dl>
          <a className="button secondary" href={href(`projets/${project.id}`)}>
            Examiner le projet <ArrowRight size={16} />
          </a>
        </section>
      )}
    </div>
  );
}
