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
 * Считаются по «звёздному счёту» (см. game/scoring.ts): база партии плюс салют
 * не больше 40% базы, чтобы звёзды решала игра, а не число оставшихся ходов.
 * Сняты стендом баланса по 60 партиям на уровень (бот играет через findHint):
 * 2★ — медиана звёздного счёта победных партий, 3★ — их 80-й процентиль, но
 * не выше полутора медиан: иначе редкий каскадный выброс делал бы цель
 * призрачной. 1★ — 55% медианы, её берёт почти любая победа. Для уровней,
 * которые бот не прошёл ни разу, взяты медиана и 80-й процентиль всех партий.
 */
const STAR_SCORES: [number, number, number][] = [
  [1940, 3530, 5290], [1770, 3220, 4830], [2420, 4400, 6360], [8780, 15960, 21660], [4800, 8740, 12990],
  [7900, 14360, 17940], [2710, 4930, 6920], [8610, 15650, 18740], [4990, 9070, 12150], [5410, 9830, 14420],
  [2710, 4930, 7390], [5160, 9380, 14070], [7930, 14420, 17660], [5110, 9300, 12150], [3280, 5960, 8620],
  [5100, 9270, 12660], [5270, 9580, 12770], [8580, 15600, 21080], [4030, 7340, 9210], [7360, 13380, 17980],
  [3440, 6260, 8200], [4900, 8900, 12120], [2760, 5010, 6550], [4190, 7620, 9520], [6450, 11720, 13020],
  [3360, 6100, 8370], [3900, 7080, 8780], [3710, 6740, 8480], [6190, 11260, 13500], [4370, 7940, 10000],
  [3290, 5980, 7640], [6680, 12140, 14240], [4340, 7900, 9920], [5070, 9210, 10280], [3800, 6920, 9270],
  [6710, 12200, 13190], [3800, 6920, 9270], [4310, 7840, 10120], [4380, 7960, 9600], [3680, 6690, 8790],
  [5780, 10500, 12860], [6130, 11140, 13420], [3620, 6580, 8570], [5910, 10740, 13200], [6410, 11650, 13880],
  [6370, 11580, 14180], [4000, 7280, 8150], [6670, 12120, 16920], [6140, 11170, 13140], [6240, 11340, 13500],
  [4130, 7500, 9660], [6670, 12120, 14500], [6510, 11840, 14220], [6110, 11100, 12990], [4810, 8740, 10670],
  [6360, 11560, 13270], [6370, 11580, 13940], [6440, 11700, 13600], [4990, 9070, 10810], [6360, 11560, 13680],
  [5980, 10860, 12700], [7180, 13060, 15620], [4510, 8200, 9410], [6790, 12340, 14820], [6020, 10950, 14420],
  [6610, 12020, 14380], [4760, 8650, 10390], [6490, 11800, 13320], [7160, 13020, 14540], [6280, 11420, 14780],
  [4880, 8880, 10560], [6470, 11760, 13830], [6730, 12240, 14340], [6950, 12640, 15680], [5510, 10020, 11310],
  [7470, 13580, 14800], [6580, 11960, 14100], [6920, 12580, 16140], [5510, 10020, 11310], [6820, 12400, 13780],
  [7520, 13680, 16340], [6210, 11280, 14200], [4870, 8850, 10080], [6530, 11880, 14000], [8610, 15660, 19000],
  [6900, 12540, 15290], [4930, 8960, 10750], [6340, 11520, 15760], [6340, 11540, 14140], [6830, 12420, 15080],
  [5420, 9860, 11180], [9300, 16910, 20940], [6640, 12080, 14670], [6850, 12460, 14980], [5740, 10440, 12180],
  [6900, 12540, 14670], [8090, 14700, 16320], [6970, 12680, 15760], [5820, 10580, 12240], [7010, 12740, 14780],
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
