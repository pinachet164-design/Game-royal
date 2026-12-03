import { LEVEL_COUNT } from './game/levels';
import { HALLS } from './halls';

export interface SaveData {
  stars: Record<number, number>;
  unlocked: number;
  /** Уровни, пройденные хотя бы раз: награда за них больше не выдаётся. */
  cleared: number[];
  coins: number;
  sound: boolean;
  streak: number;
  bestStreak: number;
  chests: number;
  chestProgress: number;
  daily: { last: string; day: number };
  seenScenes: number[];
  /** Восстановленные залы королевства. */
  halls: number[];
  /** Сколько звёзд уже потрачено на залы. */
  starsSpent: number;
  /** Испытание дня: когда сыграно, с каким результатом и сколько дней подряд. */
  trial: { last: string; stars: number; best: number; streak: number };
}

const KEY = 'royal-family-save-v1';
const LEGACY_KEY = 'royal-kingdom-save-v1';

function defaults(): SaveData {
  return {
    stars: {},
    unlocked: 1,
    cleared: [],
    coins: 250,
    sound: true,
    streak: 0,
    bestStreak: 0,
    chests: 0,
    chestProgress: 0,
    daily: { last: '', day: 0 },
    seenScenes: [],
    halls: [],
    starsSpent: 0,
    trial: { last: '', stars: 0, best: 0, streak: 0 },
  };
}

function cleanHalls(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const known = new Set(HALLS.map((hall) => hall.id));
  const out: number[] = [];
  for (const item of value) {
    const id = Number(item);
    if (known.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

function cleanTrial(value: unknown): SaveData['trial'] {
  const base = defaults().trial;
  if (!value || typeof value !== 'object') return base;
  const raw = value as Partial<SaveData['trial']>;
  const stars = Math.max(0, Math.min(3, Number(raw.stars ?? 0) || 0));
  const best = Math.max(stars, Math.min(3, Number(raw.best ?? 0) || 0));
  const streak = Math.max(0, Math.min(999, Math.floor(Number(raw.streak ?? 0) || 0)));
  return { last: typeof raw.last === 'string' ? raw.last : '', stars, best, streak };
}

/**
 * Пройденные уровни. У старых сейвов поля нет — восстанавливаем его из
 * `unlocked`. Сравнивать с `unlocked` напрямую нельзя: на последнем уровне он
 * упирается в LEVEL_COUNT, и повторная победа снова считалась бы первой.
 */
function cleanCleared(value: unknown, unlocked: number): number[] {
  if (Array.isArray(value)) {
    const out: number[] = [];
    for (const item of value) {
      const id = Number(item);
      if (Number.isInteger(id) && id >= 1 && id <= LEVEL_COUNT && !out.includes(id)) out.push(id);
    }
    return out.sort((left, right) => left - right);
  }
  const out: number[] = [];
  for (let id = 1; id < unlocked; id++) out.push(id);
  return out;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = defaults();
    const unlocked = Math.min(
      LEVEL_COUNT,
      Math.max(1, Math.floor(Number(parsed.unlocked ?? 1)) || 1),
    );
    return {
      ...base,
      ...parsed,
      stars: { ...(parsed.stars ?? {}) },
      unlocked,
      cleared: cleanCleared(parsed.cleared, unlocked),
      daily: { ...base.daily, ...(parsed.daily ?? {}) },
      seenScenes: [...(parsed.seenScenes ?? [])],
      halls: cleanHalls(parsed.halls),
      starsSpent: Math.max(0, Number(parsed.starsSpent ?? 0) || 0),
      trial: cleanTrial(parsed.trial),
    };
  } catch {
    return defaults();
  }
}

export function persist(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage may be unavailable */
  }
}

export function resetSave(): SaveData {
  const fresh = defaults();
  persist(fresh);
  return fresh;
}

export function dateKey(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Серия дней подряд в испытании: `current` — уже набранная серия,
 * `next` — какой она станет, если пройти сегодняшний расклад.
 */
export function trialStreak(data: SaveData): { current: number; next: number; done: boolean } {
  const today = dateKey();
  const done = data.trial.last === today;
  const streak = Math.max(0, data.trial.streak);
  if (done) {
    const current = Math.max(1, streak);
    return { current, next: current, done };
  }
  if (data.trial.last === dateKey(-1)) {
    const current = Math.max(1, streak);
    return { current, next: current + 1, done };
  }
  return { current: 0, next: 1, done };
}

export function dailyStatus(data: SaveData): { available: boolean; day: number } {
  const today = dateKey();
  if (data.daily.last === today) {
    return { available: false, day: Math.max(1, data.daily.day) };
  }
  const consecutive = data.daily.last === dateKey(-1);
  const day = consecutive ? (data.daily.day % 7) + 1 : 1;
  return { available: true, day };
}
