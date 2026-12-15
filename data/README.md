# kanji.db (schema v1)

SQLite file bundled in the app. Tables:

- `kanji`: 2,211 JLPT kanji (N5 79, N4 166, N3 367, N2 367, N1 1,232) with strokes, grade, frequency,
  English and French meanings, on'yomi, kun'yomi, and `sort_order` (most frequent first within a level).
- `word`: 18,398 words: every JLPT vocabulary word (6,442) plus extra common words used as kanji examples.
  Meanings (English, up to 5 senses), parts of speech, JLPT level if any.
- `kanji_word`: up to 10 example words per kanji, best first (JLPT words at easier levels first, then by frequency).
- `meta`: schema version and sources.

`kanji_overview.csv` is a readable export of the same data (4 example words per kanji).

Known gaps: no example sentences yet (Tatoeba download pending); about 50 N1 kanji used mostly in
personal names have fewer than 3 example words.
