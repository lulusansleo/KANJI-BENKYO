# Data sources and licenses

The app's kanji database (`kanji.db`) is built by `scripts/build_db.py` from:

- **KANJIDIC2** and **JMdict** by the Electronic Dictionary Research and Development Group (EDRDG),
  used under the EDRDG licence (CC BY-SA 4.0). https://www.edrdg.org/edrdg/licence.html
  Snapshot used: jamdict-data 1.5 (compiled April 2021).
- **kanji-data** by David Gouveia (MIT): JLPT N5–N1 level for each kanji, based on Jonathan Waller's lists.
  https://github.com/davidluzgouveia/kanji-data
- **open-anki-jlpt-decks** by Jamie Sinclair (MIT): JLPT level for vocabulary.
  https://github.com/jamsinclair/open-anki-jlpt-decks

Note: the JLPT has not published official kanji or vocabulary lists since 2010; levels are community estimates.
The database is derived from CC BY-SA data, so it is shared under CC BY-SA 4.0 too.
