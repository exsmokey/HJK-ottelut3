# HJK:n ottelut

Suomenkielinen, responsiivinen ottelusivu ja Playwright-skripti, joka lukee ottelut Palloliiton tulospalvelun selain-näkymästä. API-avaimia ei tarvita.

## Käyttöönotto

```sh
npm install
npx playwright install chromium
npm run scrape
npm run serve
```

Avaa `serve`-komennon tulostama osoite. Skripti tallentaa ottelut juureen tiedostoon `matches.json`; sivu lukee tiedoston selaimessa. Scraper vertaa uutta tulosta edelliseen `matches.json`-tiedostoon ja merkitsee muutokset (`changed`) seuraavaan haun tulokseen.

Sivusto on staattinen eikä tee verkkohakuja selaimesta. Päivitä ottelut suorittamalla scraper uudelleen. Palloliitto voi muuttaa sivun rakennetta; silloin `scripts/scrape-matches.js`-tiedoston DOM-poimintaa voi joutua päivittämään.

## Ottelutiedoston rakenne

```json
[
  {
    "id": "ottelun-yksilollinen-tunniste",
    "date": "2026-06-15",
    "time": "18:00",
    "homeTeam": "HJK",
    "awayTeam": "Vastustaja",
    "competition": "Sarja",
    "venue": "Kenttä",
    "ageGroup": "Miehet",
    "matchType": "official",
    "changed": false,
    "url": "https://tulospalvelu.palloliitto.fi/..."
  }
]
```
