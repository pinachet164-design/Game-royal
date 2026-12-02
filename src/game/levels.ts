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
  [4686, 8520, 13360], [5104, 9280, 16080], [4107, 7467, 13520], [13954, 25370, 33740], [8184, 14880, 21883],
  [8864, 16116, 22040], [4375, 7954, 11657], [12144, 22080, 27813], [9771, 17765, 24320], [7522, 13676, 22818],
  [4455, 8100, 15780], [8316, 15120, 19640], [8538, 15523, 20667], [7779, 14143, 20954], [4903, 8914, 15720],
  [9139, 16616, 23053], [7894, 14352, 19176], [13972, 25404, 33163], [6072, 11040, 16740], [9296, 16901, 22972],
  [4547, 8267, 10871], [6128, 11142, 13179], [3615, 6573, 9893], [4162, 7568, 11002], [7878, 14323, 16719],
  [4667, 8486, 12320], [3735, 6790, 8960], [4620, 8400, 12600], [6780, 12328, 15354], [5166, 9393, 13808],
  [3819, 6944, 8312], [8269, 15035, 18400], [4629, 8416, 11440], [6059, 11017, 15448], [3933, 7151, 9333],
  [4949, 8998, 12075], [4909, 8925, 12819], [4580, 8328, 10928], [3639, 6616, 7996], [5104, 9280, 12450],
  [7401, 13456, 15153], [7191, 13074, 15813], [4638, 8432, 11609], [7142, 12985, 16976], [7088, 12888, 14924],
  [11813, 21479, 28122], [4652, 8459, 10200], [9205, 16737, 22849], [7867, 14304, 17462], [10236, 18611, 20931],
  [4135, 7518, 10069], [6489, 11798, 16488], [12603, 22915, 26389], [7542, 13712, 17407], [4386, 7975, 11680],
  [7535, 13700, 15913], [8821, 16039, 18596], [7669, 13943, 16950], [4409, 8016, 9196], [12390, 22527, 25459],
  [7443, 13533, 16008], [7642, 13895, 16446], [4878, 8869, 11238], [9687, 17612, 22107], [8411, 15293, 18931],
  [7314, 13298, 16668], [4907, 8922, 11732], [8034, 14607, 19140], [7695, 13991, 16001], [8184, 14880, 18552],
  [4601, 8366, 11000], [7370, 13400, 18531], [7277, 13230, 17023], [12346, 22447, 27519], [4605, 8373, 10224],
  [7141, 12983, 17154], [8525, 15500, 18640], [9922, 18040, 20205], [5420, 9855, 11623], [6909, 12562, 15755],
  [13365, 24300, 27216], [7937, 14431, 17188], [4798, 8723, 11037], [8494, 15443, 18911], [9617, 17486, 20336],
  [7970, 14491, 16702], [4695, 8537, 11166], [12716, 23120, 25964], [7810, 14200, 17966], [8218, 14941, 21133],
  [4883, 8878, 11758], [10332, 18785, 22257], [7539, 13707, 18409], [7469, 13580, 18190], [5322, 9677, 12609],
  [7693, 13988, 17300], [7590, 13800, 17000], [8504, 15461, 18748], [5542, 10076, 12992], [8387, 15249, 18071],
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

  if (wantJelly) {
    // Ходы под лёд: слой снимается только прямым попаданием, поэтому платим
    // за каждый слой, а не за сам факт цели. Иначе 60 клеток в два слоя
    // получали те же +2 хода, что и 12 клеток в один. Один ход на два слоя
    // даёт стенду баланса ~40% побед на ледяных уровнях.
    const jellyLayers = jelly.reduce((sum, value) => sum + value, 0);
    moves += 2 + Math.round(jellyLayers / 2);
  }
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
