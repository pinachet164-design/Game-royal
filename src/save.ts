export interface SaveData {
  stars: Record<number, number>;
  unlocked: number;
  coins: number;
  sound: boolean;
  streak: number;
  bestStreak: number;
  chests: number;
  chestProgress: number;
  daily: { last: string; day: number };
  seenScenes: number[];
}

const KEY = 'royal-family-save-v1';
const LEGACY_KEY = 'royal-kingdom-save-v1';

function defaults(): SaveData {
  return {
    stars: {},
    unlocked: 1,
    coins: 250,
    sound: true,
    streak: 0,
    bestStreak: 0,
    chests: 0,
    chestProgress: 0,
    daily: { last: '', day: 0 },
    seenScenes: [],
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = defaults();
    return {
      ...base,
      ...parsed,
      stars: { ...(parsed.stars ?? {}) },
      unlocked: Math.max(1, parsed.unlocked ?? 1),
      daily: { ...base.daily, ...(parsed.daily ?? {}) },
      seenScenes: [...(parsed.seenScenes ?? [])],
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

export function dailyStatus(data: SaveData): { available: boolean; day: number } {
  const today = dateKey();
  if (data.daily.last === today) {
    return { available: false, day: Math.max(1, data.daily.day) };
  }
  const consecutive = data.daily.last === dateKey(-1);
  const day = consecutive ? (data.daily.day % 7) + 1 : 1;
  return { available: true, day };
}
