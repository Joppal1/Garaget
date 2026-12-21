# Garage – webbversionen

Samma garage som iOS-appen, fast i webbläsaren: cyklar med komponentslitage och löparskor med
skummets återhämtning. Vanlig HTML, CSS och JavaScript, utan byggsteg.

## Köra lokalt

Sidan använder JavaScript-moduler, så den måste öppnas via en webbserver (inte genom att
dubbelklicka på `index.html`).

```bash
python3 -m http.server 8000
```

Öppna sedan <http://localhost:8000>. I VS Code går det också bra med tillägget *Live Server*.

## Filer

| Fil | Vad den gör | Motsvarighet i appen |
|---|---|---|
| `index.html` | Sidans skal: toppfält, flikar, sidor, ark | `GarageView.swift` |
| `css/style.css` | Färger, typsnitt, kort, bakgrund, ljust/mörkt läge | `Theme.swift` |
| `js/data.js` | Komponentkategorier, skumtyper, exempelcyklar och -skor | `ComponentCategory.swift`, `SampleData.swift` |
| `js/model.js` | Slitage, turer, skummets återhämtning, bakgrundspaletter | `Bike.swift`, `FoamRecovery.swift` |
| `js/store.js` | Sparar allt i webbläsarens `localStorage` | SwiftData |
| `js/app.js` | Ritar sidorna, svepen, formulären | Vyerna |
| `img/` | Bilder utan bakgrund | `Resources/` |

## Jobba tillsammans

1. Hämta senaste versionen: `git pull`
2. Gör en egen gren: `git checkout -b min-andring`
3. Ändra, testa lokalt, sedan `git add .` och `git commit -m "Beskriv ändringen"`
4. `git push -u origin min-andring` och öppna en pull request på GitHub
5. Den andra tittar igenom och trycker *Merge*

## Lägga ut sidan

- **Vercel eller Netlify** (fungerar med privata repon): logga in med GitHub, välj repot,
  inga inställningar behövs. Sidan uppdateras vid varje push till `main`.
- **GitHub Pages**: Settings → Pages → *Deploy from a branch* → `main` / `root`.
  På ett gratiskonto kräver det att repot är publikt.

## Data

Allt sparas lokalt i webbläsaren. Under Inställningar kan du exportera till en JSON-fil och
importera den på en annan dator. Vill ni att data ska följa med mellan enheter behövs en databas,
till exempel Supabase eller Firebase.

## Strava och Garmin

Synk från webben kräver en liten server (till exempel en Vercel- eller Netlify-funktion), eftersom
Stravas *Client Secret* inte får ligga i kod som skickas till webbläsaren. Lägg den som en
miljövariabel i tjänsten, aldrig i repot.
