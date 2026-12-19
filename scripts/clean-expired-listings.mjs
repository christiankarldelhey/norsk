import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src/data');
const CACHE_DIR = process.env.NORSK_CACHE_DIR || path.join(ROOT, '.cache/norsk-scraper');
const JOBS_FILE = path.join(DATA_DIR, 'job-postings.json');
const RENTALS_FILE = path.join(DATA_DIR, 'rental-listings.json');
const TRANSLATIONS_FILE = path.join(DATA_DIR, 'listing-translations.json');
const FAVORITE_ARCHIVE_FILE = path.join(DATA_DIR, 'favorite-listings-archive.json');
fs.mkdirSync(CACHE_DIR, { recursive: true });

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Oslo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

const isIsoDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isBeforeToday = (value) => isIsoDate(value) && value < today;

const jobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf8'));
const rentals = JSON.parse(fs.readFileSync(RENTALS_FILE, 'utf8'));

const activeJobs = jobs.filter((job) => !isBeforeToday(job.expiresAt));
const activeRentals = rentals.filter((rental) => !isBeforeToday(rental.expiresAt) && !isBeforeToday(rental.availableTo));

const expiredJobs = jobs.length - activeJobs.length;
const expiredRentals = rentals.length - activeRentals.length;

if (expiredJobs) fs.writeFileSync(JOBS_FILE, JSON.stringify(activeJobs) + '\n');
if (expiredRentals) fs.writeFileSync(RENTALS_FILE, JSON.stringify(activeRentals) + '\n');

let removedTranslations = 0;
if (fs.existsSync(TRANSLATIONS_FILE)) {
  const translations = JSON.parse(fs.readFileSync(TRANSLATIONS_FILE, 'utf8'));
  const favoriteArchive = fs.existsSync(FAVORITE_ARCHIVE_FILE) ? JSON.parse(fs.readFileSync(FAVORITE_ARCHIVE_FILE, 'utf8')) : [];
  const activeIds = new Set([...activeJobs, ...activeRentals, ...favoriteArchive].map((listing) => listing.id));
  const activeTranslations = Object.fromEntries(
    Object.entries(translations).filter(([id]) => activeIds.has(id)),
  );
  removedTranslations = Object.keys(translations).length - Object.keys(activeTranslations).length;
  if (removedTranslations) fs.writeFileSync(TRANSLATIONS_FILE, JSON.stringify(activeTranslations) + '\n');
}

const report = {
  referenceDate: today,
  jobsBefore: jobs.length,
  jobsAfter: activeJobs.length,
  expiredJobs,
  rentalsBefore: rentals.length,
  rentalsAfter: activeRentals.length,
  expiredRentals,
  removedTranslations,
};
fs.writeFileSync(path.join(CACHE_DIR, 'expired-listings-report.json'), JSON.stringify(report, null, 2));
console.log(`[cleanup] reference date ${today}; removed expired jobs ${expiredJobs}, expired rentals ${expiredRentals}, stale translations ${removedTranslations}`);
