# HJK-ottelut3

Suomenkielinen HJK:n ottelusivusto.

## Haku

Ottelut haetaan Playwright-skriptillä Palloliiton julkisesta sivusta, eikä API-avainta tarvita:

```bash
npm install
npx playwright install chromium
npm run scrape
```

Ottelutiedot tallentuvat `matches.json`-tiedostoon.

## Paikallinen esikatselu

```bash
npm run serve
```

## Julkaisu

1. Ota GitHub Pages käyttöön repositorion **Settings → Pages → Build and deployment → GitHub Actions** -kohdassa.
2. Aja **Hae HJK:n ottelut** -workflow Actions-välilehdeltä. Workflow hakee ja sitouttaa `matches.json`-tiedoston.
3. **Julkaise GitHub Pagesiin** -workflow julkaisee sivuston automaattisesti jokaisen `main`-haaran muutoksen jälkeen.

Scraper workflow voidaan ajaa myös käsin tai kerran vuorokaudessa ajastetusti.
