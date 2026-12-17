import { useState } from 'react';
import { PageIntro } from '../components/ui';
import {
  exploration,
  resourceFamilies,
  resourceWeightTotal,
  estimateExploration,
  formatExplorationDuration,
} from '../domain/exploration';
import { formatItemQuantity, type Catalog } from '../domain/catalog';
import { href } from '../lib/navigation';

const formatMean = (value: number) =>
  new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
    value,
  );
const frequency = (weight: number) =>
  ({ 8: 'Abondant', 4: 'Courant', 2: 'Occasionnel', 1: 'Rare' })[weight];

function ExplorationSlot({
  index,
  initialMinutes,
  compact = false,
}: {
  index: number;
  initialMinutes: number;
  compact?: boolean;
}) {
  const [minutes, setMinutes] = useState(initialMinutes);
  const estimate = estimateExploration(minutes);
  return (
    <section className="exploration-slot" aria-labelledby={`exploration-slot-${index}`}>
      <header>
        <h2 id={`exploration-slot-${index}`}>Exploration {index}</h2>
        <span>À préparer</span>
      </header>
      <label htmlFor={`exploration-duration-${index}`}>Durée</label>
      <select
        id={`exploration-duration-${index}`}
        value={minutes}
        onChange={(event) => setMinutes(Number(event.target.value))}
      >
        {Array.from({ length: 48 }, (_, position) => (position + 1) * 30).map((value) => (
          <option key={value} value={value}>
            {formatExplorationDuration(value)}
          </option>
        ))}
      </select>
      <div className="exploration-estimate" aria-live="polite">
        <span>Ressources attendues</span>
        <strong>
          {estimate.minimum}–{estimate.maximum}
        </strong>
        <small>
          {compact
            ? `Bonus de durée : +${estimate.durationBonusBp / 100} %`
            : `Moyenne : ${formatMean(estimate.mean)} · sans bonus mondial`}
        </small>
      </div>
      {!compact && (
        <dl>
          <div>
            <dt>Bonus de durée</dt>
            <dd>+{estimate.durationBonusBp / 100} %</dd>
          </div>
          <div>
            <dt>Ressources possibles</dt>
            <dd>Les 32 du catalogue</dd>
          </div>
        </dl>
      )}
      <button className="button secondary" disabled>
        Départs à venir
      </button>
    </section>
  );
}

export function ExplorationDepartures({ compact = false }: { compact?: boolean }) {
  return (
    <div className={'exploration-slots' + (compact ? ' compact-slots' : '')}>
      {[30, 60, 180].map((minutes, index) => (
        <ExplorationSlot key={index} index={index + 1} initialMinutes={minutes} compact={compact} />
      ))}
    </div>
  );
}

export function HomeExplorations() {
  return (
    <section className="home-explorations" aria-labelledby="home-explorations-title">
      <div className="home-section-heading">
        <div>
          <h2 id="home-explorations-title">Partir en exploration</h2>
          <p>Choisissez une durée. Retrouvez vos ressources à votre retour.</p>
        </div>
        <a className="inline-link" href={href('explorations')}>
          Ressources et bonus
        </a>
      </div>
      <ExplorationDepartures compact />
      <p className="exploration-footnote">
        Les départs et la collecte ouvriront avec le monde. Estimations provisoires, sans bonus
        mondial.
      </p>
    </section>
  );
}

export function Explorations({ catalog }: { catalog: Catalog }) {
  const [family, setFamily] = useState('Toutes');
  const resources = exploration.resources.filter(
    (resource) => family === 'Toutes' || resource.family === family,
  );
  return (
    <>
      <PageIntro
        eyebrow="Obtenir"
        title="Partir en exploration"
        description="Trois explorations indépendantes. Choisissez une durée ; toutes les ressources restent accessibles."
      />
      <p className="exploration-preparation">
        Préparation des départs : les durées et estimations sont consultables. Le lancement, les
        retours et le bonus mondial seront disponibles avec l’ouverture du monde.
      </p>
      <ExplorationDepartures />
      <p className="exploration-footnote">
        Chiffres provisoires. Les gains sont des tirages de matières brutes ; ils ne garantissent
        pas une ressource précise. Les récompenses resteront disponibles après le retour.
      </p>

      <div className="exploration-information">
        <section className="exploration-pool" aria-labelledby="exploration-pool-title">
          <div className="exploration-section-heading">
            <div>
              <span className="section-label">Récolte</span>
              <h2 id="exploration-pool-title">Les 32 ressources naturelles</h2>
            </div>
            <label className="compact-select">
              <span>Famille</span>
              <select
                aria-label="Famille de ressources"
                value={family}
                onChange={(event) => setFamily(event.target.value)}
              >
                {['Toutes', ...resourceFamilies].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="muted">
            Un seul pool pour les trois explorations, quelle que soit leur durée.
          </p>
          <div className="exploration-resource-list">
            {resources.map((resource) => (
              <a key={resource.id} href={href(`objets/${resource.id}`)}>
                <span>
                  <strong>{resource.name}</strong>
                  <small>
                    {resource.unitSingular} · {frequency(resource.weight)}
                  </small>
                </span>
                <span className="resource-probability">
                  {new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(
                    (resource.weight / resourceWeightTotal) * 100,
                  )}{' '}
                  %<small>par tirage</small>
                </span>
              </a>
            ))}
          </div>
        </section>
        <section
          className="exploration-discoveries"
          aria-labelledby="exploration-discoveries-title"
        >
          <span className="section-label">Progression collective</span>
          <h2 id="exploration-discoveries-title">Découvertes de l’humanité</h2>
          <p>
            La première fabrication mondiale de chaque objet ajoute son bonus pour tous. Les bonus
            s’additionnent, jusqu’à <strong>+30 %</strong>.
          </p>
          <p className="discovery-world-status">
            État du monde non disponible. Aucun bonus n’est encore utilisé dans les estimations
            ci-dessus.
          </p>
          <div className="discovery-list">
            {exploration.discoveries.map((discovery) => (
              <details key={discovery.id}>
                <summary>
                  <span>{discovery.name}</span>
                  <strong>+{discovery.bonusBp / 100} %</strong>
                </summary>
                <div>
                  {discovery.inputs.map((input) => {
                    const item = catalog.items.find((item) => item.id === input.itemId)!;
                    return (
                      <p key={item.id}>
                        <a href={href(`objets/${item.id}`)}>{item.name}</a>
                        <span>{formatItemQuantity(input.quantity, item)}</span>
                      </p>
                    );
                  })}
                  {discovery.requiredWorldRecipeIds.length > 0 && (
                    <small>Prérequis : première fabrication mondiale du foyer primitif.</small>
                  )}
                  <a className="inline-link" href={href(`atelier/${discovery.recipeId}`)}>
                    Consulter la recette
                  </a>
                </div>
              </details>
            ))}
          </div>
          <p className="exploration-footnote">
            Le bonus est figé au départ. Une découverte ultérieure améliorera les prochaines
            explorations, sans modifier celles déjà lancées.
          </p>
        </section>
      </div>
    </>
  );
}
