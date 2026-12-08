#!/usr/bin/env node
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const SOURCE_URL = 'https://tulospalvelu.palloliitto.fi/club/1/matches/fixture';
const OUTPUT_PATH = path.resolve(process.cwd(), 'matches.json');
const DATE_PATTERN = /(?:\b\d{1,2}\.\d{1,2}\.\d{4}\b|\b\d{4}-\d{2}-\d{2}\b)/g;

function canonicalDate(value) {
  const text = String(value || '').trim();
  const iso = text.match(/\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];
  const fi = text.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return fi ? `${fi[3]}-${fi[2].padStart(2, '0')}-${fi[1].padStart(2, '0')}` : '';
}

function normalizeText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function classifyType(competition) {
  return /harjoitus|ystävyy|friendly|practice/i.test(competition) ? 'friendly' : 'official';
}

function matchIdentity(match) {
  if (match.url) {
    const id = match.url.match(/(?:match|game|fixture)[^\d]*(\d{4,})/i)?.[1];
    if (id) return `source:${id}`;
  }
  return [match.homeTeam, match.awayTeam, match.competition].map((part) => normalizeText(part).toLocaleLowerCase('fi-FI')).join('|');
}

function significantFields(match) {
  return ['date', 'time', 'homeTeam', 'awayTeam', 'competition', 'venue'].map((key) => normalizeText(match[key])).join('|');
}

async function readPrevious() {
  try {
    const data = JSON.parse(await fs.readFile(OUTPUT_PATH, 'utf8'));
    return Array.isArray(data) ? data : Array.isArray(data.matches) ? data.matches : [];
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return [];
    throw error;
  }
}

async function scrapeVisibleMatches(page) {
  await page.goto(SOURCE_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(5000);
  return page.evaluate(() => {
    const datePattern = /(?:\b\d{1,2}\.\d{1,2}\.\d{4}\b|\b\d{4}-\d{2}-\d{2}\b)/g;
    const timePattern = /\b([01]?\d|2[0-3]):[0-5]\d\b/;
    const selectors = 'tr, article, li, [class*="match" i], [class*="fixture" i], [class*="event" i]';
    const candidates = [...document.querySelectorAll(selectors)].map((element) => {
      const text = (element.innerText || '').replace(/\s+/g, ' ').trim();
      const dates = [...new Set(text.match(datePattern) || [])];
      if (!text || dates.length !== 1) return null;
      const anchors = [...element.querySelectorAll('a')]
        .map((anchor) => ({ text: (anchor.innerText || anchor.textContent || '').replace(/\s+/g, ' ').trim(), href: anchor.href }))
        .filter((anchor) => anchor.text && anchor.text.length < 100);
      const cells = [...element.querySelectorAll('th, td')].map((cell) => (cell.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
      return { element, text, date: dates[0], anchors, cells };
    }).filter(Boolean);

    const results = [];
    for (const candidate of candidates) {
      const { element, text, date, anchors, cells } = candidate;
      let homeTeam = '';
      let awayTeam = '';
      const lineTexts = (element.innerText || '').split(/\n+/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
      const separatedLine = lineTexts.find((line) => /\s(?:vs\.?|v\.?|–|—|-(?!\d))\s/i.test(line));
      if (separatedLine) {
        const parts = separatedLine.split(/\s+(?:vs\.?|v\.?|–|—|-(?!\d))\s+/i).map((part) => part.trim()).filter(Boolean);
        if (parts.length >= 2) [homeTeam, awayTeam] = parts;
      }
      if ((!homeTeam || !awayTeam) && anchors.length >= 2) {
        const likelyTeams = anchors.filter((anchor) => !/ottelu|tulos|sarja|joukkue|lisätiedot/i.test(anchor.text));
        if (likelyTeams.length >= 2) [homeTeam, awayTeam] = [likelyTeams[0].text, likelyTeams[1].text];
      }
      if ((!homeTeam || !awayTeam) && cells.length >= 3) {
        const nonDateCells = cells.filter((cell) => !datePattern.test(cell) && !timePattern.test(cell));
        datePattern.lastIndex = 0;
        if (nonDateCells.length >= 2) [homeTeam, awayTeam] = [nonDateCells[0], nonDateCells[1]];
      }
      if (!homeTeam || !awayTeam || homeTeam === awayTeam) continue;
      const clean = (value) => value.replace(datePattern, '').replace(timePattern, '').replace(/\s+/g, ' ').trim();
      const competition = clean(lineTexts.find((line) => /sarja|liiga|cup|cup|divisioona|karsinta|turnaus/i.test(line)) || '');
      const venue = clean(lineTexts.find((line) => /kenttä|stadion|areena|hall|urheilupark/i.test(line)) || '');
      const time = text.match(timePattern)?.[0] || '';
      const matchLink = anchors.find((anchor) => /match|game|fixture|ottelu/i.test(anchor.href));
      const teamLink = anchors.find((anchor) => anchor.text === homeTeam || anchor.text === awayTeam);
      const url = matchLink?.href || teamLink?.href || '';
      const signature = `${date}|${homeTeam}|${awayTeam}|${competition}`.toLocaleLowerCase('fi-FI');
      if (results.some((item) => item._signature === signature)) continue;
      results.push({ date, time, homeTeam, awayTeam, competition, venue, url, _signature: signature, _text: text });
    }
    return results;
  });
}

async function main() {
  const previous = await readPrevious();
  const previousByIdentity = new Map(previous.map((match) => [matchIdentity(match), match]));
  const browser = await chromium.launch({ headless: true });
  let scraped;
  try {
    const page = await browser.newPage({ locale: 'fi-FI', timezoneId: 'Europe/Helsinki' });
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'fi-FI,fi;q=0.9,en;q=0.8' });
    scraped = await scrapeVisibleMatches(page);
  } finally {
    await browser.close();
  }

  if (!scraped.length) {
    throw new Error('Otteluita ei löytynyt sivun näkyvästä DOM-näkymästä. matches.json jätettiin ennalleen; sivun rakenne on voinut muuttua.');
  }

  const timestamp = new Date().toISOString();
  const matches = scraped.map(({ _signature, _text, ...data }) => {
    const match = {
      ...data,
      id: matchIdentity(data),
      ageGroup: '',
      matchType: classifyType(data.competition),
      isHome: /\bHJK\b/i.test(data.homeTeam),
      changed: false,
      source: SOURCE_URL,
      lastSeen: timestamp,
    };
    const old = previousByIdentity.get(matchIdentity(match));
    if (old && significantFields(old) !== significantFields(match)) match.changed = true;
    return match;
  });

  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify({ updatedAt: timestamp, source: SOURCE_URL, matches }, null, 2)}\n`, 'utf8');
  console.log(`Tallennettiin ${matches.length} ottelua tiedostoon ${OUTPUT_PATH}`);
  console.log(`Muutoksia havaittu: ${matches.filter((match) => match.changed).length}`);
}

main().catch((error) => {
  console.error(`Ottelujen haku epäonnistui: ${error.message}`);
  process.exitCode = 1;
});
