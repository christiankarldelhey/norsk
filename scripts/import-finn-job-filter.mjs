import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINN_JOBS_PUBLIC_URL } from './norsk-sources.mjs';
import { fetchJobWithRetry, normalizeFinnJob, sleep } from './finn-job-utils.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const CACHE_DIR = process.env.NORSK_CACHE_DIR || path.join(ROOT, '.cache/norsk-scraper');
fs.mkdirSync(CACHE_DIR, { recursive: true });
const JOBS_FILE = path.join(ROOT, 'src/data/job-postings.json');
const CACHE_FILE = path.join(CACHE_DIR, 'finn-job-details.jsonl');
const SEARCH_BASE = FINN_JOBS_PUBLIC_URL;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Norsk data import';

function readCache() {
  const map = new Map();
  if (fs.existsSync(CACHE_FILE)) {
    for (const line of fs.readFileSync(CACHE_FILE, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { const entry = JSON.parse(line); map.set(String(entry.key), entry.value); } catch {}
    }
  }
  return map;
}
const appendCache = (key, value) => fs.appendFileSync(CACHE_FILE, JSON.stringify({ key, value }) + '\n');

async function mapLimit(items, limit, worker, onProgress) {
  const results = new Array(items.length);
  let index = 0, completed = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      try { results[current] = await worker(items[current], current); }
      catch (error) { results[current] = { __error: error.message || String(error), __status: error.status }; }
      completed++;
      if (completed % 10 === 0 || completed === items.length) onProgress?.(completed, items.length);
    }
  }));
  return results;
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(40000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.text();
}

function extractSearchState(html, page) {
  const match = html.match(/<script type="application\/json" data-react-query-state>([\s\S]*?)<\/script>/);
  if (!match) throw new Error(`Missing react query state on page ${page}`);
  const state = JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
  const query = state.queries.find((entry) => entry.state?.data && Array.isArray(entry.state.data.docs));
  if (!query?.state?.data) throw new Error(`Missing search docs on page ${page}`);
  return query.state.data;
}

async function fetchSearchPage(page) {
  const url = page === 1 ? SEARCH_BASE : `${SEARCH_BASE}&page=${page}`;
  const html = await fetchText(url);
  return extractSearchState(html, page);
}

console.log('[finn-filter] fetching first search page');
const first = await fetchSearchPage(1);
const lastPage = first.metadata?.paging?.last || 1;
console.log(`[finn-filter] search reports ${first.metadata?.result_size?.group_count ?? first.metadata?.result_size?.match_count ?? 'unknown'} grouped results across ${lastPage} pages`);
const pages = [first];
for (let page = 2; page <= lastPage; page++) {
  pages.push(await fetchSearchPage(page));
  console.log(`[finn-filter] search page ${page}/${lastPage}`);
  await sleep(120 + Math.random() * 150);
}
const docsById = new Map();
for (const page of pages) for (const doc of page.docs || []) docsById.set(String(doc.id), doc);
const finnIds = [...docsById.keys()];
console.log(`[finn-filter] collected ${finnIds.length} unique FINN job ids`);

const cache = readCache();
const details = await mapLimit(finnIds, 8, async (finnId) => {
  if (cache.has(finnId)) return cache.get(finnId);
  const detail = await fetchJobWithRetry(finnId);
  const compact = { ad: detail.ad, meta: detail.meta };
  appendCache(finnId, compact);
  return compact;
}, (done, all) => console.log(`[finn-filter] details ${done}/${all}`));

const existingJobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf8'));
const jobsById = new Map(existingJobs.map((job) => [job.id, job]));
const currentFinnIds = new Set(finnIds.map((finnId) => `finn-${finnId}`));
let removedMissingFromFilter = 0;
for (const [id, job] of [...jobsById.entries()]) {
  if (job?.source === 'finn' && !job.euresId && !currentFinnIds.has(id)) {
    jobsById.delete(id);
    removedMissingFromFilter++;
  }
}

let imported = 0;
let updated = 0;
let failures = 0;
let deadInFilter = 0;
const errors = [];
for (let i = 0; i < finnIds.length; i++) {
  const finnId = finnIds[i];
  const detail = details[i];
  if (detail?.__status === 404 || detail?.__status === 410) {
    deadInFilter++;
    jobsById.delete(`finn-${finnId}`);
    continue;
  }
  if (!detail || detail.__error || !detail.ad) {
    failures++;
    errors.push({ finnId, error: detail?.__error || 'missing detail' });
    continue;
  }
  try {
    const normalized = normalizeFinnJob(finnId, detail, docsById.get(finnId));
    const previous = jobsById.get(normalized.id);
    if (previous?.euresId && !normalized.euresId) normalized.euresId = previous.euresId;
    if (previous) updated++;
    else imported++;
    jobsById.set(normalized.id, normalized);
  } catch (error) {
    failures++;
    errors.push({ finnId, error: error.message || String(error) });
  }
}
const output = [...jobsById.values()];
fs.writeFileSync(JOBS_FILE, JSON.stringify(output) + '\n');
fs.writeFileSync(path.join(CACHE_DIR, 'finn-filter-import-report.json'), JSON.stringify({ imported, updated, removedMissingFromFilter, deadInFilter, failures, totalIds: finnIds.length, outputTotal: output.length, errors }, null, 2));
console.log(`[finn-filter] imported ${imported}, updated ${updated}, removed missing/expired ${removedMissingFromFilter}, dead in filter ${deadInFilter}, failed ${failures}; total jobs ${output.length}`);
if (failures) process.exit(2);
