import type { SQLiteDatabase } from 'expo-sqlite';

/** File name of the bundled database. Bump it when assets/db/kanji.db changes. */
export const KANJI_DB_NAME = 'kanji-v1.db';

export const LEVELS = [5, 4, 3, 2, 1] as const;
export type Level = (typeof LEVELS)[number];

export type Kanji = {
  literal: string;
  jlpt: Level;
  strokes: number | null;
  grade: number | null;
  freq: number | null;
  meaningsEn: string[];
  meaningsFr: string[];
  onyomi: string[];
  kunyomi: string[];
};

export type KanjiSummary = Pick<Kanji, 'literal' | 'jlpt'> & { meaning: string };

export type Word = {
  id: number;
  written: string;
  reading: string;
  meanings: string[];
  pos: string[];
  jlpt: Level | null;
};

type KanjiRow = {
  literal: string;
  jlpt: Level;
  strokes: number | null;
  grade: number | null;
  freq: number | null;
  meanings_en: string;
  meanings_fr: string;
  onyomi: string;
  kunyomi: string;
};

type WordRow = {
  id: number;
  written: string;
  reading: string;
  meanings_en: string;
  pos: string;
  jlpt: Level | null;
};

const parse = (json: string): string[] => JSON.parse(json) as string[];

export async function getLevelCounts(db: SQLiteDatabase): Promise<Record<Level, number>> {
  const rows = await db.getAllAsync<{ jlpt: Level; n: number }>(
    'SELECT jlpt, COUNT(*) AS n FROM kanji GROUP BY jlpt'
  );
  const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<Level, number>;
  for (const r of rows) counts[r.jlpt] = r.n;
  return counts;
}

export async function getKanjiForLevel(db: SQLiteDatabase, level: Level): Promise<KanjiSummary[]> {
  const rows = await db.getAllAsync<{ literal: string; jlpt: Level; meanings_en: string }>(
    'SELECT literal, jlpt, meanings_en FROM kanji WHERE jlpt = ? ORDER BY sort_order',
    level
  );
  return rows.map((r) => ({ literal: r.literal, jlpt: r.jlpt, meaning: parse(r.meanings_en)[0] ?? '' }));
}

export async function getKanji(db: SQLiteDatabase, literal: string): Promise<Kanji | null> {
  const r = await db.getFirstAsync<KanjiRow>('SELECT * FROM kanji WHERE literal = ?', literal);
  if (!r) return null;
  return {
    literal: r.literal,
    jlpt: r.jlpt,
    strokes: r.strokes,
    grade: r.grade,
    freq: r.freq,
    meaningsEn: parse(r.meanings_en),
    meaningsFr: parse(r.meanings_fr),
    onyomi: parse(r.onyomi),
    kunyomi: parse(r.kunyomi),
  };
}

export async function getWordsForKanji(db: SQLiteDatabase, literal: string, limit = 10): Promise<Word[]> {
  const rows = await db.getAllAsync<WordRow>(
    `SELECT w.id, w.written, w.reading, w.meanings_en, w.pos, w.jlpt
       FROM kanji_word kw JOIN word w ON w.id = kw.word_id
      WHERE kw.kanji = ? ORDER BY kw.position LIMIT ?`,
    literal,
    limit
  );
  return rows.map((r) => ({
    id: r.id,
    written: r.written,
    reading: r.reading,
    meanings: parse(r.meanings_en),
    pos: parse(r.pos),
    jlpt: r.jlpt,
  }));
}

/** Kun'yomi are stored like "た.べる": the dot separates the kanji part from the okurigana. */
export function formatKun(kun: string): string {
  return kun.replace('.', '・');
}

/** Text to read aloud for a reading: drop the markers used in the dictionary. */
export function speakable(reading: string): string {
  return reading.replace(/[.\-]/g, '');
}
