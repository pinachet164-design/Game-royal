export const BOARD_SIZE = 8;
export const LEVEL_COUNT = 100;

export type Objective =
  | { kind: 'jelly' }
  | { kind: 'collect'; color: number; count: number }
  | { kind: 'box' }
  | { kind: 'chain' };

export interface Level {
  id: number;
  chapter: number;
  moves: number;
  colors: number;
  jelly: number[];
  chains: number[];
  boxes: number[];
  objectives: Objective[];
  starScores: [number, number, number];
}

export const CHAPTERS = [
  { title: 'Королевский сад', icon: '🌷' },
  { title: 'Парадные залы', icon: '🏰' },
  { title: 'Ледяные галереи', icon: '❄️' },
  { title: 'Подземелья дракона', icon: '🐉' },
  { title: 'Тронный зал', icon: '👑' },
];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function jellyPattern(kind: number, layers: number, rng: () => number): number[] {
  const cells = new Array<number>(BOARD_SIZE * BOARD_SIZE).fill(0);
  const set = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) return;
    cells[y * BOARD_SIZE + x] = layers;
  };

  if (kind === 0) {
    for (const y of [2, 3, 4, 5]) for (let x = 1; x < 7; x++) set(x, y);
  } else if (kind === 1) {
    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) if ((x + y) % 2 === 0) set(x, y);
    }
  } else if (kind === 2) {
    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        if (Math.abs(x - 3.5) + Math.abs(y - 3.5) <= 3.5) set(x, y);
      }
    }
  } else if (kind === 3) {
    for (const [cx, cy] of [[1, 1], [5, 1], [1, 5], [5, 5]]) {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) set(cx + x, cy + y);
    }
  } else if (kind === 4) {
    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        const ring = Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5));
        if (ring >= 1.5 && ring <= 3.5) set(x, y);
      }
    }
  } else if (kind === 5) {
    for (let i = 1; i < 7; i++) {
      set(i, 3);
      set(i, 4);
      set(3, i);
      set(4, i);
    }
  } else {
    for (let i = 0; i < 26; i++) {
      set(Math.floor(rng() * BOARD_SIZE), Math.floor(rng() * BOARD_SIZE));
    }
  }

  return cells;
}

function chainPattern(count: number, rng: () => number): number[] {
  const cells = new Array<number>(BOARD_SIZE * BOARD_SIZE).fill(0);
  const candidates: number[] = [];
  for (let y = 1; y < BOARD_SIZE - 1; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) candidates.push(y * BOARD_SIZE + x);
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  const rows = new Map<number, number>();
  let placed = 0;
  for (const idx of candidates) {
    if (placed >= count) break;
    const row = Math.floor(idx / BOARD_SIZE);
    if ((rows.get(row) ?? 0) >= 3) continue;
    rows.set(row, (rows.get(row) ?? 0) + 1);
    cells[idx] = 1;
    placed++;
  }
  return cells;
}

function boxPattern(kind: number): number[] {
  const cells = new Array<number>(BOARD_SIZE * BOARD_SIZE).fill(0);
  const set = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) return;
    cells[y * BOARD_SIZE + x] = 1;
  };

  if (kind === 0) {
    for (const [cx, cy] of [[1, 2], [5, 4]]) {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) set(cx + x, cy + y);
    }
  } else if (kind === 1) {
    for (let x = 2; x < 6; x++) {
      set(x, 3);
      set(x, 4);
    }
  } else if (kind === 2) {
    for (const [x, y] of [[3, 3], [4, 3], [3, 4], [4, 4], [0, 0], [7, 7]]) set(x, y);
  } else if (kind === 3) {
    for (const y of [1, 3, 5]) {
      set(0, y);
      set(7, y);
    }
  } else if (kind === 4) {
    for (const [x, y] of [[1, 1], [6, 1], [1, 6], [6, 6], [3, 0], [4, 7]]) set(x, y);
  } else {
    for (const [x, y] of [[2, 2], [5, 2], [2, 5], [5, 5], [0, 3], [7, 4]]) set(x, y);
  }

  return cells;
}

/**
 * Пороги звёзд: [1★, 2★, 3★] для каждого уровня.
 * Сняты стендом баланса по 60 партиям на уровень (бот играет через findHint):
 * 2★ — медиана очков победных партий, 3★ — их 80-й процентиль, но не выше
 * полутора медиан: иначе редкий каскадный выброс делал бы цель призрачной.
 * 1★ — 55% медианы, её берёт почти любая победа. Для уровней, которые бот
 * не прошёл ни разу, взяты медиана и 80-й процентиль всех партий.
 */
const STAR_SCORES: [number, number, number][] = [
  [1500, 2720, 4060], [1250, 2280, 3420], [1610, 2920, 3940], [7470, 13580, 17440], [3430, 6240, 7500],
  [6150, 11180, 16040], [1840, 3340, 4840], [6480, 11780, 17140], [3800, 6900, 9360], [3590, 6520, 9780],
  [2090, 3800, 4920], [3320, 6040, 8160], [5980, 10880, 14520], [3530, 6420, 8480], [2380, 4320, 5900],
  [3880, 7060, 9280], [3600, 6540, 9780], [8110, 14740, 18020], [2460, 4480, 6260], [5530, 10060, 13300],
  [2400, 4360, 5940], [5290, 9620, 10200], [1900, 3460, 4400], [3100, 5640, 7000], [4610, 8380, 8480],
  [2350, 4280, 6280], [2770, 5040, 6460], [2780, 5060, 5880], [4710, 8560, 10760], [2570, 4680, 6220],
  [2480, 4500, 5680], [4650, 8460, 10120], [3320, 6040, 7760], [4360, 7920, 10640], [2860, 5200, 6160],
  [5030, 9140, 10240], [2840, 5160, 6780], [3200, 5820, 7500], [3110, 5660, 7280], [2350, 4280, 6420],
  [5340, 9700, 9820], [4330, 7880, 10340], [2880, 5240, 6220], [4610, 8380, 10220], [4950, 9000, 11320],
  [6120, 11120, 13600], [2710, 4920, 6080], [8210, 14920, 16300], [4760, 8660, 10340], [6940, 12620, 12720],
  [3150, 5720, 7100], [4500, 8180, 10380], [5890, 10700, 12180], [4380, 7960, 9680], [3180, 5780, 7160],
  [4950, 9000, 11020], [6020, 10940, 14040], [4540, 8260, 10380], [3620, 6580, 7700], [5430, 9880, 9980],
  [4330, 7880, 11060], [5970, 10860, 12480], [3060, 5560, 6660], [8060, 14660, 14760], [4910, 8920, 11580],
  [4770, 8680, 10620], [3330, 6060, 7220], [4610, 8380, 9840], [6230, 11320, 14360], [5150, 9360, 11140],
  [3530, 6420, 7400], [4960, 9020, 10860], [5510, 10020, 11620], [7050, 12820, 12920], [3450, 6280, 7660],
  [6270, 11400, 13180], [5020, 9120, 11000], [5480, 9960, 10060], [4110, 7480, 8340], [5230, 9500, 11500],
  [6610, 12020, 14380], [4930, 8960, 11120], [3700, 6720, 7700], [4730, 8600, 10620], [7210, 13100, 13200],
  [4810, 8740, 9920], [3550, 6460, 7640], [9310, 16920, 17020], [4850, 8820, 11080], [7450, 13540, 14200],
  [3730, 6780, 7840], [6840, 12440, 12540], [4870, 8860, 10500], [5070, 9220, 11700], [4110, 7480, 9180],
  [4740, 8620, 9600], [5350, 9720, 14580], [4840, 8800, 11200], [4380, 7960, 9700], [4990, 9080, 11340],
];

function starScoresFor(id: number): [number, number, number] {
  return STAR_SCORES[id - 1] ?? [1600, 2400, 3400];
}

const cache = new Map<number, Level>();

export function getLevel(id: number): Level {
  const cached = cache.get(id);
  if (cached) return cached;

  const chapter = Math.min(CHAPTERS.length - 1, Math.floor((id - 1) / 20));
  const pos = (id - 1) % 20;
  const colors = chapter >= 1 ? 6 : 5;
  const rng = mulberry32(id * 7919 + 17);

  let moves = 24 + chapter * 2;
  let jelly = new Array<number>(BOARD_SIZE * BOARD_SIZE).fill(0);

  const wantJelly = id >= 4 && pos % 4 !== 2;
  let wantCollect = !wantJelly;
  if (id <= 3) wantCollect = true;
  if (pos % 3 === 0) wantCollect = true;

  if (wantJelly) {
    const layers = chapter >= 2 ? 2 : 1;
    jelly = jellyPattern(id % 7, layers, rng);
    if (!jelly.some((value) => value > 0)) jelly = jellyPattern(0, layers, rng);
  }

  const chainCount = id >= 22 ? Math.min(15, 4 + Math.floor((id - 22) / 5)) : 0;
  const chains = chainCount > 0 ? chainPattern(chainCount, rng) : new Array<number>(BOARD_SIZE * BOARD_SIZE).fill(0);
  const boxes =
    id >= 42 ? boxPattern((id + chapter) % 6) : new Array<number>(BOARD_SIZE * BOARD_SIZE).fill(0);

  for (let i = 0; i < boxes.length; i++) if (boxes[i] > 0) chains[i] = 0;

  const hasBoxes = boxes.some((value) => value > 0);
  const hasChains = chains.some((value) => value > 0);

  const objectives: Objective[] = [];
  if (wantJelly) objectives.push({ kind: 'jelly' });
  if (hasBoxes) objectives.push({ kind: 'box' });
  else if (hasChains && id % 3 === 0) objectives.push({ kind: 'chain' });

  if (wantCollect && objectives.length < 3) {
    const color = (id * 3 + 1) % colors;
    const count = Math.min(45, 12 + Math.floor(pos / 2) + chapter * 3);
    objectives.push({ kind: 'collect', color, count });
  }
  if (objectives.length === 0) {
    objectives.push({ kind: 'collect', color: (id * 3 + 1) % colors, count: 18 });
  }

  if (wantJelly) moves += 2;
  if (hasChains) moves += 2;
  if (hasBoxes) moves += 4;

  const level: Level = {
    id,
    chapter,
    moves,
    colors,
    jelly,
    chains,
    boxes,
    objectives,
    starScores: starScoresFor(id),
  };
  cache.set(id, level);
  return level;
}

export function chapterOf(id: number): number {
  return Math.min(CHAPTERS.length - 1, Math.floor((id - 1) / 20));
}
