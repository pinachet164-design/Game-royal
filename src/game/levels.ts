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
 * Сняты стендом баланса по 60 партиям на уровень (бот играет через findHint)
 * с учётом финального салюта: неиспользованные ходы взрываются бомбами и
 * добавляют очки, поэтому пороги заметно выше прежних.
 * 2★ — медиана очков победных партий, 3★ — их 80-й процентиль, но не выше
 * полутора медиан: иначе редкий каскадный выброс делал бы цель призрачной.
 * 1★ — 55% медианы, её берёт почти любая победа. Для уровней, которые бот
 * не прошёл ни разу, взяты медиана и 80-й процентиль всех партий.
 */
const STAR_SCORES: [number, number, number][] = [
  [6050, 11000, 14840], [6050, 11000, 15640], [6090, 11080, 13860], [8780, 15960, 21700], [7630, 13880, 17180],
  [8690, 15800, 18880], [6580, 11960, 15720], [9190, 16700, 20040], [7670, 13940, 17640], [7870, 14300, 17400],
  [6310, 11480, 14440], [8060, 14660, 19540], [8640, 15700, 19420], [7620, 13860, 17840], [6730, 12240, 15960],
  [8150, 14820, 18460], [7950, 14460, 18240], [9090, 16520, 21080], [6550, 11900, 14700], [8470, 15400, 19840],
  [4930, 8960, 10420], [5230, 9500, 12260], [4620, 8400, 10320], [5350, 9720, 11020], [6450, 11720, 13380],
  [5530, 10060, 11820], [4910, 8920, 10580], [5230, 9500, 11240], [6220, 11300, 13500], [5670, 10300, 12260],
  [4730, 8600, 11260], [6680, 12140, 14240], [5260, 9560, 10900], [5450, 9900, 11940], [5170, 9400, 11140],
  [6710, 12200, 13900], [5160, 9380, 10720], [5070, 9220, 11760], [4980, 9060, 10320], [5210, 9480, 11060],
  [5780, 10500, 12860], [6510, 11840, 14520], [5620, 10220, 12860], [6410, 11660, 14240], [6620, 12040, 14340],
  [6370, 11580, 14180], [5750, 10460, 12120], [6670, 12120, 16920], [6940, 12620, 16180], [6240, 11340, 13500],
  [5890, 10700, 12880], [6960, 12660, 16000], [6510, 11840, 14220], [6720, 12220, 14000], [6250, 11360, 12780],
  [7010, 12740, 14860], [6370, 11580, 13940], [7120, 12940, 14460], [6010, 10920, 12900], [6360, 11560, 13680],
  [6990, 12700, 15620], [7710, 14020, 17860], [6440, 11700, 13640], [6790, 12340, 14820], [6990, 12700, 15820],
  [7280, 13240, 15480], [6310, 11480, 14000], [6960, 12660, 14260], [7370, 13400, 15160], [6940, 12620, 15320],
  [6170, 11220, 13220], [7370, 13400, 15780], [7350, 13360, 14760], [6950, 12640, 15680], [6570, 11940, 13220],
  [7610, 13840, 15700], [6860, 12480, 15340], [6920, 12580, 16140], [6370, 11580, 13380], [7120, 12940, 15660],
  [7520, 13680, 16340], [7710, 14020, 15900], [6490, 11800, 13440], [7280, 13240, 16080], [8610, 15660, 19000],
  [7720, 14040, 16700], [6520, 11860, 14320], [6340, 11520, 15760], [7630, 13880, 16000], [6830, 12420, 15140],
  [7060, 12840, 14720], [9340, 16980, 20940], [7080, 12880, 16000], [7240, 13160, 16040], [6970, 12680, 14800],
  [7810, 14200, 16060], [8090, 14700, 16320], [7650, 13900, 15860], [6730, 12240, 15100], [7210, 13100, 16020],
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
