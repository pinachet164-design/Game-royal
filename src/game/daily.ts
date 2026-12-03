import { BOARD_SIZE, CHAPTERS, mulberry32, type Level, type Objective } from './levels';

const SIZE = BOARD_SIZE;
const CELLS = SIZE * SIZE;

export interface DailyTrial {
  /** Дата в формате YYYY-MM-DD: одна на всех. */
  date: string;
  /** Сид целей и порогов — определяется только датой. */
  seed: number;
  /** Сид доски: у всех игроков одинаковый расклад. */
  boardSeed: number;
  level: Level;
}

/** Награда за звёзды в испытании дня (0 звёзд — ничего). */
export function dailyReward(stars: number): number {
  return [0, 100, 150, 220][Math.max(0, Math.min(3, stars))];
}

/** Прибавка за каждый следующий день серии. */
export const TRIAL_STREAK_BONUS = 25;

/** После какого дня серии прибавка перестаёт расти. */
export const TRIAL_STREAK_CAP = 6;

/** Надбавка к награде за серию подряд сыгранных дней. */
export function trialStreakBonus(streak: number): number {
  const days = Math.max(0, Math.floor(streak) - 1);
  return Math.min(TRIAL_STREAK_CAP, days) * TRIAL_STREAK_BONUS;
}

/** Итоговая награда за испытание: звёзды плюс надбавка за серию. */
export function trialReward(stars: number, streak = 1): number {
  if (stars <= 0) return 0;
  return dailyReward(stars) + trialStreakBonus(streak);
}

/** Стабильный номер дня: одинаковая строка даты даёт одинаковый сид у всех. */
export function dayNumber(date: string): number {
  let hash = 2166136261;
  for (let i = 0; i < date.length; i++) {
    hash ^= date.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function empty(): number[] {
  return new Array<number>(CELLS).fill(0);
}

function fillJelly(kind: number, layers: number): number[] {
  const cells = empty();
  const set = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    cells[y * SIZE + x] = layers;
  };

  if (kind === 1) {
    for (const y of [2, 3, 4, 5]) for (let x = 1; x < 7; x++) set(x, y);
  } else if (kind === 2) {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) if (Math.abs(x - 3.5) + Math.abs(y - 3.5) <= 3.5) set(x, y);
    }
  } else if (kind === 3) {
    for (let y = 1; y < SIZE - 1; y++) {
      for (let x = 1; x < SIZE - 1; x++) if ((x + y) % 2 === 0) set(x, y);
    }
  } else {
    for (const [cx, cy] of [[1, 1], [5, 1], [1, 5], [5, 5]]) {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) set(cx + x, cy + y);
    }
  }

  return cells;
}

function scatter(count: number, rng: () => number, blocked: number[]): number[] {
  const cells = empty();
  const pool: number[] = [];
  for (let i = 0; i < CELLS; i++) if (!blocked.includes(i)) pool.push(i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  for (let i = 0; i < Math.min(count, pool.length); i++) cells[pool[i]] = 1;
  return cells;
}

/**
 * Испытание дня: цели, ходы, пороги звёзд и доска выводятся из даты,
 * поэтому у всех игроков в один день один и тот же расклад.
 */
export function dailyTrial(date: string): DailyTrial {
  const seed = dayNumber(date);
  const rng = mulberry32(seed);

  const chapter = Math.floor(rng() * CHAPTERS.length);
  const colors = rng() < 0.55 ? 6 : 5;
  const jellyKind = Math.floor(rng() * 5);
  const layers = rng() < 0.3 ? 2 : 1;
  const jelly = jellyKind === 0 ? empty() : fillJelly(jellyKind, layers);
  const jellyCells = jelly.filter((value) => value > 0).length;
  const jellyLayers = jelly.reduce((sum, value) => sum + value, 0);

  const boxCount = rng() < 0.45 ? 3 + Math.floor(rng() * 4) : 0;
  const boxes = boxCount > 0 ? scatter(boxCount, rng, []) : empty();
  const boxed = boxes.map((value, index) => (value > 0 ? index : -1)).filter((index) => index >= 0);
  const chainCount = rng() < 0.5 ? 4 + Math.floor(rng() * 5) : 0;
  const chains = chainCount > 0 ? scatter(chainCount, rng, boxed) : empty();
  for (let i = 0; i < CELLS; i++) if (boxes[i] > 0) chains[i] = 0;

  let moves = 21 + Math.floor(rng() * 5);
  /** Бюджет без надбавки за лёд: база порогов растёт тем же отношением. */
  const baseMoves = moves;
  if (jellyCells > 0) moves += 2 + Math.round(jellyLayers / 2);
  if (boxCount > 0) moves += 4;
  if (chainCount > 0) moves += 2;

  const objectives: Objective[] = [];
  if (jellyCells > 0) objectives.push({ kind: 'jelly' });
  if (boxCount > 0) objectives.push({ kind: 'box' });
  const color = Math.floor(rng() * colors);
  const count = 14 + Math.floor(rng() * 3) * 6;
  objectives.push({ kind: 'collect', color, count });

  // Счёт растёт вместе с бюджетом ходов (цена оставшихся ходов — доля от
  // набранных), поэтому пороги масштабируем тем же отношением. Иначе после
  // ходов за слои льда награда доставалась бы почти за любую победу.
  const base = Math.round(
    (1600 + jellyCells * 15 + boxCount * 30 + chainCount * 20) * (moves / baseMoves),
  );

  // Во сколько раз победный счёт обычно больше `base`. Замер: 40 дат × 40
  // партий; счёт побед относится к base как 2.4 (5-й процентиль), 2.85 (10-й),
  // 4.3 (40-й), 8.3 (80-й). Пороги по этим долям дают примерно 10% побед без
  // звёзд, по ~30% на одну и две и ~20% на три — иначе пороги 1×/1.5×/2.1× лежали
  // ниже любой победы, и 3★ доставались почти за каждую (98% замеренных побед).
  const STAR_SHARE: [number, number, number] = [2.85, 4.3, 8.3];

  const level: Level = {
    id: 0,
    chapter,
    moves,
    colors,
    jelly,
    chains,
    boxes,
    objectives,
    starScores: [
      Math.round(base * STAR_SHARE[0]),
      Math.round(base * STAR_SHARE[1]),
      Math.round(base * STAR_SHARE[2]),
    ],
  };

  return { date, seed, boardSeed: (seed ^ 0x5f356495) >>> 0, level };
}
