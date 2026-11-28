export interface SceneFrame {
  who: string;
  text: string;
}

export interface Scene {
  title: string;
  frames: SceneFrame[];
}

export const STORY: Scene[] = [
  {
    title: 'Королевский сад',
    frames: [
      {
        who: 'Королева Аврора',
        text: 'Сад снова зацвёл! Но кто-то раскидал самоцветы по всем клумбам…',
      },
      {
        who: 'Кот-Маркиз',
        text: 'Мяу. Это не я. Я только спал на розах. Честное маркизское.',
      },
      {
        who: 'Сэр Бертран',
        text: 'Ваше Величество, соберите камни — и сад вспомнит свой прежний блеск!',
      },
      {
        who: 'Королева Аврора',
        text: 'Тогда начнём. Royal Family не отступает!',
      },
    ],
  },
  {
    title: 'Парадные залы',
    frames: [
      {
        who: 'Королева Аврора',
        text: 'Парадные залы готовы к балу, но люстры погасли, а двери заперты.',
      },
      {
        who: 'Сэр Бертран',
        text: 'Цепи на решётках! Кто-то очень не хотел пускать нас внутрь.',
      },
      {
        who: 'Кот-Маркиз',
        text: 'Разбейте цепи камнями — а я проверю, что за ними. На вкус.',
      },
      {
        who: 'Королева Аврора',
        text: 'Сначала бал, Маркиз. Сокровища — после.',
      },
    ],
  },
  {
    title: 'Ледяные галереи',
    frames: [
      {
        who: 'Королева Аврора',
        text: 'Мороз сковал галереи до самого трона. Каждый шаг звенит.',
      },
      {
        who: 'Сэр Бертран',
        text: 'Под камнями лёд — разбейте узор, и корка треснет.',
      },
      {
        who: 'Кот-Маркиз',
        text: 'Мои лапы. Мои бедные, очень холодные лапы.',
      },
      {
        who: 'Королева Аврора',
        text: 'Дыши глубже, мой храбрый кот. Мы растопим этот лёд.',
      },
    ],
  },
  {
    title: 'Подземелья дракона',
    frames: [
      {
        who: 'Дракон Пых',
        text: 'Фырр! Кто посмел спуститься в мои подземелья без приглашения?',
      },
      {
        who: 'Сэр Бертран',
        text: 'Мы пришли за королевским сердцем, Пых. И за печеньем.',
      },
      {
        who: 'Дракон Пых',
        text: 'Печенье в ящиках. Сдвиньте их и докажите, что вы не просто завтрак.',
      },
      {
        who: 'Королева Аврора',
        text: 'Ящики, цепи, дракон — Royal Family справится со всем.',
      },
    ],
  },
  {
    title: 'Тронный зал',
    frames: [
      {
        who: 'Королева Аврора',
        text: 'Вот он. Тронный зал — сердце королевства.',
      },
      {
        who: 'Кот-Маркиз',
        text: 'И самое уютное место для сна, замечу без ложной скромности.',
      },
      {
        who: 'Сэр Бертран',
        text: 'Последний рывок, Ваше Величество!',
      },
      {
        who: 'Королева Аврора',
        text: 'Royal Family — вперёд!',
      },
    ],
  },
];

interface Palette {
  skyTop: string;
  skyBottom: string;
  hill: string;
  hill2: string;
  stone: string;
  stoneDark: string;
  roof: string;
  glow: string;
  accent: string;
  extra: string;
}

const PALETTES: Palette[] = [
  {
    skyTop: '#ffe9b8',
    skyBottom: '#f8a97d',
    hill: '#4b8255',
    hill2: '#2f5c3c',
    stone: '#f6dc9c',
    stoneDark: '#c9a45c',
    roof: '#c9428b',
    glow: '#fff4c8',
    accent: '#ff7aa2',
    extra: '🌷',
  },
  {
    skyTop: '#ffd9ad',
    skyBottom: '#a85f86',
    hill: '#5b3d6e',
    hill2: '#3a2450',
    stone: '#f0d6a4',
    stoneDark: '#b98f56',
    roof: '#7a3f9e',
    glow: '#ffe8a8',
    accent: '#ffd36e',
    extra: '🕯️',
  },
  {
    skyTop: '#d9ecff',
    skyBottom: '#6f8ec6',
    hill: '#8fb6df',
    hill2: '#5f83b3',
    stone: '#e6f3ff',
    stoneDark: '#a9c4e0',
    roof: '#3f6cb0',
    glow: '#ffffff',
    accent: '#a8e0ff',
    extra: '❄️',
  },
  {
    skyTop: '#5a2a2a',
    skyBottom: '#1d0f14',
    hill: '#3b1f1b',
    hill2: '#26120f',
    stone: '#6b4a3a',
    stoneDark: '#43291f',
    roof: '#a8372c',
    glow: '#ff8a3d',
    accent: '#ffb04a',
    extra: '🔥',
  },
  {
    skyTop: '#ffe6a8',
    skyBottom: '#7b3fa0',
    hill: '#4a2a6e',
    hill2: '#2d1747',
    stone: '#ffe9b8',
    stoneDark: '#c9a45c',
    roof: '#b5347b',
    glow: '#fffbe0',
    accent: '#ffd36e',
    extra: '👑',
  },
];

export function scenerySvg(chapter: number): string {
  const i = Math.max(0, Math.min(PALETTES.length - 1, chapter));
  const p = PALETTES[i];
  const sky = `scene-sky-${i}`;
  const glow = `scene-glow-${i}`;
  const windows = [138, 158, 232, 252]
    .map((x) => `<rect x="${x}" y="146" width="8" height="16" rx="3" fill="${p.glow}" opacity="0.85"/>`)
    .join('');
  const stars = Array.from({ length: 26 }, (_, k) => {
    const x = ((k * 97) % 390) + 5;
    const y = ((k * 53) % 110) + 8;
    return `<circle cx="${x}" cy="${y}" r="${k % 4 === 0 ? 1.7 : 1}" fill="#fff" opacity="${i >= 3 ? 0.55 : 0.32}"/>`;
  }).join('');

  return `<svg class="scene-svg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p.skyTop}"/>
        <stop offset="100%" stop-color="${p.skyBottom}"/>
      </linearGradient>
      <radialGradient id="${glow}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${p.glow}" stop-opacity="0.9"/>
        <stop offset="100%" stop-color="${p.glow}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="400" height="260" fill="url(#${sky})"/>
    ${stars}
    <circle cx="306" cy="58" r="52" fill="url(#${glow})"/>
    <circle cx="306" cy="58" r="24" fill="${p.glow}" opacity="0.92"/>
    <path d="M-10 168 Q 90 122 200 160 T 410 152 L410 260 L-10 260Z" fill="${p.hill}"/>
    <path d="M-10 198 Q 120 164 240 194 T 410 186 L410 260 L-10 260Z" fill="${p.hill2}"/>
    <g>
      <rect x="118" y="122" width="164" height="86" fill="${p.stone}"/>
      <rect x="118" y="122" width="164" height="86" fill="none" stroke="${p.stoneDark}" stroke-width="2" opacity="0.6"/>
      <g fill="${p.stone}">
        <rect x="112" y="110" width="22" height="16"/>
        <rect x="146" y="110" width="22" height="16"/>
        <rect x="232" y="110" width="22" height="16"/>
        <rect x="266" y="110" width="22" height="16"/>
      </g>
      <rect x="146" y="66" width="34" height="60" fill="${p.stone}"/>
      <polygon points="142,68 163,26 184,68" fill="${p.roof}"/>
      <rect x="220" y="66" width="34" height="60" fill="${p.stone}"/>
      <polygon points="216,68 237,26 258,68" fill="${p.roof}"/>
      <rect x="160" y="36" width="3" height="18" fill="${p.stoneDark}"/>
      <polygon points="163,36 177,41 163,46" fill="${p.accent}"/>
      <rect x="234" y="36" width="3" height="18" fill="${p.stoneDark}"/>
      <polygon points="237,36 251,41 237,46" fill="${p.accent}"/>
      <path d="M186 208 L186 174 Q 200 152 214 174 L214 208 Z" fill="${p.stoneDark}"/>
      <circle cx="207" cy="190" r="3" fill="${p.glow}"/>
      ${windows}
      <rect x="112" y="204" width="176" height="6" rx="3" fill="${p.stoneDark}" opacity="0.7"/>
    </g>
    <text x="34" y="238" font-size="26">${p.extra}</text>
    <text x="352" y="240" font-size="22">${p.extra}</text>
  </svg>`;
}
