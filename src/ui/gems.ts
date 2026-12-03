interface GemStyle {
  base: string;
  light: string;
  dark: string;
}

const GEMS: GemStyle[] = [
  { base: '#ef4455', light: '#ffa3ad', dark: '#8f0f22' },
  { base: '#35c46f', light: '#9ff0bd', dark: '#0e6b35' },
  { base: '#4a86f7', light: '#aecbff', dark: '#173f9b' },
  { base: '#f5b625', light: '#ffe08a', dark: '#9c6504' },
  { base: '#a75df2', light: '#d9b3ff', dark: '#5a1f96' },
  { base: '#2fd3d3', light: '#a8f8f3', dark: '#0b7a7e' },
];

const SHAPES: string[] = [
  '<polygon points="50,4 96,50 50,96 4,50"/>',
  '<polygon points="32,6 68,6 94,32 94,68 68,94 32,94 6,68 6,32"/>',
  '<path d="M50 4 L90 34 L74 88 L26 88 L10 34 Z"/>',
  '<polygon points="50,3 61,36 96,36 68,57 78,92 50,71 22,92 32,57 4,36 39,36"/>',
  '<circle cx="50" cy="50" r="44"/>',
  '<polygon points="50,5 89,27 89,73 50,95 11,73 11,27"/>',
];

// Один и тот же камень рисуется на доске десятки раз: id градиента обязан
// быть уникальным, иначе `<defs>` дублируются и браузер может взять чужой.
let gradientSeq = 0;

export function gemSvg(index: number): string {
  const i = ((index % GEMS.length) + GEMS.length) % GEMS.length;
  const gem = GEMS[i];
  const shape = SHAPES[i];
  const id = `gem-grad-${gradientSeq++}`;
  return `<svg viewBox="0 0 100 100" class="gem-svg" aria-hidden="true">
    <defs>
      <radialGradient id="${id}" cx="34%" cy="26%" r="82%">
        <stop offset="0%" stop-color="${gem.light}"/>
        <stop offset="55%" stop-color="${gem.base}"/>
        <stop offset="100%" stop-color="${gem.dark}"/>
      </radialGradient>
    </defs>
    <g fill="url(#${id})" stroke="${gem.dark}" stroke-width="2.5">${shape}</g>
    <ellipse cx="38" cy="30" rx="15" ry="8" fill="#ffffff" opacity="0.4" transform="rotate(-28 38 30)"/>
    <ellipse cx="64" cy="74" rx="11" ry="5" fill="#ffffff" opacity="0.14"/>
  </svg>`;
}

export function jellySvg(): string {
  return `<span class="jelly-mark">✦</span>`;
}
