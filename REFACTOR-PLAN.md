# Garage web app: refactor plan

Based on a read of index.html, app.js, cloud.js, store.js, model.js, data.js and config.js. style.css was not reviewed.

## Decisions
- Languages: English, Swedish, French, Spanish and German.
- All code is in English: identifiers, comments, i18n keys, storage keys, docs and commit messages.
- The code stays generic. Nothing is tied to one language or country. Swedish text lives only in sv.js.
- English (en.js) is the base and fallback locale. Other languages are added as plain translation files.
- Build tool: Vite, with Vitest for tests. Hosting stays on Vercel.

## What I found
- app.js is about 950 lines and mixes rendering, forms, login, theme, swipe and event wiring.
- All UI text is hard-coded Swedish, spread over app.js, model.js and data.js.
- Swedish also appears in code: comments, the MARK section titles, the README, the localStorage keys (cykelgarage.*) and the import error text.
- Formatters are fixed to sv-SE, and the plural logic is hand-written in app.js.
- Templates are HTML strings with a manual esc() call, so a missed esc() is an XSS bug.
- Supabase calls are isolated in cloud.js, but store.js reaches into them directly.
- The app uses one global mutable state object, with a manual save() and render() after each change.
- Config is committed in config.js, and supabase-js is loaded from a CDN at run time.
- There are no tests or linter, including for the sanitizer added to store.js.
- Strava and Garmin sync is promised but has no place in the structure yet.

## Target structure (Vite, ES modules, src/ folder)
- src/i18n/: en.js (base), sv.js, fr.js, es.js, de.js and an index.js with t(key, params).
- src/core/: state.js, storage.js (localStorage), validate.js (the sanitizer moved out of store.js).
- src/api/: Supabase client, auth, garage and images, plus a stub for future Strava sync.
- src/domain/: wear.js, recovery.js, palette.js, with no DOM access.
- src/ui/: one file per view (bike-page, shoe-page, sheets, login, account), plus a shared html helper.
- src/main.js stays as a thin bootstrap. index.html, css and img move to Vite's layout.

## Steps, in order
1. Set up Vite, Vitest, ESLint and Prettier. Move the current files in unchanged and check the app still works.
2. Translate all Swedish comments, section titles, the README and error messages in code to English. Add an ESLint rule or check to keep non-English text out of code.
3. Rename the cykelgarage.* storage keys to English names, with a one-time migration that copies the old data and keeps it until the new key is saved.
4. Install supabase-js from npm so Vite bundles it. This replaces the CDN import and fixes review finding 2.
5. Move config to VITE_ env variables, with a .env.example in the repo. Set the values in Vercel.
6. Add unit tests for model.js and the sanitizer, using hostile input, as the safety net.
7. Move the sanitizer into core/validate.js.
8. Add a tagged-template html helper that escapes by default, then convert templates view by view.
9. Extract i18n: move all UI strings into en.js as the base and add t(). Use Intl.PluralRules for plurals.
10. Add sv, fr, es and de, and a language setting. The default comes from the browser, falling back to English.
11. Make dates, numbers and units go through one locale-aware formatter module.
12. Add a test that fails if a key is missing in any of the five language files.
13. Split cloud.js and store.js into api/ and core/, behind a small interface so tests can use a fake.
14. Split app.js by view, one extraction per commit, checking behaviour by hand after each.
15. Put vercel.json with the CSP in the repo. Vite output needs a check of script-src, since there is no CDN.
16. Revisit render(): per-view updates, or keep it if the cost stays small.

## Risks and open questions
- Machine translations for fr, es and de need a native review before release.
- The iOS app shares the data model, so field names must stay compatible.
- Stored data has no language. Names the user typed stay as they are, but built-in sample names and component names such as "Kedja" are saved as Swedish text.
- Component names should become keys, with the label translated on display.
- Renaming storage keys without the migration in step 3 would hide every user's saved garage.
- Sample data (bike and shoe names) should be neutral and not Swedish-specific.
- Work happens on one branch (refactor-work) with one commit per step. Merge to main after a manual check in the browser.
- Step 9 is done: strings live in src/i18n (en.js base).
- Step 10 is done: fr, es and de added, a language setting in Settings ("Automatic" follows the browser, English is the fallback).
- Step 11 is done: src/i18n/format.js formats numbers, dates, distances and durations for the chosen language, and parseNumber reads typed numbers with either decimal separator.
- Step 12 was already covered: the key and placeholder parity test between all language files was written in steps 9 and 10.
- Step 13 is done: src/api (Supabase behind one backend interface) and src/core (state, storage, account, transfer). A Strava/Garmin stub was left out on purpose, since nothing would use it yet.
- Step 14 is done: app.js (about 950 lines) is now src/main.js (about 90 lines of wiring) plus one file per view under src/ui, none over 130 lines. Views reach the page redraw through src/ui/context.js, so no view imports the shell.
- Component names are shown from the category (built-in names are translated, custom names are kept).
- Step 5 is done: config comes from VITE_ variables. The CSP in step 15 must name the Supabase host, so generate vercel.json from the same variable, or list the host explicitly.
