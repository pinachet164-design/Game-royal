import type { Board, Cell, Special, Tile } from './types';

let tileId = 1;

export function newTile(color: number, special: Special = 'none'): Tile {
  return { id: tileId++, color, special };
}

export function makeBoard(w: number, h: number, colors: number, rng: () => number): Board {
  const cells: Cell[] = new Array(w * h).fill(null);
  const board: Board = { w, h, cells };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      cells[y * w + x] = newTile(pickColor(board, x, y, colors, rng));
    }
  }
  return board;
}

function pickColor(board: Board, x: number, y: number, colors: number, rng: () => number): number {
  const { w, cells } = board;
  const banned = new Set<number>();
  if (x >= 2) {
    const a = cells[y * w + x - 1];
    const b = cells[y * w + x - 2];
    if (a && b && a.color === b.color) banned.add(a.color);
  }
  if (y >= 2) {
    const a = cells[(y - 1) * w + x];
    const b = cells[(y - 2) * w + x];
    if (a && b && a.color === b.color) banned.add(a.color);
  }
  let guard = 0;
  let color = Math.floor(rng() * colors);
  while (banned.has(color) && guard++ < 40) color = Math.floor(rng() * colors);
  return color;
}

interface Run {
  indices: number[];
  horizontal: boolean;
  color: number;
}

function findRuns(board: Board): Run[] {
  const { w, h, cells } = board;
  const runs: Run[] = [];

  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const tile = cells[y * w + x];
      if (!tile) {
        x++;
        continue;
      }
      let len = 1;
      while (x + len < w) {
        const next = cells[y * w + x + len];
        if (next && next.color === tile.color) len++;
        else break;
      }
      if (len >= 3) {
        const indices: number[] = [];
        for (let k = 0; k < len; k++) indices.push(y * w + x + k);
        runs.push({ indices, horizontal: true, color: tile.color });
      }
      x += len;
    }
  }

  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      const tile = cells[y * w + x];
      if (!tile) {
        y++;
        continue;
      }
      let len = 1;
      while (y + len < h) {
        const next = cells[(y + len) * w + x];
        if (next && next.color === tile.color) len++;
        else break;
      }
      if (len >= 3) {
        const indices: number[] = [];
        for (let k = 0; k < len; k++) indices.push((y + k) * w + x);
        runs.push({ indices, horizontal: false, color: tile.color });
      }
      y += len;
    }
  }

  return runs;
}

export interface MatchGroup {
  indices: Set<number>;
  special: Special;
  pivot: number;
  color: number;
}

export function findMatches(board: Board, prefer: number[] = []): MatchGroup[] {
  const runs = findRuns(board);
  if (runs.length === 0) return [];

  const parent = runs.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    while (parent[i] !== i) {
      const next = parent[i];
      parent[i] = root;
      i = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const cellRuns = new Map<number, number[]>();
  runs.forEach((run, i) => {
    for (const idx of run.indices) {
      const list = cellRuns.get(idx);
      if (list) list.push(i);
      else cellRuns.set(idx, [i]);
    }
  });
  for (const list of cellRuns.values()) {
    for (let i = 1; i < list.length; i++) union(list[0], list[i]);
  }

  const comps = new Map<number, { h: Run[]; v: Run[] }>();
  runs.forEach((run, i) => {
    const root = find(i);
    let comp = comps.get(root);
    if (!comp) {
      comp = { h: [], v: [] };
      comps.set(root, comp);
    }
    if (run.horizontal) comp.h.push(run);
    else comp.v.push(run);
  });

  const groups: MatchGroup[] = [];
  for (const comp of comps.values()) {
    const all = [...comp.h, ...comp.v];
    let longest = all[0];
    for (const run of all) if (run.indices.length > longest.indices.length) longest = run;

    const indices = new Set<number>();
    for (const run of all) for (const idx of run.indices) indices.add(idx);

    let special: Special = 'none';
    if (longest.indices.length >= 5) special = 'rainbow';
    else if (comp.h.length > 0 && comp.v.length > 0) special = 'bomb';
    else if (longest.indices.length === 4) special = longest.horizontal ? 'row' : 'col';

    let pivot = -1;
    for (const p of prefer) {
      if (indices.has(p)) {
        pivot = p;
        break;
      }
    }
    if (pivot < 0) pivot = longest.indices[Math.floor(longest.indices.length / 2)];

    groups.push({ indices, special, pivot, color: longest.color });
  }

  return groups;
}

export function cloneBoard(board: Board): Board {
  return { w: board.w, h: board.h, cells: board.cells.slice() };
}

export function swapCells(board: Board, a: number, b: number) {
  const tmp = board.cells[a];
  board.cells[a] = board.cells[b];
  board.cells[b] = tmp;
}

export interface SimState {
  board: Board;
  jelly: number[];
  chains: number[];
  boxes: number[];
  collected: number[];
  score: number;
  colors: number;
  rng: () => number;
}

export interface ClearStep {
  kind: 'clear';
  cleared: number[];
  spawned: { index: number; tile: Tile }[];
  board: Board;
  scoreGain: number;
  jellyHits: number[];
  collected: number[];
  combo: number;
  chainsHit: number[];
  boxesHit: number[];
  chains: number[];
  boxes: number[];
}

export interface FallStep {
  kind: 'fall';
  board: Board;
}

export type Step = ClearStep | FallStep;

function rowIndices(board: Board, idx: number): number[] {
  const y = Math.floor(idx / board.w);
  const out: number[] = [];
  for (let x = 0; x < board.w; x++) out.push(y * board.w + x);
  return out;
}

function colIndices(board: Board, idx: number): number[] {
  const x = idx % board.w;
  const out: number[] = [];
  for (let y = 0; y < board.h; y++) out.push(y * board.w + x);
  return out;
}

function aroundIndices(board: Board, idx: number): number[] {
  const cx = idx % board.w;
  const cy = Math.floor(idx / board.w);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x >= 0 && y >= 0 && x < board.w && y < board.h) out.push(y * board.w + x);
    }
  }
  return out;
}

function orthoIndices(board: Board, idx: number): number[] {
  const x = idx % board.w;
  const y = Math.floor(idx / board.w);
  const out: number[] = [];
  if (x > 0) out.push(idx - 1);
  if (x + 1 < board.w) out.push(idx + 1);
  if (y > 0) out.push(idx - board.w);
  if (y + 1 < board.h) out.push(idx + board.w);
  return out;
}

function dominantColor(board: Board): number {
  const counts = new Map<number, number>();
  for (const tile of board.cells) {
    if (!tile) continue;
    counts.set(tile.color, (counts.get(tile.color) ?? 0) + 1);
  }
  let best = 0;
  let bestCount = -1;
  for (const [color, count] of counts) {
    if (count > bestCount) {
      bestCount = count;
      best = color;
    }
  }
  return best;
}

function colorIndices(board: Board, color: number): number[] {
  const out: number[] = [];
  board.cells.forEach((tile, i) => {
    if (tile && tile.color === color) out.push(i);
  });
  return out;
}

function expandSpecials(board: Board, initial: Set<number>, forcedColor: number): Set<number> {
  const clear = new Set(initial);
  const queue = [...initial];
  const fired = new Set<number>();

  while (queue.length) {
    const idx = queue.pop();
    if (idx === undefined) break;
    const tile = board.cells[idx];
    if (!tile || tile.special === 'none' || fired.has(idx)) continue;
    fired.add(idx);

    let extra: number[] = [];
    if (tile.special === 'row') extra = rowIndices(board, idx);
    else if (tile.special === 'col') extra = colIndices(board, idx);
    else if (tile.special === 'bomb') extra = aroundIndices(board, idx);
    else if (tile.special === 'rainbow') {
      extra = colorIndices(board, forcedColor >= 0 ? forcedColor : dominantColor(board));
    }

    for (const j of extra) {
      if (!clear.has(j) && board.cells[j]) {
        clear.add(j);
        queue.push(j);
      }
    }
  }

  return clear;
}

function gravity(board: Board, colors: number, rng: () => number, blocked: boolean[]): Board {
  const { w, h } = board;
  const cells = board.cells.slice();

  const compact = (x: number, top: number, bottom: number) => {
    let write = bottom;
    for (let y = bottom; y >= top; y--) {
      const tile = cells[y * w + x];
      if (!tile) continue;
      cells[write * w + x] = tile;
      if (write !== y) cells[y * w + x] = null;
      write--;
    }
    for (let y = write; y >= top; y--) {
      cells[y * w + x] = newTile(Math.floor(rng() * colors));
    }
  };

  for (let x = 0; x < w; x++) {
    let bottom = h - 1;
    for (let y = h - 1; y >= -1; y--) {
      const isBarrier = y < 0 || blocked[y * w + x] === true;
      if (!isBarrier) continue;
      const top = y + 1;
      if (top <= bottom) compact(x, top, bottom);
      bottom = y - 1;
    }
  }

  return { w, h, cells };
}

function cascade(state: SimState, initialClear: Set<number>, prefer: number[] = []): Step[] {
  const steps: Step[] = [];
  let pending = initialClear;
  let combo = 0;
  let guard = 0;
  let first = true;

  while (guard++ < 60) {
    // На первом проходе спецкамень появляется под пальцем игрока, а не в центре ряда.
    const groups = findMatches(state.board, first ? prefer : []);
    first = false;
    if (groups.length === 0 && pending.size === 0) break;

    const clearSet = new Set<number>(pending);
    const spawns: { index: number; color: number; special: Special }[] = [];
    for (const group of groups) {
      group.indices.forEach((idx) => clearSet.add(idx));
      if (group.special !== 'none') {
        spawns.push({ index: group.pivot, color: group.color, special: group.special });
      }
    }
    pending = new Set<number>();

    const total = expandSpecials(state.board, clearSet, -1);

    const collected = new Array<number>(6).fill(0);
    const jellyHits: number[] = [];
    for (const idx of total) {
      const tile = state.board.cells[idx];
      if (tile) collected[tile.color] = (collected[tile.color] ?? 0) + 1;
      if (state.jelly[idx] > 0) {
        state.jelly[idx] -= 1;
        jellyHits.push(idx);
      }
    }

    const chainsHit: number[] = [];
    for (const idx of total) {
      if (state.chains[idx] > 0) {
        state.chains[idx] -= 1;
        chainsHit.push(idx);
      }
    }

    const boxHitSet = new Set<number>();
    for (const idx of total) {
      for (const neighbor of orthoIndices(state.board, idx)) {
        if (state.boxes[neighbor] > 0) boxHitSet.add(neighbor);
      }
    }
    const boxesHit = [...boxHitSet];
    for (const idx of boxesHit) state.boxes[idx] = Math.max(0, state.boxes[idx] - 1);

    combo++;
    const scoreGain = total.size * 20 * combo + (chainsHit.length + boxesHit.length) * 60;
    state.score += scoreGain;
    for (let i = 0; i < 6; i++) state.collected[i] = (state.collected[i] ?? 0) + collected[i];

    const cells = state.board.cells.slice();
    for (const idx of total) cells[idx] = null;
    const spawned: { index: number; tile: Tile }[] = [];
    for (const spawn of spawns) {
      const tile = newTile(spawn.color, spawn.special);
      cells[spawn.index] = tile;
      spawned.push({ index: spawn.index, tile });
    }
    for (let i = 0; i < state.boxes.length; i++) {
      if (state.boxes[i] > 0) cells[i] = null;
    }
    state.board = { w: state.board.w, h: state.board.h, cells };

    steps.push({
      kind: 'clear',
      cleared: [...total],
      spawned,
      board: state.board,
      scoreGain,
      jellyHits,
      collected,
      combo,
      chainsHit,
      boxesHit,
      chains: state.chains.slice(),
      boxes: state.boxes.slice(),
    });

    const blocked = state.boxes.map((value) => value > 0);
    state.board = gravity(state.board, state.colors, state.rng, blocked);
    steps.push({ kind: 'fall', board: state.board });
  }

  return steps;
}

export interface SwapResult {
  afterSwap: Board;
  steps: Step[];
}

export function resolveAfterSwap(state: SimState, a: number, b: number): SwapResult | null {
  if (!state.board.cells[a] || !state.board.cells[b]) return null;
  if (state.chains[a] > 0 || state.chains[b] > 0) return null;
  if (state.boxes[a] > 0 || state.boxes[b] > 0) return null;

  swapCells(state.board, a, b);

  const tileA = state.board.cells[a];
  const tileB = state.board.cells[b];
  const rainbowA = tileA?.special === 'rainbow';
  const rainbowB = tileB?.special === 'rainbow';

  let rainbowIdx = -1;
  let rainbowColor = -1;
  let clearWholeBoard = false;
  if (rainbowA && rainbowB) {
    rainbowIdx = a;
    clearWholeBoard = true;
  } else if (rainbowA) {
    rainbowIdx = a;
    rainbowColor = tileB ? tileB.color : -1;
  } else if (rainbowB) {
    rainbowIdx = b;
    rainbowColor = tileA ? tileA.color : -1;
  }

  const specialA = tileA?.special ?? 'none';
  const specialB = tileB?.special ?? 'none';
  const combineSpecials = specialA !== 'none' && specialB !== 'none';

  const groups = findMatches(state.board, [b, a]);
  if (groups.length === 0 && rainbowIdx < 0 && !combineSpecials) {
    swapCells(state.board, a, b);
    return null;
  }

  const afterSwap = cloneBoard(state.board);
  const extra = new Set<number>();

  if (combineSpecials && rainbowIdx < 0) {
    extra.add(a);
    extra.add(b);
  }

  if (rainbowIdx >= 0) {
    const rainbowTile = state.board.cells[rainbowIdx];
    if (rainbowTile) rainbowTile.special = 'none';
    if (clearWholeBoard) {
      state.board.cells.forEach((tile, i) => {
        if (tile) extra.add(i);
      });
    } else {
      extra.add(rainbowIdx);
      for (const idx of colorIndices(state.board, rainbowColor)) {
        if (idx !== rainbowIdx) extra.add(idx);
      }
    }
  }

  const steps = cascade(state, extra, [b, a]);
  return { afterSwap, steps };
}

export function resolveHammer(state: SimState, index: number): Step[] {
  if (state.boxes[index] > 0) {
    state.boxes[index] = 0;
    return cascade(state, new Set([index]));
  }
  if (!state.board.cells[index]) return [];
  if (state.chains[index] > 0) state.chains[index] = 0;
  return cascade(state, new Set([index]));
}

function swapAllowed(state: { chains: number[]; boxes: number[] }, a: number, b: number): boolean {
  return state.chains[a] === 0 && state.chains[b] === 0 && state.boxes[a] === 0 && state.boxes[b] === 0;
}

export function applyObstacles(board: Board, boxes: number[], colors: number, rng: () => number): Board {
  const cells = board.cells.slice();
  for (let i = 0; i < cells.length; i++) {
    if (boxes[i] > 0) cells[i] = null;
  }
  const blocked = boxes.map((value) => value > 0);
  return gravity({ w: board.w, h: board.h, cells }, colors, rng, blocked);
}

export interface Hint {
  a: number;
  b: number;
}

/** Насколько ценен спецкамень, который появится за этот ход. */
const SPECIAL_BONUS: Record<Special, number> = { none: 0, row: 55, col: 55, bomb: 90, rainbow: 150 };

/** Оценка хода: сколько камней снимется и что игрок за это получит. */
function moveValue(
  board: Board,
  groups: MatchGroup[],
  jelly: number[],
  chains: number[],
  boxes: number[],
): number {
  const initial = new Set<number>();
  for (const group of groups) group.indices.forEach((idx) => initial.add(idx));
  const cleared = expandSpecials(cloneBoard(board), initial, -1);

  let value = cleared.size * 4;
  for (const group of groups) value += SPECIAL_BONUS[group.special];

  const boxHits = new Set<number>();
  for (const idx of cleared) {
    if (jelly[idx] > 0) value += 30;
    if (chains[idx] > 0) value += 30;
    for (const neighbor of orthoIndices(board, idx)) {
      if (boxes[neighbor] > 0) boxHits.add(neighbor);
    }
  }
  value += boxHits.size * 30;

  for (const idx of initial) {
    const tile = board.cells[idx];
    if (tile && tile.special !== 'none') value += 20;
  }
  return value;
}

/** Самый выгодный доступный ход: обмен соседних камней или удар радугой. */
export function findHint(
  board: Board,
  chains: number[],
  boxes: number[],
  jelly: number[] = [],
): Hint | null {
  const { w, cells } = board;
  let best: Hint | null = null;
  let bestValue = 0;
  let lonelyRainbow = -1;

  const consider = (a: number, b: number) => {
    swapCells(board, a, b);
    const specialA = board.cells[a]?.special ?? 'none';
    const specialB = board.cells[b]?.special ?? 'none';
    let value = 0;

    if (specialA === 'rainbow' || specialB === 'rainbow') {
      const partner = board.cells[specialA === 'rainbow' ? b : a];
      value = specialA === 'rainbow' && specialB === 'rainbow'
        ? 2000
        : 150 + (partner ? colorIndices(board, partner.color).length * 5 : 0);
    } else if (specialA !== 'none' && specialB !== 'none') {
      value = 400;
    }

    const groups = findMatches(board);
    if (groups.length > 0) {
      value = Math.max(value, moveValue(board, groups, jelly, chains, boxes));
    }

    swapCells(board, a, b);
    if (value > bestValue) {
      bestValue = value;
      best = { a, b };
    }
  };

  for (let idx = 0; idx < cells.length; idx++) {
    const tile = cells[idx];
    if (!tile) continue;
    if (!swapAllowed({ chains, boxes }, idx, idx)) continue;

    const x = idx % w;
    const down = idx + w < cells.length ? idx + w : -1;
    const right = x + 1 < w ? idx + 1 : -1;

    if (tile.special === 'rainbow') {
      let movable = false;
      for (const j of [right, down]) {
        if (j < 0 || !cells[j] || !swapAllowed({ chains, boxes }, idx, j)) continue;
        movable = true;
        consider(idx, j);
      }
      if (!movable && lonelyRainbow < 0) lonelyRainbow = idx;
      continue;
    }

    if (right >= 0 && cells[right] && swapAllowed({ chains, boxes }, idx, right)) {
      consider(idx, right);
    }
    if (down >= 0 && cells[down] && swapAllowed({ chains, boxes }, idx, down)) {
      consider(idx, down);
    }
  }

  if (best) return best;
  return lonelyRainbow >= 0 ? { a: lonelyRainbow, b: lonelyRainbow } : null;
}

export function hasMoves(board: Board, chains: number[], boxes: number[]): boolean {
  return findHint(board, chains, boxes) !== null;
}
