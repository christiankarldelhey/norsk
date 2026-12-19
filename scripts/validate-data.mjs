import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src/data');
const jobs = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'job-postings.json'), 'utf8'));
const rentals = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'rental-listings.json'), 'utf8'));
const translations = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'listing-translations.json'), 'utf8'));
const favoriteArchivePath = path.join(DATA_DIR, 'favorite-listings-archive.json');
const favoriteArchive = fs.existsSync(favoriteArchivePath) ? JSON.parse(fs.readFileSync(favoriteArchivePath, 'utf8')) : [];

function hashText(value, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0, ch; i < value.length; i++) {
    ch = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
const hashListing = (item) => hashText(`${item.title || ''}\n---\n${item.category === 'employment' ? item.occupation || '' : ''}\n---\n${item.description || ''}`);
const stripUrls = (text) => text.replace(/https?:\/\/\S+/g, '');
const sharedLetterPrefixLength = (left, right) => {
  const comparableLeft = stripUrls(left);
  const comparableRight = stripUrls(right);
  const length = Math.min(comparableLeft.length, comparableRight.length);
  let index = 0;
  let letters = 0;
  while (index < length && comparableLeft[index] === comparableRight[index]) {
    if (/\p{L}/u.test(comparableLeft[index])) letters++;
    index++;
  }
  return letters;
};
const isUntranslatedLongText = (source, translated, language) => {
  if (language === 'es' || source.length <= 160) return false;
  return translated === source || sharedLetterPrefixLength(source, translated) > 100;
};
const proseWordSets = {
  es: new Set('el la los las un una unos unas de del en y o con para por como más muy es son está están este esta estos estas ese esa eso que se su sus al lo le les desde hasta entre sobre también tiene tienen puede pueden debe deben será serán hay no si sí trabajo empleo alquiler vivienda apartamento piso habitación habitaciones cocina baño empresa buscamos ofrecemos disponible incluye incluido mes año fecha contrato experiencia personas persona tareas jornada salario'.split(' ')),
  no: new Set('og med på til av for som er ikke det den dette disse jeg du han hun vi dere de vil skal kan må har være vært erfaring arbeid arbeidsgiver arbeidsoppgaver stilling bolig leilighet leie utleie husleie soverom eller også innen fra om ved å leiligheten arbeidsplass ansatte søker årsak'.split(' ')),
  en: new Set('the and with for to of in on at is are was were be been will would can could must have has had you your we our they their this that these those there here from about work job position experience apartment rent rental bedroom company employee employees housing within or also not it its as an by if available included include'.split(' ')),
};
const classifyProseBlock = (text) => {
  const tokens = text.toLowerCase().match(/[a-zæøåáéíóúüñ]+/g) || [];
  const counts = { es: 0, no: 0, en: 0 };
  for (const token of tokens) {
    if (proseWordSets.es.has(token)) counts.es++;
    if (proseWordSets.no.has(token)) counts.no++;
    if (proseWordSets.en.has(token)) counts.en++;
  }
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const margin = sorted[0][1] - sorted[1][1];
  return {
    language: sorted[0][1] >= 5 && margin >= 2 ? sorted[0][0] : 'unknown',
    tokenCount: tokens.length,
  };
};
const containsNonSpanishProse = (text) => {
  return text
    .split(/\n\s*\n|\n(?=[A-ZÆØÅ][^\n]{0,80}\n)/)
    .map((block) => block.trim())
    .filter((block) => block.length > 100)
    .some((block) => {
      const classification = classifyProseBlock(block);
      return classification.tokenCount >= 20 && ['en', 'no'].includes(classification.language);
    });
};
const isValidIsoDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
};

const errors = [];
const all = [...jobs, ...rentals];
const ids = new Set();
for (const item of all) {
  if (ids.has(item.id)) errors.push(`${item.id}: duplicated id`);
  ids.add(item.id);
  for (const field of ['id', 'title', 'description', 'sourceUrl', 'source', 'category']) {
    if (typeof item[field] !== 'string' || !item[field]) errors.push(`${item.id || 'unknown'}: missing ${field}`);
  }
  if (!isValidIsoDate(item.publishedAt)) errors.push(`${item.id}: missing or invalid publishedAt`);
  if (!Number.isFinite(item.location?.latitude) || !Number.isFinite(item.location?.longitude)) errors.push(`${item.id}: invalid coordinates`);
  if (item.location?.country !== 'Norway') errors.push(`${item.id}: invalid country`);
  if (!['exact', 'approximate'].includes(item.location?.precision)) errors.push(`${item.id}: invalid precision`);
  if (item.category === 'employment' && !item.employer) errors.push(`${item.id}: missing employer`);
  if (item.category === 'rental') {
    if (!['temporary', 'long_term'].includes(item.rentalType)) errors.push(`${item.id}: invalid rentalType`);
    if (item.priceNok !== undefined && typeof item.priceNok !== 'number') errors.push(`${item.id}: invalid priceNok`);
    if (item.priceNok !== undefined && !item.pricePeriod) errors.push(`${item.id}: priceNok without pricePeriod`);
    if (item.estimatedMonthlyNok !== undefined && typeof item.estimatedMonthlyNok !== 'number') errors.push(`${item.id}: invalid estimatedMonthlyNok`);
  }
}

let missingTranslations = 0;
let staleTranslations = 0;
let jobsWithoutCategories = 0;
let missingOccupationTranslations = 0;
let untranslatedLongTexts = 0;
let mixedLanguageDescriptions = 0;
let translationArtifactLines = 0;
const languages = {};
for (const item of all) {
  const translation = translations[item.id];
  if (!translation) {
    missingTranslations++;
    continue;
  }
  languages[translation.language] = (languages[translation.language] || 0) + 1;
  if (translation.sourceHash !== hashListing(item)) staleTranslations++;
  if (isUntranslatedLongText(item.description, translation.description, translation.language)) untranslatedLongTexts++;
  if (containsNonSpanishProse(translation.description)) mixedLanguageDescriptions++;
  if (/^[^\S\n]*(?:null|undefined)[^\S\n]*$/im.test(translation.description)) translationArtifactLines++;
  if (item.category === 'employment' && !translation.jobCategories?.length) jobsWithoutCategories++;
  if (item.category === 'employment' && item.occupation && !translation.occupation) missingOccupationTranslations++;
}
const archivedIds = new Set();
for (const item of favoriteArchive) {
  if (archivedIds.has(item.id)) errors.push(`${item.id}: duplicated archived favorite id`);
  archivedIds.add(item.id);
  for (const field of ['id', 'title', 'description', 'sourceUrl', 'source', 'category']) {
    if (typeof item[field] !== 'string' || !item[field]) errors.push(`${item.id || 'unknown'}: archived favorite missing ${field}`);
  }
}
const unknownTranslationIds = Object.keys(translations).filter((id) => !ids.has(id) && !archivedIds.has(id));

console.log(JSON.stringify({
  jobs: jobs.length,
  rentals: rentals.length,
  archivedFavorites: favoriteArchive.length,
  translations: Object.keys(translations).length,
  missingTranslations,
  staleTranslations,
  unknownTranslationIds: unknownTranslationIds.length,
  jobsWithoutCategories,
  missingOccupationTranslations,
  untranslatedLongTexts,
  mixedLanguageDescriptions,
  translationArtifactLines,
  languages,
  errors: errors.length,
}, null, 2));

if (errors.length) console.error(errors.slice(0, 30).join('\n'));
if (errors.length || staleTranslations || missingTranslations || unknownTranslationIds.length || jobsWithoutCategories || missingOccupationTranslations || untranslatedLongTexts || mixedLanguageDescriptions || translationArtifactLines) process.exit(1);
