import { Axe, Box, BrickWall, Layers3, Mountain, TreePine } from 'lucide-react';

export function ItemArt({ symbol, small = false }: { symbol: string; small?: boolean }) {
  const Icon = (
    {
      wood: TreePine,
      stone: Mountain,
      clay: Layers3,
      plank: Layers3,
      tool: Axe,
      brick: BrickWall,
    } as Record<string, typeof Box>
  )[symbol];
  if (!Icon)
    return <span className={`item-art pending-art ${small ? 'small' : ''}`} aria-hidden="true" />;
  return (
    <span className={`item-art art-${symbol} ${small ? 'small' : ''}`}>
      <Icon strokeWidth={1.25} aria-hidden="true" />
    </span>
  );
}

export function WorldIllustration() {
  return (
    <div className="world-illustration" aria-hidden="true">
      <svg viewBox="0 0 530 330" fill="none">
        <defs>
          <pattern
            id="grid"
            width="32"
            height="18.5"
            patternUnits="userSpaceOnUse"
            patternTransform="matrix(1 .58 -1 .58 265 0)"
          >
            <path d="M32 0H0V18.5" stroke="#bdb9a9" strokeWidth=".6" />
          </pattern>
          <linearGradient
            id="island"
            x1="100"
            y1="220"
            x2="400"
            y2="280"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#ebe7d9" />
            <stop offset="1" stopColor="#d7d3c3" />
          </linearGradient>
        </defs>
        <ellipse cx="272" cy="267" rx="180" ry="36" fill="#ccc7b6" opacity=".18" />
        <path d="M45 205 272 72 495 202 268 335Z" fill="url(#grid)" opacity=".55" />
        <path d="m91 193 178-101 177 102v23L268 319 91 216Z" fill="#d6d2c2" />
        <path d="m91 193 178-101 177 102-178 102Z" fill="url(#island)" stroke="#c7c1af" />
        <path d="M268 296v23M91 205l177 102 178-101" stroke="#b7b09d" />
        <path d="m118 194 151-87 151 87-151 87Z" fill="url(#grid)" />
        <path d="m223 168 52-30 55 32-54 31Z" fill="#e9b38d" stroke="#865e45" />
        <path d="M223 168v67l53 30v-64Z" fill="#c78761" stroke="#865e45" />
        <path d="m276 201 54-31v63l-54 32Z" fill="#a86b4b" stroke="#865e45" />
        <path d="m232 164 43-25 46 27-44 25Z" fill="#d19a73" />
        <path d="m243 164 32-18 33 19-32 19Z" fill="#66574b" />
        <path d="M244 164v-39l32-19 32 19v40l-32 19Z" fill="#d8a27c" stroke="#865e45" />
        <path d="m244 125 32 19 32-19M276 144v40" stroke="#865e45" />
        <path d="m244 125 32-19 32 19-32 19Z" fill="#e9bc96" stroke="#865e45" />
        <path d="m253 125 23-13 23 13-23 13Z" fill="#5d5147" />
        <path d="m235 210 27 15v31l-27-15Z" fill="#554a40" />
        <path d="m242 241 4-12 5 9 3-5 5 18Z" fill="#f7a059" />
        <path
          d="m231 185 38 22m-38-8 38 22m9-1 45-26m-45 41 45-26m-45 41 45-26M257 190v14m-12-37v15m47 13v15m16-42v17"
          stroke="#8d5c42"
          opacity=".7"
        />
        <path d="M276 101V82m0-10V55m0-11V30" stroke="#a5a08e" strokeDasharray="4 5" />
        <path d="m146 213 34-20 36 20-35 20Z" fill="#b3a58d" stroke="#8a806d" />
        <path d="M146 213v13l35 20v-13m0 13 35-20v-13" fill="#9a8b73" stroke="#8a806d" />
        <path d="m156 198 17-10 28 16-17 10Z" fill="#d4ba8f" stroke="#a08a65" />
        <path d="M156 198v8l28 16v-8l17-10v8l-17 10" stroke="#a08a65" />
        <path d="m342 234 20-11 16 9-20 12Z" fill="#b9beb2" stroke="#7b8578" />
        <path d="m352 220 12-18 15 8 8 18-20 11Z" fill="#ccd0c3" stroke="#89927f" />
        <path d="m364 202 3 37m12-29-12 29" stroke="#89927f" />
        <path
          d="M164 174v-60m-18 36 18-39 18 39-18-7-18 7Zm-5-16 23-47 23 47-23-9-23 9Z"
          fill="#87917a"
          stroke="#626f5a"
        />
        <path d="M164 156v-45m0 63 10 6" stroke="#68725e" />
        <path
          d="m344 137 42 24v27m-42-51 22-12m20 36 23-13"
          stroke="#a49e8c"
          strokeDasharray="3 4"
        />
        <path d="M346 87h87m-87-4v8m87-8v8M113 253v29h81" stroke="#b4ad9b" />
        <circle cx="346" cy="87" r="3" fill="#d66b42" />
        <text x="355" y="77" fill="#8b806d" fontSize="9" fontFamily="monospace" letterSpacing="1">
          FIG. 001 / ORIGINES
        </text>
        <text x="122" y="274" fill="#8b806d" fontSize="9" fontFamily="monospace" letterSpacing="1">
          TOUT COMMENCE ICI.
        </text>
      </svg>
    </div>
  );
}
