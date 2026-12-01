/** Какая доля салюта идёт в звёзды: остальное — только в счёт, рекорды и монеты. */
export const SALUTE_STAR_CAP = 0.4;

/**
 * Очки, по которым считаются звёзды: база партии плюс салют не больше 40% базы.
 * Так звёзды решает игра, а не число оставшихся ходов, и победа с малым
 * запасом всё равно даёт звёзды. Полный счёт (base + весь салют) остаётся
 * для табло и рекордов.
 */
export function starScoreFor(base: number, total: number): number {
  const bonus = Math.max(0, total - base);
  return Math.round(base + Math.min(bonus, base * SALUTE_STAR_CAP));
}
