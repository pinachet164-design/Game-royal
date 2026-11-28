export interface HallTheme {
  /** Верхнее свечение фона. */
  top: string;
  /** Базовый цвет королевства. */
  deep: string;
  /** Акцент зала. */
  accent: string;
}

export interface HallReward {
  coins: number;
  chests: number;
}

export interface Hall {
  id: number;
  name: string;
  icon: string;
  cost: number;
  blurb: string;
  theme: HallTheme;
  reward: HallReward;
}

export const HALLS: Hall[] = [
  {
    id: 1,
    name: 'Розовый сад',
    icon: '🌷',
    cost: 4,
    blurb: 'Клумбы снова цветут, а над замком плывёт тёплый закат.',
    theme: { top: '#ff8cc6', deep: '#240f34', accent: '#ffb3d9' },
    reward: { coins: 80, chests: 0 },
  },
  {
    id: 2,
    name: 'Бальный зал',
    icon: '🕯️',
    cost: 8,
    blurb: 'Люстры зажжены, паркет натёрт — королевство готово к балу.',
    theme: { top: '#ffbe72', deep: '#2a1327', accent: '#ffd79a' },
    reward: { coins: 120, chests: 0 },
  },
  {
    id: 3,
    name: 'Оранжерея',
    icon: '🌿',
    cost: 13,
    blurb: 'Стеклянный купол полон зелени, а в горшках прячутся сокровища.',
    theme: { top: '#8ef0b6', deep: '#0f2620', accent: '#b8ffd6' },
    reward: { coins: 160, chests: 1 },
  },
  {
    id: 4,
    name: 'Ледяная галерея',
    icon: '❄️',
    cost: 18,
    blurb: 'Мороз отступил, и зеркала снова отражают северное сияние.',
    theme: { top: '#9fd8ff', deep: '#101d33', accent: '#d4ecff' },
    reward: { coins: 220, chests: 0 },
  },
  {
    id: 5,
    name: 'Подземелья дракона',
    icon: '🔥',
    cost: 24,
    blurb: 'Дракон Пых греет залы, а его кладовая делится с друзьями.',
    theme: { top: '#ff7a45', deep: '#24100f', accent: '#ffbe8a' },
    reward: { coins: 300, chests: 1 },
  },
  {
    id: 6,
    name: 'Тронный зал',
    icon: '👑',
    cost: 30,
    blurb: 'Золото, бархат и королевский свет — сердце королевства сияет.',
    theme: { top: '#ffd96e', deep: '#2a1038', accent: '#fff0b8' },
    reward: { coins: 420, chests: 2 },
  },
];

export function hallById(id: number): Hall | undefined {
  return HALLS.find((hall) => hall.id === id);
}

export function hallRewardLine(hall: Hall): string {
  return hall.reward.chests > 0
    ? `🪙 +${hall.reward.coins} · 🎁 +${hall.reward.chests}`
    : `🪙 +${hall.reward.coins}`;
}
