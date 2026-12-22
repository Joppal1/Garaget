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
| `js/data.js` | Component categories, foam types, sample bikes and shoes | `ComponentCategory.swift`, `SampleData.swift` |
| `js/model.js` | Wear, rides, foam recovery, background palettes | `Bike.swift`, `FoamRecovery.swift` |
| `js/store.js` | Saves everything in `localStorage` and syncs to the account | SwiftData |
| `js/cloud.js` | Sign-in, database and image storage through Supabase | – |
| `js/config.js` | Supabase project URL and public key | – |
| `js/app.js` | Draws the pages, the swiping and the forms | The views |
| `public/img/` | Images without background | `Resources/` |

See `REFACTOR-PLAN.md` for where the code structure is heading.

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

Syncing from the web needs a small server (for example a Vercel or Netlify function), because the
Strava *Client Secret* must not be in code that is sent to the browser. Put it in an environment
variable in the service, never in the repo.
