/**
 * Стенд порогов звёзд. Бот играет уровни через findHint, как живой игрок:
 * в трёх случаях из десяти делает лучший ход, а в остальных — случайный
 * допустимый, чтобы выборка не была идеальной партией. В счёт входит цена оставшихся ходов
 * (game/scoring.ts), то есть пороги снимаются по тому же числу, которое
 * игрок видит на табло.
 *
 * Запуск:  node scripts/balance.ts --games=60 --from=1 --to=25
 * Печатает по строке JSON на уровень; строки склеиваются в STAR_SCORES.
 */
import {
  BOARD_SIZE,
  LEVEL_COUNT,
  getLevel,
  mulberry32,
  type Level,
} from '../src/game/levels';
import {
  applyObstacles,
  findHint,
  makeBoard,
  resolveAfterSwap,
  swapCells,
  type SimState,
} from '../src/game/engine';
import { bonusForRun } from '../src/game/scoring';

const SIZE = BOARD_SIZE;

const args = process.argv.slice(2);
const arg = (name: string, fallback: number): number => {
  const found = args.find((item) => item.startsWith(`--${name}=`));
  return found ? Number(found.split('=')[1]) : fallback;
};

const GAMES = arg('games', 60);
const FROM = Math.max(1, arg('from', 1));
const TO = Math.min(LEVEL_COUNT, arg('to', LEVEL_COUNT));
/**
 * Доля случайных ходов вместо лучшего. Дефолт 0.7 — тот, на котором измерены
 * `STAR_SCORES` и медиана побед; менять его значит перегенерировать пороги.
 */
const SLOPPY = arg('sloppy', 0.7);

function objectivesDone(level: Level, state: SimState): boolean {
  return level.objectives.every((objective) => {
    if (objective.kind === 'jelly') return state.jelly.every((value) => value === 0);
    if (objective.kind === 'box') return state.boxes.every((value) => value === 0);
    if (objective.kind === 'chain') return state.chains.every((value) => value === 0);
    return (state.collected[objective.color] ?? 0) >= objective.count;
  });
}

function newState(level: Level, rng: () => number): SimState {
  return {
    board: applyObstacles(makeBoard(SIZE, SIZE, level.colors, rng), level.boxes, level.colors, rng),
    jelly: level.jelly.slice(),
    chains: level.chains.slice(),
    boxes: level.boxes.slice(),
    collected: new Array<number>(6).fill(0),
    score: 0,
    colors: level.colors,
    rng,
  };
}

function shuffle(state: SimState, level: Level, rng: () => number) {
  state.board = applyObstacles(makeBoard(SIZE, SIZE, level.colors, rng), state.boxes, level.colors, rng);
}

/** Есть ли в линии через клетку три камня одного цвета. */
function runThrough(state: SimState, index: number, color: number): boolean {
  const { w, h, cells } = state.board;
  const x = index % w;
  const y = Math.floor(index / w);

  let horizontal = 1;
  for (let i = x - 1; i >= 0 && cells[y * w + i]?.color === color; i--) horizontal++;
  for (let i = x + 1; i < w && cells[y * w + i]?.color === color; i++) horizontal++;
  if (horizontal >= 3) return true;

  let vertical = 1;
  for (let i = y - 1; i >= 0 && cells[i * w + x]?.color === color; i--) vertical++;
  for (let i = y + 1; i < h && cells[i * w + x]?.color === color; i++) vertical++;
  return vertical >= 3;
}

function free(state: SimState, index: number): boolean {
  return state.chains[index] === 0 && state.boxes[index] === 0 && state.board.cells[index] !== null;
}

/** Обмен, который вообще допустим правилами: даёт совпадение или вскрывает спецкамень. */
function legalSwap(state: SimState, a: number, b: number): boolean {
  if (a === b || !free(state, a) || !free(state, b)) return false;
  const tileA = state.board.cells[a];
  const tileB = state.board.cells[b];
  if (!tileA || !tileB) return false;
  if (tileA.special === 'rainbow' || tileB.special === 'rainbow') return true;
  if (tileA.special !== 'none' && tileB.special !== 'none') return true;

  swapCells(state.board, a, b);
  const ok = runThrough(state, a, tileB.color) || runThrough(state, b, tileA.color);
  swapCells(state.board, a, b);
  return ok;
}

function pickMove(state: SimState, level: Level): { a: number; b: number } | null {
  const hint = findHint(state.board, state.chains, state.boxes, state.jelly, {
    goals: level.objectives,
    colors: level.colors,
    collected: state.collected,
  });
  // Одинокая радуга в подсказке — это не ход, а просьба перемешать доску.
  const best = hint && hint.a !== hint.b ? hint : null;

  if (best && state.rng() >= SLOPPY) return { a: best.a, b: best.b };
  if (!best && !state.rng()) return null;

  const options: { a: number; b: number }[] = [];
  for (let index = 0; index < state.board.cells.length; index++) {
    if (!free(state, index)) continue;
    const x = index % SIZE;
    const right = x + 1 < SIZE ? index + 1 : -1;
    const down = index + SIZE;
    if (right > 0 && legalSwap(state, index, right)) options.push({ a: index, b: right });
    if (down < state.board.cells.length && legalSwap(state, index, down)) options.push({ a: index, b: down });
  }
  if (options.length === 0) return best;
  return options[Math.floor(state.rng() * options.length)];
}

interface Played {
  won: boolean;
  score: number;
  movesPlayed: number;
  movesLeft: number;
}

function playOne(level: Level, seed: number): Played {
  const rng = mulberry32(seed);
  const state = newState(level, rng);
  let moves = level.moves;

  for (let turn = 0; turn < level.moves + 40; turn++) {
    if (objectivesDone(level, state)) break;
    if (moves <= 0) break;
    const move = pickMove(state, level);
    if (!move) {
      shuffle(state, level, rng);
      continue;
    }
    if (!resolveAfterSwap(state, move.a, move.b)) continue;
    moves -= 1;
  }

  const left = Math.max(0, moves);
  const moved = level.moves - left;
  return {
    won: objectivesDone(level, state),
    score: state.score + bonusForRun(state.score, moved, left),
    movesPlayed: moved,
    movesLeft: left,
  };
}

function percentile(sorted: number[], ratio: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return sorted[index];
}

for (let id = FROM; id <= TO; id++) {
  const level = getLevel(id);
  const played: Played[] = [];
  for (let game = 0; game < GAMES; game++) {
    played.push(playOne(level, id * 9973 + game * 7919 + 13));
  }

  const wins = played.filter((game) => game.won);
  const pool = (wins.length >= Math.max(5, Math.round(GAMES * 0.1)) ? wins : played)
    .map((game) => game.score)
    .sort((left, right) => left - right);

  const median = percentile(pool, 0.5);
  const p80 = percentile(pool, 0.8);
  const two = Math.round(median);
  const three = Math.max(Math.round(p80), Math.round(two * 1.12));
  const one = Math.max(1, Math.min(two - 1, Math.round(median * 0.55)));

  console.log(
    JSON.stringify({
      id,
      games: GAMES,
      wins: wins.length,
      median: Math.round(median),
      p80: Math.round(p80),
      avgMovesLeft: Number(
        (played.reduce((sum, game) => sum + game.movesLeft, 0) / played.length).toFixed(1),
      ),
      avgMovesPlayed: Number(
        (played.reduce((sum, game) => sum + game.movesPlayed, 0) / played.length).toFixed(1),
      ),
      star: [one, two, three],
    }),
  );
}
