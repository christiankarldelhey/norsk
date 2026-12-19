import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src/data');
const CACHE_DIR = process.env.NORSK_CACHE_DIR || path.join(ROOT, '.cache/norsk-scraper');
const JOBS_FILE = path.join(DATA_DIR, 'job-postings.json');
const RENTALS_FILE = path.join(DATA_DIR, 'rental-listings.json');
const ARCHIVE_FILE = path.join(DATA_DIR, 'favorite-listings-archive.json');
fs.mkdirSync(CACHE_DIR, { recursive: true });

const readEnvValue = (name) => {
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return undefined;
  const line = fs.readFileSync(envFile, 'utf8').split('\n').find((entry) => entry.startsWith(`${name}=`));
  return line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
};
const envValue = (name) => process.env[name] || readEnvValue(name) || '';

const supabaseUrl = String(envValue('SUPABASE_URL') || envValue('VITE_SUPABASE_URL')).trim().replace(/\/+$/, '');
const supabasePublishableKey = String(
  envValue('SUPABASE_PUBLISHABLE_KEY')
  || envValue('VITE_SUPABASE_PUBLISHABLE_KEY')
  || envValue('SUPABASE_ANON_KEY')
  || envValue('VITE_SUPABASE_ANON_KEY')
).trim();

const readJson = (file, fallback) => {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
};

if (!supabaseUrl || !supabasePublishableKey) {
  console.log('[favorites-archive] Supabase no configurado; archivo de favoritos archivados sin cambios');
  process.exit(0);
}

const response = await fetch(`${supabaseUrl}/rest/v1/favorites?select=listing_id`, {
  headers: {
    apikey: supabasePublishableKey,
    ...(supabasePublishableKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${supabasePublishableKey}` }),
  },
});
if (!response.ok) throw new Error(`[favorites-archive] Supabase respondió HTTP ${response.status}`);
const rows = await response.json();
const favoriteIds = [...new Set(rows.map((row) => row.listing_id).filter((id) => typeof id === 'string' && id.length > 0))];

const jobs = readJson(JOBS_FILE, []);
const rentals = readJson(RENTALS_FILE, []);
const previousArchive = readJson(ARCHIVE_FILE, []);
const activeById = new Map([...jobs, ...rentals].map((listing) => [listing.id, listing]));
const previousArchiveById = new Map(previousArchive.map((listing) => [listing.id, listing]));

const archivedListings = [];
const missingSnapshots = [];
for (const id of favoriteIds) {
  const listing = activeById.get(id) || previousArchiveById.get(id);
  if (!listing) {
    missingSnapshots.push(id);
    continue;
  }
  const snapshot = { ...listing, favorite: true };
  delete snapshot.unavailable;
  archivedListings.push(snapshot);
}

archivedListings.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || '') || a.id.localeCompare(b.id));
const nextContent = `${JSON.stringify(archivedListings)}\n`;
const previousContent = fs.existsSync(ARCHIVE_FILE) ? fs.readFileSync(ARCHIVE_FILE, 'utf8') : '';
if (nextContent !== previousContent) fs.writeFileSync(ARCHIVE_FILE, nextContent);

const activeSnapshotCount = archivedListings.filter((listing) => activeById.has(listing.id)).length;
const report = {
  favoriteIds: favoriteIds.length,
  archivedListings: archivedListings.length,
  activeSnapshots: activeSnapshotCount,
  unavailableSnapshots: archivedListings.length - activeSnapshotCount,
  missingSnapshots,
  changed: nextContent !== previousContent,
};
fs.writeFileSync(path.join(CACHE_DIR, 'favorite-listings-archive-report.json'), JSON.stringify(report, null, 2));
console.log(`[favorites-archive] favorites ${favoriteIds.length}; archived ${archivedListings.length}; unavailable snapshots ${report.unavailableSnapshots}; missing ${missingSnapshots.length}`);
