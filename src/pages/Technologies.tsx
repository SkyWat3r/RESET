import { Network, ArrowRight, Leaf, Hammer, Flame, Zap, Compass } from 'lucide-react';
import type { Catalog } from '../domain/catalog';
import { PageIntro, Empty } from '../components/ui';
import { href } from '../lib/navigation';
import { useState } from 'react';

export function Technologies({ catalog }: { catalog: Catalog }) {
  const [selected, setSelected] = useState<string | null>(null);
  const tech = catalog.technologies.find((t) => t.id === selected);
  return (
    <>
      <PageIntro
        eyebrow="LES CONNAISSANCES APPARTIENNENT À TOUS"
        title="L’arbre des technologies"
        description="Des premiers matériaux aux nouvelles époques. Chaque savoir ouvre un chemin."
      />
      <div className="panel tech-panel">
        <div className="tech-panel-header">
          <span className="pill">
            <Network size={13} />
            Chemin des origines
          </span>
          <span>Graphe d’aperçu · aucun déblocage réel</span>
        </div>
        {catalog.technologies.length ? (
          <div className="tech-tree">
            {catalog.technologies.map((node, index) => (
              <div className="tech-node-wrap" key={node.id}>
                {index > 0 && (
                  <div className="tech-connector" aria-hidden="true">
                    <ArrowRight size={20} />
                  </div>
                )}
                <button
                  className={`tech-node ${selected === node.id ? 'selected' : ''}`}
                  onClick={() => setSelected(node.id)}
                  aria-pressed={selected === node.id}
                >
                  <span className="tech-number">0{index + 1}</span>
                  {index === 0 ? (
                    <Leaf size={26} />
                  ) : index === 1 ? (
                    <Hammer size={26} />
                  ) : index === 2 ? (
                    <Flame size={26} />
                  ) : (
                    <Zap size={26} />
                  )}
                  <strong>{node.name}</strong>
                  <small>
                    {node.prerequisites.length
                      ? `${node.prerequisites.length} prérequis`
                      : 'Point de départ'}
                  </small>
                </button>
              </div>
            ))}
          </div>
        ) : (
          <Empty
            icon={Network}
            title="Les savoirs prendront bientôt racine"
            description="Le graphe se construira à partir des technologies et de leurs prérequis."
          />
        )}
      </div>
      {tech ? (
        <div className="panel detail-body tech-description">
          <span className="eyebrow">TECHNOLOGIE / {tech.id}</span>
          <h2>{tech.name}</h2>
          <p>{tech.description}</p>
          <h3>Prérequis</h3>
          <p className="muted">
            {tech.prerequisites
              .map((key) => catalog.technologies.find((t) => t.id === key)?.name)
              .join(', ') || 'Aucun : ce savoir est un point de départ.'}
          </p>
          <h3>Recettes associées</h3>
          {catalog.recipes
            .filter((r) => r.technologyIds.includes(tech.id))
            .map((recipe) => (
              <a className="list-row" href={href(`atelier/${recipe.id}`)} key={recipe.id}>
                <Hammer size={17} />
                <span>{recipe.name}</span>
                <ArrowRight size={16} />
              </a>
            ))}
          {!catalog.recipes.some((r) => r.technologyIds.includes(tech.id)) && (
            <p className="muted">Les recettes de cette technologie seront ajoutées plus tard.</p>
          )}
        </div>
      ) : (
        catalog.technologies.length > 0 && (
          <div className="principle">
            <Compass size={19} />
            <p>
              Sélectionnez une technologie pour explorer ses prérequis et les fabrications
              associées.
            </p>
          </div>
        )
      )}
    </>
  );
}
