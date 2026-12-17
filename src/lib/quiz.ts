import type { SQLiteDatabase } from 'expo-sqlite';

import { formatKun } from './db';
import { type CardProgress, type CardType, cardId, getSeenCards, recallChance } from './progress';

export type QuizMode = 'level' | 'weak' | 'revision';

export type QuizSettings = {
  mode: QuizMode;
  level?: number; // required for 'level'; optional filter for 'weak' and 'revision'
  types: CardType[];
  size: number;
};

/** One multiple-choice question. Everything the screen needs is precomputed. */
export type QuizCard = {
  id: string;
  type: CardType;
  key: string;
  level: number;
  prompt: string; // big text shown on the card
  question: string; // e.g. "What does it mean?"
  options: string[];
  answer: number; // index into options
  // Shown after answering:
  reading: string; // kana to read aloud
  details: string[];
};

type KanjiItem = {
  literal: string;
  jlpt: number;
  sort_order: number;
  meanings_en: string;
  onyomi: string;
  kunyomi: string;
};
type WordItem = { id: number; written: string; reading: string; meanings_en: string; jlpt: number; rank: number };

const parse = (s: string): string[] => JSON.parse(s) as string[];

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const meaningText = (meanings: string[]) => meanings.slice(0, 2).join(', ');

function readingText(on: string[], kun: string[]): string {
  const parts = [on[0], kun[0] ? formatKun(kun[0]) : undefined].filter(Boolean);
  return parts.join(' / ');
}

/** First sense, at most three glosses, so options stay short. */
const wordMeaningText = (senses: string[]) =>
  (senses[0] ?? '')
    .split('; ')
    .map((g) => g.replace(/\s*\([^)]*\)/g, '').trim())
    .filter(Boolean)
    .slice(0, 3)
    .join('; ');

/** Pick `count` distractors from `pool` whose text differs from the answer and from each other. */
function pickDistractors(answer: string, pool: string[], count: number): string[] {
  const seen = new Set([answer]);
  const out: string[] = [];
  for (const text of shuffle(pool)) {
    if (out.length === count) break;
    if (text && !seen.has(text)) {
      seen.add(text);
      out.push(text);
    }
  }
  return out;
}

function makeCard(
  base: Omit<QuizCard, 'options' | 'answer'>,
  answerText: string,
  pool: string[]
): QuizCard | null {
  if (!answerText) return null;
  const distractors = pickDistractors(answerText, pool, 3);
  if (distractors.length < 3) return null;
  const options = shuffle([answerText, ...distractors]);
  return { ...base, options, answer: options.indexOf(answerText) };
}

type Candidate = { type: CardType; key: string; level: number; order: number };

async function loadContent(db: SQLiteDatabase, level?: number) {
  const where = level === undefined ? '' : 'WHERE jlpt = ?';
  const args = level === undefined ? [] : [level];
  const kanji = await db.getAllAsync<KanjiItem>(
    `SELECT literal, jlpt, sort_order, meanings_en, onyomi, kunyomi FROM kanji ${where} ORDER BY jlpt DESC, sort_order`,
    ...args
  );
  const words = await db.getAllAsync<WordItem>(
    `SELECT id, written, reading, meanings_en, jlpt, rank FROM word
      WHERE jlpt IS NOT NULL ${level === undefined ? '' : 'AND jlpt = ?'} ORDER BY jlpt DESC, rank`,
    ...args
  );
  return { kanji, words };
}

/** Build the list of questions for one quiz session. */
export async function buildSession(db: SQLiteDatabase, settings: QuizSettings, now = Date.now()): Promise<QuizCard[]> {
  const { mode, level, types, size } = settings;
  const { kanji, words } = await loadContent(db, level);
  const progress = await getSeenCards(level);

  // Every possible card at this scope, in learning order.
  const candidates: Candidate[] = [];
  const wordsByLevel = new Map<number, WordItem[]>();
  for (const w of words) {
    if (!wordsByLevel.has(w.jlpt)) wordsByLevel.set(w.jlpt, []);
    wordsByLevel.get(w.jlpt)!.push(w);
  }
  let order = 0;
  for (const k of kanji) {
    if (types.includes('meaning')) candidates.push({ type: 'meaning', key: k.literal, level: k.jlpt, order: order++ });
    if (types.includes('reading')) candidates.push({ type: 'reading', key: k.literal, level: k.jlpt, order: order++ });
  }
  if (types.includes('vocab')) {
    // Interleave vocabulary with kanji by spreading words across the same order range.
    const step = Math.max(1, order / Math.max(1, words.length));
    words.forEach((w, i) =>
      candidates.push({ type: 'vocab', key: String(w.id), level: w.jlpt, order: i * step + 0.5 })
    );
  }

  const withProgress = candidates.map((c) => ({ c, p: progress.get(cardId(c.type, c.key)) }));
  let picked: Candidate[];

  if (mode === 'level') {
    // Not yet learned: due reviews first, then new cards, then seen cards you're most likely to forget.
    const open = withProgress.filter(({ p }) => !p?.mastered);
    const due = open.filter(({ p }) => p && p.due <= now).sort((a, b) => a.p!.due - b.p!.due);
    const fresh = open.filter(({ p }) => !p).sort((a, b) => a.c.order - b.c.order);
    const later = open
      .filter(({ p }) => p && p.due > now)
      .sort((a, b) => recallChance(a.p!, now) - recallChance(b.p!, now));
    picked = [...due, ...fresh, ...later].slice(0, size).map(({ c }) => c);
  } else if (mode === 'weak') {
    const weak = withProgress.filter(({ p }) => p && !p.mastered && p.lapses > 0) as {
      c: Candidate;
      p: CardProgress;
    }[];
    weak.sort((a, b) => b.p.lapses - a.p.lapses || b.p.difficulty - a.p.difficulty);
    picked = weak.slice(0, size).map(({ c }) => c);
  } else {
    // Revision: everything you've seen, including learned cards, least remembered first.
    const seen = withProgress.filter(({ p }) => p) as { c: Candidate; p: CardProgress }[];
    seen.sort((a, b) => recallChance(a.p, now) - recallChance(b.p, now) + (Math.random() - 0.5) * 0.05);
    picked = seen.slice(0, size).map(({ c }) => c);
  }

  // Distractors come from the same JLPT level, so options look alike.
  const kanjiByLiteral = new Map(kanji.map((k) => [k.literal, k]));
  const wordById = new Map(words.map((w) => [String(w.id), w]));
  const meaningPool = new Map<number, string[]>();
  const readingPool = new Map<number, string[]>();
  for (const k of kanji) {
    if (!meaningPool.has(k.jlpt)) {
      meaningPool.set(k.jlpt, []);
      readingPool.set(k.jlpt, []);
    }
    meaningPool.get(k.jlpt)!.push(meaningText(parse(k.meanings_en)));
    readingPool.get(k.jlpt)!.push(readingText(parse(k.onyomi), parse(k.kunyomi)));
  }
  const vocabPool = new Map<number, string[]>();
  for (const [lvl, list] of wordsByLevel) vocabPool.set(lvl, list.map((w) => wordMeaningText(parse(w.meanings_en))));

  const cards: QuizCard[] = [];
  for (const c of shuffle(picked)) {
    const id = cardId(c.type, c.key);
    if (c.type === 'vocab') {
      const w = wordById.get(c.key);
      if (!w) continue;
      const senses = parse(w.meanings_en);
      const card = makeCard(
        {
          id, type: 'vocab', key: c.key, level: c.level,
          prompt: w.written,
          question: 'What does this word mean?',
          reading: w.reading,
          details: [w.reading, ...senses.slice(0, 3)],
        },
        wordMeaningText(senses),
        vocabPool.get(c.level) ?? []
      );
      if (card) cards.push(card);
    } else {
      const k = kanjiByLiteral.get(c.key);
      if (!k) continue;
      const meanings = parse(k.meanings_en);
      const on = parse(k.onyomi);
      const kun = parse(k.kunyomi);
      const details = [
        meanings.join(', '),
        on.length ? `On: ${on.join('、')}` : '',
        kun.length ? `Kun: ${kun.map(formatKun).join('、')}` : '',
      ].filter(Boolean);
      const isMeaning = c.type === 'meaning';
      const card = makeCard(
        {
          id, type: c.type, key: c.key, level: c.level,
          prompt: k.literal,
          question: isMeaning ? 'What does this kanji mean?' : 'How is this kanji read?',
          reading: [on[0], kun[0]].filter(Boolean).map((r) => r.replace(/[.\-]/g, '')).join('、'),
          details,
        },
        isMeaning ? meaningText(meanings) : readingText(on, kun),
        (isMeaning ? meaningPool : readingPool).get(c.level) ?? []
      );
      if (card) cards.push(card);
    }
  }
  return cards;
}
