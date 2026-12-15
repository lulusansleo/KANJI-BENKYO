"""Build the offline kanji database bundled with the app.

Sources (all free to use with attribution, see data/ATTRIBUTION.md):
  - kanji-data (MIT): JLPT level per kanji (Jonathan Waller's N5-N1 lists)
  - KANJIDIC2 + JMdict (EDRDG, CC BY-SA), via the jamdict-data package
  - open-anki-jlpt-decks (MIT): JLPT level per vocabulary word

Usage:
  python3 build_db.py --kanji kanji.json --jamdict jamdict.db \
      --vocab-dir dir_with_n5..n1.csv --out kanji.db
"""
import argparse
import csv
import json
import os
import re
import sqlite3
from collections import defaultdict

WORDS_PER_KANJI = 10
LEVELS = [5, 4, 3, 2, 1]
KANJI_RE = re.compile(r"[一-鿿㐀-䶿々]")

SCHEMA = """
CREATE TABLE kanji (
  literal TEXT PRIMARY KEY,
  jlpt INTEGER NOT NULL,          -- 5 = N5 ... 1 = N1
  strokes INTEGER,
  grade INTEGER,                  -- Japanese school grade (8 = secondary school)
  freq INTEGER,                   -- newspaper frequency rank (1 = most common)
  meanings_en TEXT NOT NULL,      -- JSON array
  meanings_fr TEXT NOT NULL,      -- JSON array (may be empty)
  onyomi TEXT NOT NULL,           -- JSON array, katakana
  kunyomi TEXT NOT NULL,          -- JSON array, hiragana ("." marks okurigana)
  sort_order INTEGER NOT NULL     -- order to learn within a level
);
CREATE TABLE word (
  id INTEGER PRIMARY KEY,         -- JMdict entry id when matched, else negative
  written TEXT NOT NULL,
  reading TEXT NOT NULL,
  meanings_en TEXT NOT NULL,      -- JSON array of senses, each a "; "-joined string
  pos TEXT NOT NULL,              -- JSON array of part-of-speech labels
  jlpt INTEGER,                   -- JLPT vocab level, NULL if not on a list
  common INTEGER NOT NULL,        -- 1 if JMdict marks it as a common word
  rank INTEGER NOT NULL           -- lower = more useful
);
CREATE TABLE kanji_word (
  kanji TEXT NOT NULL REFERENCES kanji(literal),
  word_id INTEGER NOT NULL REFERENCES word(id),
  position INTEGER NOT NULL,      -- 0 = best example for this kanji
  PRIMARY KEY (kanji, word_id)
);
CREATE INDEX kanji_jlpt ON kanji(jlpt, sort_order);
CREATE INDEX kanji_word_kanji ON kanji_word(kanji, position);
CREATE INDEX word_jlpt ON word(jlpt);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
"""


def priority_rank(tags):
    """Smaller is more frequent. Based on JMdict priority tags."""
    best = 100
    for t in tags:
        if t.startswith("nf"):
            best = min(best, int(t[2:]))
        elif t in ("news1", "ichi1", "spec1", "gai1"):
            best = min(best, 24)
        elif t in ("news2", "ichi2", "spec2", "gai2"):
            best = min(best, 48)
    return best


def load_vocab(vocab_dir):
    """(written, reading) -> (level, csv meaning). Easiest level wins."""
    vocab = {}
    for level in LEVELS:
        with open(os.path.join(vocab_dir, f"n{level}.csv"), encoding="utf-8") as f:
            for row in csv.DictReader(f):
                written, reading = row["expression"].strip(), row["reading"].strip()
                if reading.endswith("する") and not written.endswith("する"):
                    reading = reading[:-2]
                key = (written, reading)
                if key not in vocab:
                    vocab[key] = (level, row["meaning"].strip())
    return vocab


def load_jmdict(jam):
    entries = {}
    kanji_forms = defaultdict(list)
    for kid, idseq, text in jam.execute("SELECT ID, idseq, text FROM Kanji"):
        kanji_forms[idseq].append((kid, text))
    kana_forms = defaultdict(list)
    for kid, idseq, text, nokanji in jam.execute("SELECT ID, idseq, text, nokanji FROM Kana"):
        kana_forms[idseq].append((kid, text))
    kjp = defaultdict(list)
    for kid, t in jam.execute("SELECT kid, text FROM KJP"):
        kjp[kid].append(t)
    knp = defaultdict(list)
    for kid, t in jam.execute("SELECT kid, text FROM KNP"):
        knp[kid].append(t)
    senses = defaultdict(list)
    for sid, idseq in jam.execute("SELECT ID, idseq FROM Sense ORDER BY ID"):
        senses[idseq].append(sid)
    gloss = defaultdict(list)
    for sid, text in jam.execute("SELECT sid, text FROM SenseGloss WHERE lang='eng' OR lang IS NULL OR lang=''"):
        gloss[sid].append(text)
    pos = defaultdict(list)
    for sid, text in jam.execute("SELECT sid, text FROM pos"):
        pos[sid].append(text)

    for idseq in set(kanji_forms) | set(kana_forms):
        sense_texts = ["; ".join(gloss[s]) for s in senses[idseq] if gloss[s]]
        if not sense_texts:
            continue
        pos_labels = []
        for s in senses[idseq]:
            for p in pos[s]:
                if p not in pos_labels:
                    pos_labels.append(p)
        entries[idseq] = {
            "kanji": [(t, kjp[k]) for k, t in kanji_forms[idseq]],
            "kana": [(t, knp[k]) for k, t in kana_forms[idseq]],
            "senses": sense_texts[:5],
            "pos": pos_labels[:4],
        }
    return entries


def load_kanjidic(jam, literals):
    info = {}
    q = "SELECT ID, literal, stroke_count, grade, freq FROM character"
    for cid, lit, strokes, grade, freq in jam.execute(q):
        if lit in literals:
            info[lit] = {
                "cid": cid, "strokes": strokes,
                "grade": int(grade) if grade else None,
                "freq": int(freq) if freq else None,
                "en": [], "fr": [], "on": [], "kun": [],
            }
    by_cid = {v["cid"]: v for v in info.values()}
    q = ("SELECT g.cid, r.r_type, r.value FROM reading r "
         "JOIN rm_group g ON g.ID = r.gid ORDER BY r.rowid")
    for cid, rtype, value in jam.execute(q):
        if cid in by_cid:
            if rtype == "ja_on":
                by_cid[cid]["on"].append(value)
            elif rtype == "ja_kun":
                by_cid[cid]["kun"].append(value)
    q = ("SELECT g.cid, m.m_lang, m.value FROM meaning m "
         "JOIN rm_group g ON g.ID = m.gid ORDER BY m.rowid")
    for cid, lang, value in jam.execute(q):
        if cid in by_cid:
            if lang in ("", None, "en"):
                by_cid[cid]["en"].append(value)
            elif lang == "fr":
                by_cid[cid]["fr"].append(value)
    return info


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kanji", required=True)
    ap.add_argument("--jamdict", required=True)
    ap.add_argument("--vocab-dir", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    with open(args.kanji, encoding="utf-8") as f:
        kd = json.load(f)
    jlpt_kanji = {k: v for k, v in kd.items() if v.get("jlpt_new")}

    jam = sqlite3.connect(args.jamdict)
    kdic = load_kanjidic(jam, set(jlpt_kanji))
    entries = load_jmdict(jam)
    vocab = load_vocab(args.vocab_dir)

    # Build candidate words: one per (JMdict entry, best kanji spelling).
    words = {}
    for idseq, e in entries.items():
        if not e["kanji"]:
            continue
        written, wtags = e["kanji"][0]
        reading, rtags = e["kana"][0] if e["kana"] else ("", [])
        level, _ = None, None
        for kt, _tags in e["kanji"]:
            for rt, _rt in e["kana"]:
                if (kt, rt) in vocab:
                    written, reading = kt, rt
                    level = vocab[(kt, rt)][0]
                    break
            if level:
                break
        tags = wtags + rtags
        common = int(any(t in tags for t in ("news1", "ichi1", "spec1", "gai1", "spec2")))
        pr = priority_rank(tags)
        # JLPT words first, easier levels first, then by frequency.
        # Rare words (pr == 100) rank last: only used for kanji with few others.
        rank = (0 if level else 1) * 1000 + (6 - (level or 0)) * 100 + pr
        if not level and pr >= 100:
            rank = 9000 + len(written)
        words[idseq] = {
            "id": idseq, "written": written, "reading": reading,
            "senses": e["senses"], "pos": e["pos"], "jlpt": level,
            "common": common, "rank": rank,
        }

    # Vocabulary words not matched in JMdict keep their list meaning.
    matched = {(w["written"], w["reading"]) for w in words.values()}
    jm_written = {t for e in entries.values() for t, _ in e["kanji"]}
    fake_id = -1
    for (written, reading), (level, meaning) in vocab.items():
        if (written, reading) in matched or written in jm_written:
            continue  # alternate reading of a word we already have
        if not KANJI_RE.search(written) or re.search(r"[～〜(),、]", written):
            continue  # affixes and annotated entries make poor cards
        words[fake_id] = {
            "id": fake_id, "written": written, "reading": reading,
            "senses": [meaning], "pos": [], "jlpt": level, "common": 1,
            "rank": (6 - level) * 100 + 50,
        }
        fake_id -= 1

    by_kanji = defaultdict(list)
    for w in words.values():
        for ch in set(w["written"]):
            if ch in jlpt_kanji:
                by_kanji[ch].append(w)

    if os.path.exists(args.out):
        os.remove(args.out)
    out = sqlite3.connect(args.out)
    out.executescript(SCHEMA)

    used_words = set()
    for level in LEVELS:
        lits = [k for k, v in jlpt_kanji.items() if v["jlpt_new"] == level]
        # Learn the most frequent kanji first.
        lits.sort(key=lambda k: (kd[k].get("freq") or 9999, kd[k].get("strokes") or 99))
        for order, lit in enumerate(lits):
            k = kdic.get(lit, {})
            src = kd[lit]
            meanings_en = k.get("en") or src.get("meanings") or []
            out.execute(
                "INSERT INTO kanji VALUES (?,?,?,?,?,?,?,?,?,?)",
                (lit, level, k.get("strokes") or src.get("strokes"),
                 k.get("grade") or src.get("grade"), k.get("freq") or src.get("freq"),
                 json.dumps(meanings_en, ensure_ascii=False),
                 json.dumps(k.get("fr", []), ensure_ascii=False),
                 json.dumps(k.get("on") or src.get("readings_on", []), ensure_ascii=False),
                 json.dumps(k.get("kun") or src.get("readings_kun", []), ensure_ascii=False),
                 order))
            cands = sorted(by_kanji[lit], key=lambda w: (w["rank"], len(w["written"])))
            for pos_i, w in enumerate(cands[:WORDS_PER_KANJI]):
                out.execute("INSERT INTO kanji_word VALUES (?,?,?)", (lit, w["id"], pos_i))
                used_words.add(w["id"])

    # Keep every JLPT word (for vocab cards) plus words used as kanji examples.
    for w in words.values():
        if w["id"] in used_words or w["jlpt"]:
            out.execute(
                "INSERT INTO word VALUES (?,?,?,?,?,?,?,?)",
                (w["id"], w["written"], w["reading"],
                 json.dumps(w["senses"], ensure_ascii=False),
                 json.dumps(w["pos"], ensure_ascii=False),
                 w["jlpt"], w["common"], w["rank"]))

    out.executemany("INSERT INTO meta VALUES (?,?)", [
        ("schema_version", "1"),
        ("sources", "kanji-data (MIT); KANJIDIC2 and JMdict (EDRDG, CC BY-SA 4.0); "
                    "open-anki-jlpt-decks (MIT)"),
    ])
    out.commit()
    out.execute("VACUUM")
    out.close()


if __name__ == "__main__":
    main()
