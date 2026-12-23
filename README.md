# Garage – web version

The same garage as the iOS app, in the browser: bikes with component wear and running shoes with
foam recovery. Plain HTML, CSS and JavaScript modules, bundled with Vite.

## Running locally

```bash
npm install
npm run dev
```

Then open the address Vite prints (usually <http://localhost:5173>).

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with live reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint, including the check that comments are in English |
| `npm run format:check` | Prettier check |

## Files

| File | What it does | Counterpart in the app |
|---|---|---|
| `index.html` | The page shell: top bar, tabs, pages, sheets | `GarageView.swift` |
| `css/style.css` | Colours, fonts, cards, background, light/dark mode | `Theme.swift` |
| `src/data.js` | Component categories, foam types, one sample bike and pair of shoes | `ComponentCategory.swift`, `SampleData.swift` |
| `src/model.js` | Wear, rides, foam recovery, background palettes | `Bike.swift`, `FoamRecovery.swift` |
| `src/activities.js` | Puts imported activities on the right bike, wheelset or shoe, without duplicates | – |
| `src/news.js` | The list behind the bell. Add an entry here when something new is released | – |
| `src/core/strava.js` | The Strava connection: signing in and fetching | – |
| `supabase/` | The database tables, and the server function for Strava | – |
| `src/i18n/format.js` | Numbers, dates, distances and durations in the chosen language | – |
| `src/core/validate.js` | Cleans all data from outside (import, account, localStorage) before the app uses it | – |
| `src/core/state.js` | The garage the app is showing (one state object) | SwiftData |
| `src/core/storage.js` | `localStorage` keys, reading and writing, key migration | SwiftData |
| `src/core/account.js` | Saving, syncing to the account, sign-in state, pictures | – |
| `src/core/transfer.js` | Sample data, export to and import from a file | – |
| `src/core/index.js` | The data layer's public surface, which the views import | – |
| `src/api/index.js` | The backend interface (sign-in, saved garage, pictures) | – |
| `src/api/*.js` | Its Supabase implementation, one file per concern, plus `config.js` for the settings | – |
| `src/main.js` | Starts the app: buttons, clicks, tab visibility, sign-in at start | – |
| `src/ui/shell.js` | Draws the whole page (top bar, tabs, pages, background) from the state | The views |
| `src/ui/bike-page.js`, `shoe-page.js`, `components.js` | The page of a bike and of a shoe, and the pieces they share | The views |
| `src/ui/sheets/` | The forms: bike, component, ride (`bike.js`), shoe, run (`shoe.js`), settings | The sheets |
| `src/ui/forms.js` | The sheet itself and the building blocks of the forms | The sheets |
| `src/ui/login.js`, `account.js` | The sign-in view and the account button in the top bar | – |
| `src/ui/pager.js`, `background.js`, `theme.js`, `selection.js` | Swiping, the colour background, light/dark mode, which item is selected | – |
| `src/ui/html.js`, `translate.js` | Escaping html templates, and translated text inside them | – |
| `src/ui/context.js`, `dom.js`, `icons.js`, `names.js` | Shared view state, small DOM helpers, icons, built-in names | – |
| `public/img/` | The site's icon | `Resources/` |

The views talk to `src/core`, and `src/core` talks to the backend only through the interface in
`src/api/index.js`. Tests replace it with an in-memory fake (`tests/helpers/fakeBackend.js`, or
`setBackend` from `src/core`), so nothing in the test suite touches the network.

See `REFACTOR-PLAN.md` for where the code structure is heading.

## Configuration

Sign-in and sync use Supabase and are configured with environment variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_STRAVA_CLIENT_ID` (optional, see Strava below)

Locally, copy `.env.example` to `.env.local` and fill it in. Restart `npm run dev` after changing
it. Leave the file out, or the values empty, to run without an account: everything is then saved in
the browser only. On Vercel, set the same two variables under Project Settings → Environment
Variables, for each environment that should have sign-in. They are read at build time, so redeploy
after changing them. For email sign-in to work from a given address, that address must also be in
Supabase under Authentication → URL Configuration → Redirect URLs.

## Translations

All text shown to the user lives in `src/i18n/`, one file per language: English (`en.js`, the base),
Swedish, French, Spanish and German. A message is a string with `{placeholders}`, or an object of plural
forms (`{ one: ..., other: ... }`) that is chosen from the `count` parameter. Messages contain no markup.

```js
t('shoe.readyIn', { duration: '2 h' })              // plain text
th('login.sentTo', { email: html`<strong>${address}</strong>` })   // markup around a value
```

The language is chosen in Settings. "Automatic" (the default) follows the browser's language list and
falls back to English when none of them is available.

Numbers, dates, distances and durations are formatted in `src/i18n/format.js`, which follows the chosen
language (`meta.intlLocale` in each catalog gives the Intl locale, for example `de-DE`). Typed numbers are
read with `parseNumber`, which accepts both `,` and `.` as the decimal separator.

**Adding a language:** copy `en.js` to a new file (for example `it.js`), translate the values, give it a
`meta.languageName` in its own language and a `meta.intlLocale`, and register it in `src/i18n/index.js`. Tests then check that it
has exactly the same keys and placeholders as English, only uses plural forms that language has, is not
just a copy of English, and shows no raw keys on any screen.

English defines every key and is the fallback. A test checks that every key used in the code exists and
that no key is unused. ESLint rejects Swedish letters in strings outside `src/i18n/`.

The French, Spanish and German texts were written without a native review and should be checked by a
native speaker before release.

## Working together

1. Get the latest version: `git pull`
2. Make a branch of your own: `git checkout -b my-change`
3. Change, test locally, then `git add .` and `git commit -m "Describe the change"`
4. `git push -u origin my-change` and open a pull request on GitHub
5. The other person reviews it and presses *Merge*

## Deploying

- **Vercel or Netlify** (both work with private repos): sign in with GitHub, pick the repo. The
  build command is `npm run build` and the output folder is `dist`. The site updates on every push
  to `main`.
- **GitHub Pages**: Settings → Pages → *Deploy from a branch*. This needs the built `dist/` folder,
  and on a free account the repo has to be public.

## Data

Without an account everything is saved locally in the browser. Under Settings you can export to a
JSON file and import it on another computer. Signed-in users have their garage stored in Supabase,
so it follows them between devices.

## Strava and Garmin

Activities come from Strava. Garmin activities are included when Garmin Connect is linked to Strava.

### Setting up

1. In Supabase, open SQL Editor and run `supabase/strava.sql` (after `supabase/schema.sql`).
2. In Supabase, open Edge Functions → Secrets and add `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET`.
3. Publish the server function from the project folder:
   ```bash
   npx supabase login
   npx supabase functions deploy strava --project-ref <the first part of the Supabase address>
   ```
4. On Vercel, add `VITE_STRAVA_CLIENT_ID` and redeploy. Without it, Strava is hidden.
5. On strava.com/settings/api, the callback domain must be the site's domain, without `https://`.
   `localhost` always works.

The Client Secret must only be in step 2: never in the code, a `VITE_` variable or the repo.

### How it works

- The browser calls `supabase/functions/strava`, which holds the secret and the users' tokens and passes the
  activities on. It never writes to `garages`: the browser saves the whole garage and would overwrite it.
- `src/core/strava.js` fetches when the page is opened, at most every ten minutes. `src/activities.js` puts
  the activities on the right equipment, moves them when their gear changes and removes deleted ones.
- Gear is linked with `stravaGearIds` on a bike, wheelset or shoe. Strava has no wheelsets, so use one Strava
  bike per combination.
- Strava's API policy (6.2) says that its data may be cached for at most seven days. Older activities are
  therefore summed up into `synced` on the bike or shoe. This happens when the garage is opened.
- The lists of recent rides and runs also show older activities, up to a year back. They are fetched when the
  page is opened and are only kept in memory (`olderActivities`).
- `settings.syncFrom` is the first day that is still fetched. An activity uploaded to Strava more than a week
  late can be missed, and has to be logged by hand.

### Left to do

- Strava's webhook, so that disconnecting on Strava or deleting an activity shows without opening the garage.
  The policy sets a time limit for this. Do it before asking Strava for more than ten users.
- Strava's official "Connect with Strava" button and "Powered by Strava" logo, before such a review.
- Strava changes the address of its API during 2027 (see its changelog). Set the secret `STRAVA_API_URL` then.
