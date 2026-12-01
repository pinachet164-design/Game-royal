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
 * Считаются по единственному счёту партии (см. game/scoring.ts): очки игры
 * плюс очки за непотраченные ходы — по среднему сыгранному ходу этой партии.
 * Это ровно то число, которое игрок видит на табло и в модалке победы.
 * Сняты стендом баланса (scripts/balance.ts) по 60 партиям на уровень: бот
 * играет через findHint, но в 35% ходов берёт случайный допустимый, как живой
 * игрок. 2★ — медиана счёта победных партий, 3★ — их 80-й процентиль, но не
 * выше полутора медиан: иначе редкий каскадный выброс делал бы цель призрачной.
 * 1★ — 55% медианы, её берёт почти любая победа. Для уровней, где бот выиграл
 * меньше 10% партий, взяты медиана и 80-й процентиль всех партий.
 */
const STAR_SCORES: [number, number, number][] = [
  [6006, 10920, 16380], [6072, 11040, 16560], [6039, 10980, 16470], [9081, 16510, 22975], [9213, 16751, 24886],
  [9043, 16442, 23920], [5610, 10200, 15300], [8580, 15600, 22661], [8320, 15127, 22691], [7409, 13470, 20205],
  [5940, 10800, 16200], [7484, 13607, 20411], [7760, 14109, 21164], [6777, 12322, 18483], [6160, 11200, 16560],
  [7804, 14189, 21284], [7055, 12827, 19241], [10350, 18819, 23747], [7084, 12880, 19320], [8866, 16120, 24180],
  [4229, 7689, 10720], [4620, 8400, 11100], [4636, 8429, 12320], [4493, 8169, 12240], [6042, 10986, 12360],
  [4368, 7941, 10600], [4363, 7933, 10687], [4747, 8631, 12947], [4785, 8700, 11929], [4419, 8035, 10480],
  [4209, 7653, 11028], [4081, 7420, 8940], [4749, 8635, 11325], [6571, 11948, 13382], [4171, 7583, 11157],
  [5250, 9545, 10841], [5115, 9300, 12327], [4476, 8139, 11753], [4530, 8237, 12356], [4470, 8127, 11700],
  [5919, 10761, 12052], [5919, 10762, 13426], [5440, 9891, 13524], [6292, 11440, 14376], [6378, 11596, 12988],
  [5148, 9360, 12020], [5279, 9598, 14397], [5126, 9320, 12140], [6412, 11658, 13405], [5489, 9980, 11900],
  [5464, 9934, 14901], [5643, 10260, 11901], [5555, 10100, 12660], [6382, 11603, 14640], [5548, 10087, 13430],
  [6172, 11222, 13930], [5467, 9940, 12160], [6776, 12320, 15447], [5416, 9848, 12634], [5302, 9640, 12900],
  [6989, 12707, 15680], [7708, 14015, 15697], [5605, 10191, 14640], [5676, 10320, 12440], [6541, 11892, 14216],
  [6332, 11513, 15960], [5333, 9696, 12825], [6916, 12575, 16758], [7504, 13644, 17393], [6758, 12287, 15332],
  [5495, 9990, 14788], [6227, 11321, 14440], [6688, 12160, 14553], [5654, 10280, 11640], [5900, 10728, 14243],
  [7972, 14494, 16233], [6688, 12160, 14317], [5874, 10680, 12780], [5598, 10179, 12796], [7447, 13540, 15434],
  [6094, 11080, 14695], [7187, 13067, 16143], [5830, 10600, 15411], [7025, 12772, 15960], [6358, 11560, 13800],
  [6254, 11371, 14259], [6290, 11436, 15464], [6072, 11040, 13000], [6204, 11280, 16000], [5885, 10700, 12080],
  [5557, 10104, 13024], [6182, 11240, 14560], [6395, 11627, 14317], [6864, 12480, 15323], [6441, 11710, 15010],
  [6741, 12257, 16305], [6160, 11200, 13540], [6668, 12123, 16568], [5996, 10901, 13950], [7099, 12907, 16951],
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
