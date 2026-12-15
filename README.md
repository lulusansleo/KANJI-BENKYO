# Kanji

A personal iOS app for learning the JLPT kanji (N5 to N1), built with Expo so it can be built and
installed on an iPhone without a Mac.

## What's in it

- `assets/db/kanji.db`: offline database of 2,211 JLPT kanji with readings, English and French meanings,
  and example words. See `data/README.md` for the schema and `data/ATTRIBUTION.md` for sources and licenses.
- `scripts/build_db.py`: rebuilds the database from the source datasets.
- `src/app/`: screens (Expo Router). Home (levels) → level grid → kanji detail with audio.

## Run it on your iPhone (no Mac needed)

You need: a Windows or Linux PC with Node.js 20+, your Apple developer account, and a free Expo account
(https://expo.dev/signup).

1. `npm install`
2. `npx eas-cli@latest login`
3. `npx eas-cli@latest build --platform ios --profile production --auto-submit`
   - The first time, EAS asks to sign in to your Apple account and creates the certificates and the
     App Store Connect app record for you. Accept the defaults.
   - The build runs in Expo's cloud (about 15–20 minutes) and is sent to TestFlight.
4. Install **TestFlight** from the App Store on your iPhone. When Apple finishes processing the build
   (usually 5–30 minutes), it shows up there. Tap Install.

To try changes faster during development, build a development client once with
`npx eas-cli@latest build --platform ios --profile development`, install it, then run `npx expo start`
on your PC and open the project from the app.

## Rebuilding the database

```
python3 scripts/build_db.py --kanji kanji.json --jamdict jamdict.db --vocab-dir vocab/ --out assets/db/kanji.db
```

Then bump `KANJI_DB_NAME` in `src/lib/db.ts` so the app copies the new file.
