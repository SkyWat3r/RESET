import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CircleHelp,
  Globe2,
  Hammer,
  HeartHandshake,
  History,
  Info,
  Layers3,
  Menu,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import { parseCatalog } from './domain/catalog';
import realData from './data/catalog.json';
import previewData from './data/preview.json';
import { readPreference, savePreference } from './lib/preferences';
import { href, useLocation } from './lib/navigation';
import { Empty, LinkButton, PageIntro } from './components/ui';
import { Dashboard } from './pages/Dashboard';
import { Workshop } from './pages/Workshop';
import { Inventory } from './pages/Inventory';
import { ItemDetail } from './pages/ItemDetail';
import { Technologies } from './pages/Technologies';
import { Projects } from './pages/Projects';
import { Machines } from './pages/Machines';
import { SearchResults } from './pages/SearchResults';
import { Explorations } from './pages/Explorations';

const realCatalog = parseCatalog(realData);
const previewCatalog = parseCatalog(previewData);
const navigation = [
  { id: 'civilisation', label: 'Accueil', pages: ['civilisation', 'explorations'], icon: Globe2 },
  { id: 'inventaire', label: 'Ressources', pages: ['inventaire', 'objets'], icon: Package },
  { id: 'atelier', label: 'Fabriquer', pages: ['atelier', 'machines'], icon: Hammer },
  {
    id: 'projets',
    label: 'Monde',
    pages: ['projets', 'technologies', 'journal', 'marche'],
    icon: HeartHandshake,
  },
];

export default function App() {
  const path = useLocation();
  const [page, detailId] = path.split('/');
  const [preview, setPreview] = useState(() =>
    readPreference('legacy-preview-v1', false, (v): v is boolean => typeof v === 'boolean'),
  );
  const [favorites, setFavorites] = useState(() =>
    readPreference<string[]>(
      'favorites',
      [],
      (v): v is string[] => Array.isArray(v) && v.every((i) => typeof i === 'string'),
    ),
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<'help' | 'notifications' | null>(null);
  const main = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const catalog = preview ? previewCatalog : realCatalog;
  const toggleFavorite = (id: string) =>
    setFavorites((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    );
  useEffect(() => savePreference('legacy-preview-v1', preview), [preview]);
  useEffect(() => savePreference('favorites', favorites), [favorites]);
  useEffect(() => {
    setMobileOpen(false);
    setPanel(null);
    main.current?.focus({ preventScroll: true });
  }, [path]);
  useEffect(() => {
    if (panel) panelRef.current?.showModal();
    else panelRef.current?.close();
  }, [panel]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  const title =
    navigation.find((n) => n.id === page)?.label ??
    (
      {
        profil: 'Mon profil',
        recherche: 'Recherche',
        objets: 'Catalogue',
        explorations: 'Explorations',
        machines: 'Machines',
        technologies: 'Technologies',
        journal: 'Journal du monde',
        marche: 'Marché',
      } as Record<string, string>
    )[page] ??
    'Page introuvable';
  useEffect(() => {
    document.title = `${title} — RESET`;
  }, [title]);

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Aller au contenu
      </a>

      <header className="command-header">
        <a className="brand" href={href('civilisation')} aria-label="RESET, accueil">
          <span className="reset-ring" aria-hidden="true" />
          <span>
            RESET<small>JEU COOPÉRATIF</small>
          </span>
        </a>
        <button
          className="icon-button mobile-menu"
          aria-label="Ouvrir la navigation"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <Menu size={23} />
        </button>
        {mobileOpen && (
          <button
            className="sidebar-overlay"
            aria-label="Fermer la navigation"
            onClick={() => setMobileOpen(false)}
          />
        )}
        <nav
          className={'command-nav ' + (mobileOpen ? 'open' : '')}
          aria-label="Navigation principale"
        >
          {navigation.map((item) => (
            <a
              key={item.id}
              href={href(item.id)}
              className={'command-link ' + (item.pages.includes(page) ? 'active' : '')}
              aria-current={item.pages.includes(page) ? 'page' : undefined}
            >
              <item.icon size={20} strokeWidth={1.6} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
        <div className="topbar-actions">
          <form
            className="global-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              window.location.hash = '/recherche';
            }}
          >
            <Search size={15} />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un objet, une recette…"
              aria-label="Rechercher dans le catalogue"
            />
          </form>
          <a
            className="icon-button mobile-search"
            href={href('recherche')}
            aria-label="Rechercher dans le monde"
          >
            <Search size={19} />
          </a>
          <button
            className="icon-button"
            aria-label="Notifications"
            onClick={() => setPanel('notifications')}
          >
            <Bell size={19} />
          </button>
          <button
            className="icon-button help-button"
            aria-label="Guide du pionnier"
            onClick={() => setPanel('help')}
          >
            <CircleHelp size={19} />
          </button>
          <a className="header-profile" href={href('profil')} aria-label="Mon profil">
            <span className="avatar">P</span>
            <span>
              <strong>Mon profil</strong>
            </span>
          </a>
        </div>
      </header>
      <div className="workspace">
        <main id="main-content" ref={main} tabIndex={-1}>
          <div className="preview-banner">
            <span>
              <Info size={14} />
              {preview
                ? 'Mode aperçu · Les contenus affichés sont des exemples.'
                : 'Contenu V1 · Règles et recettes en préparation, équilibrage à tester.'}
            </span>
            <button onClick={() => setPreview(!preview)}>
              {preview ? 'Masquer les exemples' : 'Voir les exemples'}
              <ArrowRight size={13} />
            </button>
          </div>
          {['atelier', 'machines', 'projets', 'technologies', 'journal', 'marche'].includes(
            page,
          ) && (
            <nav
              className="section-nav"
              aria-label={['atelier', 'machines'].includes(page) ? 'Fabrication' : 'Monde'}
            >
              {(['atelier', 'machines'].includes(page)
                ? [
                    ['atelier', 'Recettes'],
                    ['machines', 'Machines'],
                  ]
                : [
                    ['projets', 'Projets collectifs'],
                    ['technologies', 'Technologies'],
                    ['journal', 'Journal du monde'],
                    ['marche', 'Marché'],
                  ]
              ).map(([route, label]) => (
                <a
                  key={route}
                  href={href(route)}
                  aria-current={page === route ? 'page' : undefined}
                >
                  {label}
                </a>
              ))}
            </nav>
          )}
          {page === 'civilisation' ? (
            <Dashboard catalog={catalog} preview={preview} />
          ) : page === 'explorations' ? (
            <Explorations catalog={realCatalog} />
          ) : page === 'atelier' ? (
            <Workshop
              catalog={catalog}
              favorites={favorites}
              toggleFavorite={toggleFavorite}
              selectedId={detailId}
            />
          ) : page === 'inventaire' ? (
            <Inventory catalog={catalog} />
          ) : page === 'objets' ? (
            <ItemDetail id={detailId} catalog={catalog} />
          ) : page === 'technologies' ? (
            <Technologies catalog={catalog} />
          ) : page === 'projets' ? (
            <Projects catalog={catalog} id={detailId} />
          ) : page === 'machines' ? (
            <Machines catalog={catalog} />
          ) : page === 'marche' ? (
            <>
              <PageIntro
                eyebrow="ÉCONOMIE COOPÉRATIVE"
                title="Le marché"
                description="Échanger pour faire avancer les projets de chacun."
              />
              <div className="panel">
                <Empty
                  icon={Layers3}
                  title="Les échanges viendront avec le monde"
                  description="Les annonces, commandes et livraisons partielles seront ouvertes après la mise en place des inventaires partagés."
                />
              </div>
              <div className="principle">
                <ShieldCheck size={19} />
                <p>
                  Une monnaie gagnée en jouant. Des connaissances accessibles à tous. Aucun avantage
                  de puissance vendu.
                </p>
              </div>
            </>
          ) : page === 'journal' ? (
            <>
              <PageIntro
                eyebrow="NOTRE HISTOIRE COMMUNE"
                title="Le journal du monde"
                description="Chaque première aura une date. Chaque découverte, des contributeurs."
              />
              <div className="panel">
                <Empty
                  icon={History}
                  title="L’histoire reste à écrire"
                  description="Le monde n’a pas encore démarré. Ses premières découvertes et contributions apparaîtront ici."
                  action={
                    <LinkButton to="projets" secondary>
                      Explorer les projets
                    </LinkButton>
                  }
                />
              </div>
            </>
          ) : page === 'profil' ? (
            <>
              <PageIntro
                eyebrow="VOTRE PLACE DANS LE MONDE"
                title="Mon profil"
                description="Pas de classe imposée. Vos contributions écriront votre parcours."
              />
              <div className="panel profile-card">
                <span className="avatar large">P</span>
                <div>
                  <h2>Un futur pionnier</h2>
                  <p>Votre profil sera créé à l’ouverture des comptes.</p>
                </div>
                <span className="pill">Exploration libre</span>
              </div>
              <div className="triple-grid">
                {[
                  ['Maîtrises', 'Vos premières fabrications.', Hammer],
                  ['Contributions', 'Vos projets et apports à la communauté.', HeartHandshake],
                  ['Découvertes', 'Votre place dans l’histoire collective.', Sparkles],
                ].map(([name, description, Icon]) => {
                  const I = Icon as LucideIcon;
                  return (
                    <div className="panel stat-card" key={name as string}>
                      <I size={21} />
                      <strong>—</strong>
                      <h3>{name as string}</h3>
                      <p>{description as string}</p>
                    </div>
                  );
                })}
              </div>
            </>
          ) : page === 'recherche' ? (
            <SearchResults catalog={catalog} query={query} setQuery={setQuery} />
          ) : (
            <Empty
              title="Cette page n’existe pas"
              description="Retrouvez votre chemin vers la civilisation."
              action={<LinkButton to="civilisation">Retour à l’accueil</LinkButton>}
            />
          )}
          <footer>
            <span>
              <span className="footer-brand">RESET</span> Catalogue & projets
            </span>
            <span>Version de préparation</span>
          </footer>
        </main>
      </div>
      <dialog
        ref={panelRef}
        className="info-dialog"
        aria-labelledby="panel-title"
        onCancel={() => setPanel(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setPanel(null);
        }}
      >
        <button
          className="icon-button dialog-close"
          aria-label="Fermer"
          onClick={() => setPanel(null)}
        >
          <X size={20} />
        </button>
        {panel === 'help' ? (
          <>
            <span className="eyebrow">BIENVENUE DANS RESET</span>
            <h2 id="panel-title">
              Trois actions.
              <br />
              Un monde à reconstruire.
            </h2>
            <div className="guide-step">
              <Package />
              <div>
                <h3>01. Obtenir</h3>
                <p>Rassembler les ressources de départ.</p>
              </div>
            </div>
            <div className="guide-step">
              <Hammer />
              <div>
                <h3>02. Transformer</h3>
                <p>Consulter les recettes, préparer les outils et les composants.</p>
              </div>
            </div>
            <div className="guide-step">
              <HeartHandshake />
              <div>
                <h3>03. Contribuer</h3>
                <p>Apporter une pièce ou du savoir à un projet commun.</p>
              </div>
            </div>
            <p className="muted">
              Cette version prépare les écrans. Le jeu partagé et les comptes seront ajoutés
              ensuite.
            </p>
            <button className="button" onClick={() => setPanel(null)}>
              Explorer le monde
              <ArrowRight size={16} />
            </button>
          </>
        ) : (
          <>
            <span className="eyebrow">VOTRE ACTIVITÉ</span>
            <h2 id="panel-title">Notifications</h2>
            <Empty
              icon={Bell}
              title="Tout est calme"
              description="Les avancées des projets et vos fabrications terminées apparaîtront ici lorsque le monde sera ouvert."
            />
          </>
        )}
      </dialog>
    </div>
  );
}
