import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { Rating, retrievability, review } from './fsrs';

/**
 * Your study progress lives in its own database file, so updating the bundled
 * kanji database never erases it.
 */
const PROGRESS_DB_NAME = 'progress.db';

export type CardType = 'meaning' | 'reading' | 'vocab';
export const CARD_TYPES: CardType[] = ['meaning', 'reading', 'vocab'];

export type CardProgress = {
  id: string; // `${type}:${key}`
  type: CardType;
  key: string; // kanji literal, or word id for vocab cards
  level: number;
  stability: number;
  difficulty: number;
  due: number; // ms since epoch
  lastReview: number;
  reps: number;
  lapses: number;
  streak: number; // correct answers in a row
  mastered: boolean;
};

type CardRow = Omit<CardProgress, 'lastReview' | 'mastered'> & { last_review: number; mastered: number };

export const cardId = (type: CardType, key: string | number) => `${type}:${key}`;

/**
 * When a card counts as learned and leaves level quizzes (it still comes back in
 * overall revision): right twice in a row if you never missed it, or three times
 * in a row after a miss.
 */
export function isMastered(streak: number, lapses: number): boolean {
  return streak >= (lapses === 0 ? 2 : 3);
}

let dbPromise: Promise<SQLiteDatabase> | null = null;

export function getProgressDb(): Promise<SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await openDatabaseAsync(PROGRESS_DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS card (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          key TEXT NOT NULL,
          level INTEGER NOT NULL,
          stability REAL NOT NULL,
          difficulty REAL NOT NULL,
          due INTEGER NOT NULL,
          last_review INTEGER NOT NULL,
          reps INTEGER NOT NULL,
          lapses INTEGER NOT NULL,
          streak INTEGER NOT NULL,
          mastered INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS card_level ON card(level, mastered, due);
        CREATE TABLE IF NOT EXISTS review_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          card_id TEXT NOT NULL,
          reviewed_at INTEGER NOT NULL,
          correct INTEGER NOT NULL,
          rating INTEGER NOT NULL,
          mode TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

const fromRow = (r: CardRow): CardProgress => ({
  id: r.id,
  type: r.type,
  key: r.key,
  level: r.level,
  stability: r.stability,
  difficulty: r.difficulty,
  due: r.due,
  lastReview: r.last_review,
  reps: r.reps,
  lapses: r.lapses,
  streak: r.streak,
  mastered: r.mastered === 1,
});

/** All cards you have answered at least once, optionally for one level. */
export async function getSeenCards(level?: number): Promise<Map<string, CardProgress>> {
  const db = await getProgressDb();
  const rows =
    level === undefined
      ? await db.getAllAsync<CardRow>('SELECT * FROM card')
      : await db.getAllAsync<CardRow>('SELECT * FROM card WHERE level = ?', level);
  return new Map(rows.map((r) => [r.id, fromRow(r)]));
}

/** Estimated chance (0..1) that you still remember a card right now. */
export function recallChance(card: CardProgress, now = Date.now()): number {
  return retrievability(card.stability, (now - card.lastReview) / 86_400_000);
}

/**
 * Save an answer. Multiple choice only gives right or wrong, so: wrong is "Again",
 * right on the very first sight is "Easy" (you already knew it), otherwise "Good".
 */
export async function recordAnswer(
  card: { type: CardType; key: string; level: number },
  correct: boolean,
  mode: string,
  now = Date.now()
): Promise<CardProgress> {
  const db = await getProgressDb();
  const id = cardId(card.type, card.key);
  const row = await db.getFirstAsync<CardRow>('SELECT * FROM card WHERE id = ?', id);
  const prev = row ? fromRow(row) : null;

  const rating = !correct ? Rating.Again : prev ? Rating.Good : Rating.Easy;
  const next = review(prev, rating, now);
  const lapses = (prev?.lapses ?? 0) + (correct ? 0 : 1);
  const streak = correct ? (prev?.streak ?? 0) + 1 : 0;
  const updated: CardProgress = {
    id,
    type: card.type,
    key: card.key,
    level: card.level,
    stability: next.stability,
    difficulty: next.difficulty,
    due: next.due,
    lastReview: now,
    reps: (prev?.reps ?? 0) + 1,
    lapses,
    streak,
    mastered: isMastered(streak, lapses),
  };

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT OR REPLACE INTO card
         (id, type, key, level, stability, difficulty, due, last_review, reps, lapses, streak, mastered)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      updated.id,
      updated.type,
      updated.key,
      updated.level,
      updated.stability,
      updated.difficulty,
      updated.due,
      updated.lastReview,
      updated.reps,
      updated.lapses,
      updated.streak,
      updated.mastered ? 1 : 0
    );
    await db.runAsync(
      'INSERT INTO review_log (card_id, reviewed_at, correct, rating, mode) VALUES (?, ?, ?, ?, ?)',
      id,
      now,
      correct ? 1 : 0,
      rating,
      mode
    );
  });
  return updated;
}

export type LevelStats = { seen: number; mastered: number; due: number; weak: number };

export async function getLevelStats(now = Date.now()): Promise<Record<number, LevelStats>> {
  const db = await getProgressDb();
  const rows = await db.getAllAsync<{ level: number; seen: number; mastered: number; due: number; weak: number }>(
    `SELECT level,
            COUNT(*) AS seen,
            SUM(mastered) AS mastered,
            SUM(CASE WHEN mastered = 0 AND due <= ? THEN 1 ELSE 0 END) AS due,
            SUM(CASE WHEN mastered = 0 AND lapses > 0 THEN 1 ELSE 0 END) AS weak
       FROM card GROUP BY level`,
    now
  );
  const stats: Record<number, LevelStats> = {};
  for (const r of rows) stats[r.level] = { seen: r.seen, mastered: r.mastered, due: r.due, weak: r.weak };
  return stats;
}

/** Kanji whose cards you miss most, hardest first. */
export async function getWeakKanji(limit = 100): Promise<{ literal: string; lapses: number; level: number }[]> {
  const db = await getProgressDb();
  return db.getAllAsync<{ literal: string; lapses: number; level: number }>(
    `SELECT key AS literal, SUM(lapses) AS lapses, MAX(level) AS level
       FROM card
      WHERE type IN ('meaning', 'reading') AND mastered = 0 AND lapses > 0
      GROUP BY key
      ORDER BY SUM(lapses) DESC, MAX(difficulty) DESC
      LIMIT ?`,
    limit
  );
}

export async function resetProgress(): Promise<void> {
  const db = await getProgressDb();
  await db.execAsync('DELETE FROM card; DELETE FROM review_log;');
}
