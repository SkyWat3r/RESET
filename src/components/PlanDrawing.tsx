import type { ReactNode } from 'react';

const sketches: Record<string, ReactNode> = {
  plank: (
    <>
      <path d="m44 69 101-35 54 28-101 36Z" />
      <path d="M44 69v12l54 29 101-35V62M98 98v12M44 87v11l54 29 101-35V81M44 104v10l54 29 101-35V97M98 115v12m0 4v12" />
      <path d="m62 69 84-29m-58 43 85-29m-58 25 62-22" className="sketch-detail" />
    </>
  ),
  brick: (
    <>
      <path d="m51 69 94-32 49 28-94 34Z" />
      <path d="M51 69v49l49 28 94-34V65M100 99v47" />
      <path d="m76 66 19-7 14 8-19 7Zm32-12 19-7 14 8-19 7Zm-4 29 19-7 14 8-19 7Zm32-12 19-7 14 8-19 7Z" />
      <path d="m62 92 25 14m-25-3 25 14m28 3 62-22m-62 33 62-22" className="sketch-detail" />
    </>
  ),
  stone: (
    <>
      <path d="m62 102 14-45 49-25 43 21 24 48-34 33-64 3Z" />
      <path d="m76 57 38 17 11-42m-11 42 54-21m-54 21-20 63m20-63 44 60m-44-60 78 27M62 102l52-28" />
      <path d="m83 69-9 27m69-42 15 8m10 47-10 12" className="sketch-detail" />
    </>
  ),
  wood: (
    <>
      <path d="m60 93 83-47c13-8 34 1 41 14s2 25-8 32l-83 46" />
      <ellipse cx="77" cy="115" rx="24" ry="29" transform="rotate(-30 77 115)" />
      <ellipse cx="77" cy="115" rx="14" ry="19" transform="rotate(-30 77 115)" />
      <path
        d="m71 110 10 9m-6-18 8 5m-5 19 7-4m13-33 67-38m-54 49 62-35m-60 50 63-35"
        className="sketch-detail"
      />
      <path d="m56 63 65-38c12-7 27 0 32 13M56 63c-12 8-8 30 4 36m-4-36c14-8 35 12 32 26" />
    </>
  ),
  clay: (
    <>
      <path d="M49 117c12-7 12-27 22-35s14-10 19-22 25-21 41-11 9 19 22 26 20 9 25 24 8 17 17 23c-25 23-121 25-146-5Z" />
      <path
        d="M72 121c19 8 77 11 98-1M83 99c8-2 21-15 22-27m14 11c7 3 17 5 27 3m-18 23 12 8"
        className="sketch-detail"
      />
    </>
  ),
  tool: (
    <>
      <path d="m93 137 37-89 9 4-35 89Z" />
      <path d="m91 42 40-18 42 20-5 27-33 8-38-16Z" />
      <path d="m91 42 40 12 42-10m-42 10 4 25m-12-20 27 10m-29-1 29 10" />
      <path d="m116 89 8 3m-16 15 8 3m-16 15 8 3m-6-71 24 9m19-28 12 5" className="sketch-detail" />
    </>
  ),
  furnace: (
    <>
      <path d="m61 78 62-25 58 28-63 27Z" />
      <path d="M61 78v50l57 29 63-28V81M118 108v49" />
      <path d="m93 64 1-40 30-12 29 14v41m-59-43 30 14 29-12m-29 12v39m-22-51 22-8 21 9-21 8Z" />
      <path d="m77 99 25 12v33l-25-12Z" />
      <path
        d="m129 114 40-18m-40 32 40-18m-40 32 40-18M68 91l44 22m-5-40 9 4"
        className="sketch-detail"
      />
    </>
  ),
  workbench: (
    <>
      <path d="m40 72 111-37 55 31-112 39Z" />
      <path d="M40 72v12l54 30 112-39v-9M94 105v9M51 90v46l10 5v-45m27 16v39l10 5v-44m93-31v43l10-4V78M61 119l27 15m10 7 93-32" />
      <path
        d="m68 61 13-19 17-6 12 8-7 17-14 6m34-10 25-9 13 8-25 9m14 16 25-9"
        className="sketch-detail"
      />
    </>
  ),
};

export function projectSymbol(id: string) {
  return id === 'first-kiln' ? 'furnace' : id === 'shared-workshop' ? 'workbench' : 'component';
}

/** Fond blueprint fourni par l'utilisateur en CSS, objets SVG natifs au-dessus. */
export function PlanDrawing({ symbol, large = false }: { symbol: string; large?: boolean }) {
  if (!sketches[symbol])
    return (
      <div className={`plan-drawing ${large ? 'large' : ''}`} aria-hidden="true">
        <span className="pending-item-art">Image à venir</span>
      </div>
    );
  return (
    <div className={`plan-drawing ${large ? 'large' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 240 170" fill="none" focusable="false">
        <g className="plan-guides" stroke="currentColor" strokeWidth=".7">
          <path d="M120 6v158M14 87h212" strokeDasharray="3 6" />
          <path d="M20 30V16h14m172 0h14v14M20 140v14h14m172 0h14v-14" />
          <circle cx="120" cy="87" r="67" strokeDasharray="2 7" />
        </g>
        <g
          className="object-sketch"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {sketches[symbol] ?? (
            <>
              <path d="m65 60 55-27 55 27v58l-55 27-55-27Z" />
              <path d="m65 60 55 28 55-28m-55 28v57" />
              <circle cx="120" cy="61" r="13" />
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
