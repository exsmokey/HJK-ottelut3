const SOURCE_URL = 'https://tulospalvelu.palloliitto.fi/club/1/matches/fixture';
const matchesList = document.querySelector('#matches-list');
const emptyState = document.querySelector('#empty-state');
const ageFilter = document.querySelector('#age-filter');
const venueFilter = document.querySelector('#venue-filter');
const typeFilter = document.querySelector('#type-filter');
const searchFilter = document.querySelector('#search-filter');
const changedFilter = document.querySelector('#changed-filter');
let matches = [];

const safeText = (value) => String(value ?? '').trim();
const normalize = (value) => safeText(value).toLocaleLowerCase('fi-FI');

function parseDate(value) {
  const text = safeText(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const fi = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (fi) return `${fi[3]}-${fi[2].padStart(2, '0')}-${fi[1].padStart(2, '0')}`;
  return text;
}

function matchDate(match) {
  return parseDate(match.date || match.datetime || match.startTime || '');
}

function dateLabel(date) {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date || 'Päivä ilmoitetaan myöhemmin';
  return new Intl.DateTimeFormat('fi-FI', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(parsed);
}

function inferType(match) {
  if (match.matchType === 'friendly' || match.matchType === 'official') return match.matchType;
  return /harjoitus|ystävyy|friendly/i.test(`${match.competition || ''} ${match.type || ''}`) ? 'friendly' : 'official';
}

function inferAge(match) {
  if (match.ageGroup) return match.ageGroup;
  const text = `${match.homeTeam || ''} ${match.awayTeam || ''} ${match.competition || ''}`;
  return text.match(/\b(U\s?\d{2}|P\s?\d{2}|T\s?\d{2}|Miehet|Naiset|A-pojat|B-pojat|C-pojat|A-tytöt|B-tytöt|C-tytöt)\b/i)?.[0] || 'Muut';
}

function isHome(match) {
  if (typeof match.isHome === 'boolean') return match.isHome;
  return /\bHJK\b/i.test(match.homeTeam || '');
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text) element.textContent = text;
  return element;
}

function populateAgeFilter() {
  const selected = ageFilter.value;
  const ageGroups = [...new Set(matches.map(inferAge))].sort((a, b) => a.localeCompare(b, 'fi'));
  ageFilter.replaceChildren(new Option('Kaikki ikäluokat', 'all'));
  ageGroups.forEach((age) => ageFilter.add(new Option(age, age)));
  if (ageGroups.includes(selected)) ageFilter.value = selected;
}

function renderMatch(match) {
  const card = createElement('article', 'overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lg');
  const main = createElement('div', 'grid gap-4 p-4 sm:grid-cols-[112px_1fr_auto] sm:items-center sm:gap-6 sm:p-5');
  const dateBox = createElement('div', 'flex items-center gap-3 sm:block sm:border-r sm:border-slate-100');
  const time = safeText(match.time) || 'Aika avoin';
  const timeLabel = createElement('div', 'text-sm font-extrabold text-hjk-950', time);
  const dateSub = createElement('div', 'text-xs font-medium text-slate-400 sm:mt-1', matchDate(match).slice(5).replace('-', '.'));
  dateBox.append(timeLabel, dateSub);

  const matchup = createElement('div', 'min-w-0');
  const teams = createElement('div', 'flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-extrabold tracking-tight text-hjk-950 sm:text-lg');
  teams.append(createElement('span', 'break-words', safeText(match.homeTeam) || 'Kotijoukkue'), createElement('span', 'text-xs font-semibold text-slate-300', 'VS'), createElement('span', 'break-words', safeText(match.awayTeam) || 'Vierasjoukkue'));
  const details = [match.competition, match.venue].map(safeText).filter(Boolean).join(' · ');
  matchup.append(teams);
  if (details) matchup.append(createElement('p', 'mt-1.5 truncate text-xs font-medium text-slate-500', details));

  const badges = createElement('div', 'flex flex-wrap items-center gap-2 sm:justify-end');
  const home = isHome(match);
  badges.append(createElement('span', `rounded-full px-2.5 py-1 text-[11px] font-bold ${home ? 'bg-hjk-100 text-hjk-800' : 'bg-slate-100 text-slate-600'}`, home ? 'KOTI' : 'VIERAS'));
  const friendly = inferType(match) === 'friendly';
  badges.append(createElement('span', `rounded-full px-2.5 py-1 text-[11px] font-bold ${friendly ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`, friendly ? 'HARJOITUS' : 'VIRALLINEN'));
  const age = inferAge(match);
  if (age !== 'Muut') badges.append(createElement('span', 'rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-600', age));
  if (match.changed) badges.append(createElement('span', 'rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700', 'MUUTTUNUT'));

  main.append(dateBox, matchup, badges);
  card.append(main);
  if (match.url) {
    const link = document.createElement('a');
    link.href = match.url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.className = 'block border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-right text-xs font-bold text-hjk-800 hover:bg-hjk-100 sm:px-5';
    link.textContent = 'Ottelun tiedot Palloliitossa ↗';
    card.append(link);
  }
  return card;
}

function render() {
  const query = normalize(searchFilter.value);
  const visible = matches.filter((match) => {
    const searchable = normalize([match.homeTeam, match.awayTeam, match.competition, match.venue, inferAge(match)].join(' '));
    return (ageFilter.value === 'all' || inferAge(match) === ageFilter.value)
      && (venueFilter.value === 'all' || (venueFilter.value === 'home') === isHome(match))
      && (typeFilter.value === 'all' || inferType(match) === typeFilter.value)
      && (!changedFilter.checked || Boolean(match.changed))
      && (!query || searchable.includes(query));
  });
  visible.sort((a, b) => `${matchDate(a)} ${a.time || ''}`.localeCompare(`${matchDate(b)} ${b.time || ''}`, 'fi'));
  const groups = new Map();
  visible.forEach((match) => {
    const day = matchDate(match) || 'date-unknown';
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(match);
  });
  matchesList.replaceChildren();
  groups.forEach((dayMatches, day) => {
    const section = createElement('section', '');
    const heading = createElement('h2', 'mb-3 flex items-center gap-3 text-sm font-extrabold capitalize text-hjk-950 sm:text-base', dateLabel(day));
    heading.append(createElement('span', 'h-px flex-1 bg-slate-200'));
    const cards = createElement('div', 'space-y-3');
    dayMatches.forEach((match) => cards.append(renderMatch(match)));
    section.append(heading, cards);
    matchesList.append(section);
  });
  const noMatches = visible.length === 0;
  emptyState.classList.toggle('hidden', !noMatches);
  matchesList.classList.toggle('hidden', noMatches);
  document.querySelector('#empty-title').textContent = matches.length ? 'Otteluita ei löytynyt' : 'Otteluohjelma ei ole vielä saatavilla';
  document.querySelector('#empty-copy').textContent = matches.length
    ? 'Kokeile muuttaa hakusanaa tai suodattimia.'
    : 'Ottelut ladataan sivun ylläpitäjän ajamalla päivitysskriptillä. Voit tarkistaa ajantasaisen ohjelman myös Palloliiton tulospalvelusta.';
  document.querySelector('#results-summary').textContent = matches.length ? `Näytetään ${visible.length} / ${matches.length} ottelua` : '';
}

async function init() {
  try {
    const response = await fetch('./matches.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Ottelutiedoston lataus epäonnistui (${response.status})`);
    const data = await response.json();
    matches = Array.isArray(data) ? data : Array.isArray(data.matches) ? data.matches : [];
    document.querySelector('#match-count').textContent = `${matches.length} ottelua ohjelmassa`;
    if (data.updatedAt) document.querySelector('#updated-at').textContent = `Päivitetty ${new Intl.DateTimeFormat('fi-FI', { dateStyle: 'medium' }).format(new Date(data.updatedAt))}`;
    populateAgeFilter();
    render();
  } catch (error) {
    document.querySelector('#match-count').textContent = 'Ottelutietoja ei voitu ladata';
    document.querySelector('#empty-title').textContent = 'Otteluohjelmaa ei saatu ladattua';
    document.querySelector('#empty-copy').textContent = 'Varmista, että sivu avataan paikallisella palvelimella (npm run serve), ja tarkista että matches.json on saatavilla.';
    emptyState.classList.remove('hidden');
    console.error(error);
  }
}

[ageFilter, venueFilter, typeFilter, changedFilter].forEach((control) => control.addEventListener('change', render));
searchFilter.addEventListener('input', render);
document.querySelector('#reset-filters').addEventListener('click', () => {
  ageFilter.value = 'all';
  venueFilter.value = 'all';
  typeFilter.value = 'all';
  searchFilter.value = '';
  changedFilter.checked = false;
  render();
});
init();
