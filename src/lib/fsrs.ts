/**
 * A small FSRS-5 scheduler (Free Spaced Repetition Scheduler, the algorithm modern Anki uses).
 * https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm
 *
 * Kept dependency-free so it runs anywhere React Native does. Default weights, 90% target retention.
 */

export enum Rating {
  Again = 1,
  Hard = 2,
  Good = 3,
  Easy = 4,
}

export type MemoryState = {
  stability: number; // days until recall probability drops to 90%
  difficulty: number; // 1 (easy) .. 10 (hard)
};

const W = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11,
  0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
];
const DECAY = -0.5;
const FACTOR = 19 / 81; // makes retrievability 0.9 when elapsed == stability
export const DESIRED_RETENTION = 0.9;
const MAX_INTERVAL_DAYS = 365 * 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const RELEARN_MS = 10 * 60 * 1000;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Probability (0..1) of recalling a card `elapsedDays` after its last review. */
export function retrievability(stability: number, elapsedDays: number): number {
  return Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / stability, DECAY);
}

function initialDifficulty(r: Rating): number {
  return W[4] - Math.exp(W[5] * (r - 1)) + 1;
}

function nextDifficulty(d: number, r: Rating): number {
  const delta = -W[6] * (r - 3);
  const damped = d + (delta * (10 - d)) / 9;
  const reverted = W[7] * initialDifficulty(Rating.Easy) + (1 - W[7]) * damped;
  return clamp(reverted, 1, 10);
}

function recallStability(s: number, d: number, r: number, rating: Rating): number {
  const hardPenalty = rating === Rating.Hard ? W[15] : 1;
  const easyBonus = rating === Rating.Easy ? W[16] : 1;
  return (
    s *
    (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hardPenalty * easyBonus)
  );
}

function forgetStability(s: number, d: number, r: number): number {
  const next = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
  return Math.min(s, next);
}

function sameDayStability(s: number, rating: Rating): number {
  return s * Math.exp(W[17] * (rating - 3 + W[18]));
}

/** Interval in days for a stability, at the target retention. */
export function intervalDays(stability: number): number {
  const days = (stability / FACTOR) * (Math.pow(DESIRED_RETENTION, 1 / DECAY) - 1);
  return clamp(Math.round(days), 1, MAX_INTERVAL_DAYS);
}

/**
 * Apply one review. `previous` is null for a card never seen before.
 * Returns the new memory state and when the card is next due (ms since epoch).
 */
export function review(
  previous: (MemoryState & { lastReview: number }) | null,
  rating: Rating,
  now: number
): MemoryState & { due: number } {
  let stability: number;
  let difficulty: number;

  if (!previous) {
    stability = W[rating - 1];
    difficulty = clamp(initialDifficulty(rating), 1, 10);
  } else {
    const elapsedDays = (now - previous.lastReview) / DAY_MS;
    difficulty = nextDifficulty(previous.difficulty, rating);
    if (elapsedDays < 1) {
      stability = sameDayStability(previous.stability, rating);
    } else {
      const r = retrievability(previous.stability, elapsedDays);
      stability =
        rating === Rating.Again
          ? forgetStability(previous.stability, previous.difficulty, r)
          : recallStability(previous.stability, previous.difficulty, r, rating);
    }
  }
  stability = Math.max(0.1, stability);

  const due = rating === Rating.Again ? now + RELEARN_MS : now + intervalDays(stability) * DAY_MS;
  return { stability, difficulty, due };
}
