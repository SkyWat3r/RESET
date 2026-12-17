import { Factory, Hammer } from 'lucide-react';
import type { Catalog } from '../domain/catalog';
import { PageIntro, Empty, LinkButton, SectionHeading } from '../components/ui';

export function Machines({ catalog }: { catalog: Catalog }) {
  return (
    <>
      <PageIntro
        eyebrow="DE L’OUTIL À L’INDUSTRIE"
        title="Mes machines"
        description="Des postes de travail pour donner une autre échelle à vos idées."
      />
      <div className="panel">
        <Empty
          icon={Factory}
          title="Votre première machine vous attend"
          description="Vos installations, leurs consommations et leurs files de production seront rassemblées ici."
          action={
            <LinkButton to="atelier" secondary>
              Explorer l’atelier
            </LinkButton>
          }
        />
      </div>
      {catalog.machines.length > 0 && (
        <>
          <SectionHeading eyebrow="APERÇU DU CATALOGUE" title="Les premiers postes de travail" />
          <div className="triple-grid">
            {catalog.machines.map((machine) => (
              <div className="panel detail-body" key={machine.id}>
                <Hammer size={27} strokeWidth={1.2} />
                <h3>{machine.name}</h3>
                <p className="muted">{machine.description}</p>
                <span className="pill">Exemple · non possédé</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
