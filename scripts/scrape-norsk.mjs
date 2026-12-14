import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode } from 'turbo-stream';
import he from 'he';
import { EURES_SEARCH_API_URL, FINN_RENTALS_SEARCH_API_URL } from './norsk-sources.mjs';
import { fetchJobWithRetry, normalizeFinnJob } from './finn-job-utils.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const OUT_JOBS = process.env.LIMIT_JOBS ? path.join(ROOT, '.cache/norsk-scraper/test-job-postings.json') : path.join(ROOT, 'src/data/job-postings.json');
const OUT_RENTALS = process.env.LIMIT_RENTALS ? path.join(ROOT, '.cache/norsk-scraper/test-rental-listings.json') : path.join(ROOT, 'src/data/rental-listings.json');
const LIMIT_JOBS = Number(process.env.LIMIT_JOBS || 0);
const LIMIT_RENTALS = Number(process.env.LIMIT_RENTALS || 0);
const CACHE_DIR = process.env.NORSK_CACHE_DIR || path.join(ROOT, '.cache/norsk-scraper');
fs.mkdirSync(CACHE_DIR, { recursive: true });

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Norsk one-time data import';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchText(url, options = {}, retries = 4) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'user-agent': UA,
          accept: 'application/json, text/plain, */*',
          ...(options.headers || {}),
        },
        signal: AbortSignal.timeout(35000),
      });
      if (response.ok) return await response.text();
      const error = new Error(`HTTP ${response.status} for ${url}`);
      error.status = response.status;
      if (![408, 425, 429, 500, 502, 503, 504].includes(response.status)) throw error;
      lastError = error;
    } catch (error) {
      if (error.status && ![408, 425, 429, 500, 502, 503, 504].includes(error.status)) throw error;
      lastError = error;
    }
    await sleep(500 * (attempt + 1) + Math.random() * 400);
  }
  throw lastError;
}

async function fetchJson(url, options = {}, retries = 4) {
  return JSON.parse(await fetchText(url, options, retries));
}

async function mapLimit(items, limit, worker, onProgress) {
  const results = new Array(items.length);
  let index = 0;
  let completed = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      try {
        results[current] = await worker(items[current], current);
      } catch (error) {
        results[current] = { __error: error.message || String(error), __status: error.status, item: items[current] };
      }
      completed++;
      if (onProgress && (completed % 25 === 0 || completed === items.length)) onProgress(completed, items.length);
    }
  });
  await Promise.all(workers);
  return results;
}

function stripUndefined(value) {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => [k, stripUndefined(v)])
    );
  }
  return value;
}

function htmlToText(html) {
  if (!html) return '';
  return he.decode(String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/p\s*>/gi, '\n\n')
    .replace(/<p[^>]*>/gi, '')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/li\s*>/gi, '\n')
    .replace(/<\/(ul|ol|div|section|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/^[^\S\n]*(?:null|undefined)[^\S\n]*$/gim, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const isoDate = (ms) => {
  if (!Number.isFinite(Number(ms))) return undefined;
  return new Date(Number(ms)).toISOString().slice(0, 10);
};

const smartTitle = (value) => {
  if (!value) return undefined;
  const lower = String(value).trim().toLocaleLowerCase('no-NO');
  return lower.replace(/(^|[\s/-])([a-zæøå])/giu, (_, prefix, letter) => prefix + letter.toLocaleUpperCase('no-NO'));
};

const norm = (value) => String(value || '').toLocaleLowerCase('no-NO').replace(/[\s-]+/g, ' ').trim();

// Norwegian postal-code reference data (GeoNames) and NUTS label points (Eurostat GISCO).
const postalRows = fs.readFileSync(path.join(SCRIPT_DIR, 'data/NO.txt'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const f = line.split('\t');
    return {
      postalCode: f[1],
      place: f[2],
      county: f[3],
      municipality: f[5],
      latitude: Number(f[9]),
      longitude: Number(f[10]),
    };
  })
  .filter((row) => Number.isFinite(row.latitude) && Number.isFinite(row.longitude));
const postalByCode = new Map(postalRows.map((row) => [row.postalCode, row]));
const rowsByPlace = new Map();
for (const row of postalRows) {
  const key = norm(row.place);
  if (!rowsByPlace.has(key)) rowsByPlace.set(key, []);
  rowsByPlace.get(key).push(row);
}
const nuts = JSON.parse(fs.readFileSync(path.join(SCRIPT_DIR, 'data/nuts-no.json'), 'utf8'));
const nutsName = (code) => nuts[String(code || '').toUpperCase()]?.name?.split('/')[0];

function pickPostalRow({ postalCode, city, regionCode }) {
  if (postalCode && postalByCode.has(String(postalCode).trim())) return postalByCode.get(String(postalCode).trim());
  const candidates = rowsByPlace.get(norm(city));
  if (!candidates?.length) return undefined;
  const county = nutsName(regionCode);
  if (county) {
    const match = candidates.find((row) => norm(row.county) === norm(county));
    if (match) return match;
  }
  return candidates[0];
}

function locationFromParts({ postalCode, city, regionCode, streetAddress }) {
  const row = pickPostalRow({ postalCode, city, regionCode });
  const nutsRegion = nutsName(regionCode);
  if (row) {
    return stripUndefined({
      latitude: row.latitude,
      longitude: row.longitude,
      city: smartTitle(city) || row.place,
      municipality: row.municipality,
      region: row.county || nutsRegion,
      country: 'Norway',
      precision: 'approximate',
    });
  }
  const n = nuts[String(regionCode || '').toUpperCase()];
  if (n) {
    return stripUndefined({
      latitude: n.lat,
      longitude: n.lon,
      city: smartTitle(city),
      region: nutsRegion,
      country: 'Norway',
      precision: 'approximate',
    });
  }
  return undefined;
}

function readCache(file) {
  if (!fs.existsSync(file)) return new Map();
  const map = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line);
      map.set(String(entry.key), entry.value);
    } catch {}
  }
  return map;
}
function appendCache(file, key, value) {
  fs.appendFileSync(file, JSON.stringify({ key, value }) + '\n');
}

async function scrapeJobs() {
  console.log('[jobs] fetching EURES search pages...');
  const endpoint = EURES_SEARCH_API_URL;
  const sessionId = `norsk-${Date.now()}`;
  const makePayload = (page) => ({
    resultsPerPage: 50,
    page,
    sortSearch: 'BEST_MATCH',
    keywords: [],
    publicationPeriod: null,
    occupationUris: [],
    skillUris: [],
    requiredExperienceCodes: [],
    positionScheduleCodes: [],
    sectorCodes: ['i', 'o', 's', 't'],
    educationAndQualificationLevelCodes: [],
    positionOfferingCodes: [],
    locationCodes: ['no'],
    euresFlagCodes: [],
    otherBenefitsCodes: [],
    requiredLanguages: [],
    minNumberPost: null,
    requestLanguage: 'en',
    userPreferredLanguage: null,
    sessionId,
  });
  const post = (page) => fetchJson(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(makePayload(page)),
  });
  const first = await post(1);
  const total = first.numberRecords || 0;
  const pageCount = Math.ceil(total / 50);
  console.log(`[jobs] ${total} EURES vacancies, ${pageCount} pages`);
  const otherPages = await mapLimit(Array.from({ length: pageCount - 1 }, (_, i) => i + 2), 5, post,
    (done, all) => console.log(`[jobs] search pages ${done + 1}/${all + 1}`));
  const searchJobs = [first, ...otherPages].flatMap((page) => page?.jvs || []);
  const uniqueSearch = [...new Map(searchJobs.map((job) => [job.id, job])).values()];
  const limitedSearch = LIMIT_JOBS ? uniqueSearch.slice(0, LIMIT_JOBS) : uniqueSearch;
  console.log(`[jobs] fetching ${limitedSearch.length} detail records...`);

  const cacheFile = path.join(CACHE_DIR, 'eures-details.jsonl');
  const cache = readCache(cacheFile);
  const details = await mapLimit(limitedSearch, 8, async (job) => {
    if (cache.has(job.id)) return cache.get(job.id);
    const url = `https://europa.eu/eures/api/jv-searchengine/public/jv/id/${encodeURIComponent(job.id)}?requestLang=en&preferredLang=null`;
    const detail = await fetchJson(url);
    appendCache(cacheFile, job.id, detail);
    return detail;
  }, (done, all) => console.log(`[jobs] details ${done}/${all}`));

  const byId = new Map(limitedSearch.map((job, i) => [job.id, { search: job, detail: details[i] }]));
  const candidates = [];
  let invalid = 0;
  for (const [id, pair] of byId) {
    const detail = pair.detail;
    if (!detail || detail.__error) {
      invalid++;
      continue;
    }
    const profile = detail.jvProfiles?.[detail.preferredLanguage] || Object.values(detail.jvProfiles || {})[0] || {};
    const title = (profile.title || pair.search.title || '').trim();
    const employer = (profile.employer?.name || pair.search.employer?.name || '').trim();
    const description = htmlToText(profile.description || pair.search.description);
    const locations = [...(profile.locations || [])]
      .filter((loc) => String(loc.countryCode || '').toLowerCase() === 'no')
      .sort((a, b) => ((b.postalCode ? 2 : 0) + (b.cityName ? 1 : 0)) - ((a.postalCode ? 2 : 0) + (a.cityName ? 1 : 0)));
    const loc = locations[0] || {};
    const location = locationFromParts({
      postalCode: loc.postalCode,
      city: loc.cityName,
      regionCode: loc.region || Object.values(pair.search.locationMap?.NO || {})[0],
      streetAddress: loc.addressLines?.[0],
    });
    if (!title || !employer || !description || !location) {
      invalid++;
      continue;
    }
    const schedules = profile.positionScheduleCodes || pair.search.positionScheduleCodes || [];
    const employmentType = schedules.includes('fulltime') ? 'full_time' : schedules.includes('parttime') ? 'part_time' : undefined;
    const reference = detail.reference || detail.documentId || id;
    const posting = stripUndefined({
      id: `eures-${reference}`,
      category: 'employment',
      title,
      employer,
      employmentType,
      contractType: profile.employmentPeriod?.endDate ? 'temporary' : undefined,
      description,
      location,
      source: 'eures',
      sourceUrl: `https://europa.eu/eures/portal/jv-se/jv-details/${encodeURIComponent(id)}?jvDisplayLanguage=no`,
      publishedAt: isoDate(detail.creationDate || pair.search.creationDate),
      expiresAt: isoDate(profile.lastApplicationDate),
    });
    const externalText = [profile.description, ...(profile.applicationInstructions || [])].filter(Boolean).join('\n');
    const finnId = externalText.match(/finn\.no\/(?:job\/ad\/)?(\d{5,})/)?.[1];
    candidates.push({ posting, reference, finnId });
  }

  const externalFinnIds = [...new Set(candidates.map((candidate) => candidate.finnId).filter(Boolean))];
  const finnCacheFile = path.join(CACHE_DIR, 'finn-job-details.jsonl');
  const finnCache = readCache(finnCacheFile);
  const refreshExternalFinn = process.env.REFRESH_EURES_FINN_DETAILS !== '0';
  if (externalFinnIds.length) console.log(`[jobs] enriching ${externalFinnIds.length} EURES vacancies linked to FINN${refreshExternalFinn ? ' with fresh FINN details' : ''}...`);
  const finnDetails = await mapLimit(externalFinnIds, 6, async (finnId) => {
    if (!refreshExternalFinn && finnCache.has(finnId)) return finnCache.get(finnId);
    const detail = await fetchJobWithRetry(finnId);
    const compact = { ad: detail.ad, meta: detail.meta };
    appendCache(finnCacheFile, finnId, compact);
    return compact;
  }, (done, all) => console.log(`[jobs] FINN detail enrichment ${done}/${all}`));
  const finnDetailsById = new Map(externalFinnIds.map((finnId, index) => [finnId, finnDetails[index]]));

  const existingJobs = [];
  if (!LIMIT_JOBS && fs.existsSync(OUT_JOBS)) {
    try {
      existingJobs.push(...JSON.parse(fs.readFileSync(OUT_JOBS, 'utf8')));
    } catch {}
  }
  const existingJobsById = new Map(existingJobs.map((job) => [job.id, job]));

  const dedupe = new Map();
  let enriched = 0;
  let reusedEnrichment = 0;
  let enrichmentFailures = 0;
  let deadExternalFinn = 0;
  for (const candidate of candidates) {
    let finalPosting = candidate.posting;
    if (candidate.finnId) {
      const finnDetail = finnDetailsById.get(candidate.finnId);
      if (finnDetail?.__status === 404 || finnDetail?.__status === 410) {
        deadExternalFinn++;
        continue;
      }
      const reusePreviousEnrichment = () => {
        const previousEnrichment = existingJobsById.get(`finn-${candidate.finnId}`);
        if (!previousEnrichment) return false;
        finalPosting = { ...previousEnrichment, euresId: candidate.reference };
        reusedEnrichment++;
        return true;
      };
      if (finnDetail?.ad) {
        try {
          finalPosting = normalizeFinnJob(candidate.finnId, finnDetail, undefined, {
            title: candidate.posting.title,
            employer: candidate.posting.employer,
            occupation: candidate.posting.occupation,
            employmentType: candidate.posting.employmentType,
            contractType: candidate.posting.contractType,
            description: candidate.posting.description,
            location: candidate.posting.location,
            publishedAt: candidate.posting.publishedAt,
            expiresAt: candidate.posting.expiresAt,
            euresId: candidate.reference,
          });
          enriched++;
        } catch {
          if (!reusePreviousEnrichment()) enrichmentFailures++;
        }
      } else if (!reusePreviousEnrichment()) {
        enrichmentFailures++;
      }
    }
    const dedupeKey = norm(`${finalPosting.title}|${finalPosting.employer}|${finalPosting.location.city || finalPosting.location.region || ''}`);
    const previous = dedupe.get(dedupeKey);
    if (!previous || (finalPosting.publishedAt || '') > (previous.publishedAt || '')) dedupe.set(dedupeKey, finalPosting);
  }

  const currentOutput = [...dedupe.values()];
  const preservedJobs = existingJobs.filter((job) => job?.source !== 'eures' && !job?.euresId);
  const merged = new Map(preservedJobs.map((job) => [job.id, job]));
  for (const posting of currentOutput) merged.set(posting.id, posting);
  const output = [...merged.values()].sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  fs.writeFileSync(OUT_JOBS, JSON.stringify(output) + '\n');
  console.log(`[jobs] wrote ${output.length} postings to ${OUT_JOBS}; current EURES/EURES-linked ${currentOutput.length}; enriched FINN ${enriched}/${externalFinnIds.length}; reused previous enrichments ${reusedEnrichment}; preserved non-EURES ${preservedJobs.length}; skipped/errors ${invalid}; duplicates removed ${candidates.length - deadExternalFinn - currentOutput.length}; dead external FINN ads ${deadExternalFinn}; enrichment failures ${enrichmentFailures}`);
}

function extractRentalDescription(ad, fallbackParts) {
  const propertyText = (ad.propertyInfo || [])
    .map((section) => section?.content)
    .filter(Boolean)
    .map(htmlToText)
    .filter(Boolean)
    .join('\n\n');
  if (propertyText) return propertyText;
  const generalText = (ad.generalText || [])
    .map((section) => typeof section === 'string' ? section : section?.content || section?.text)
    .filter(Boolean)
    .map(htmlToText)
    .filter(Boolean)
    .join('\n\n');
  if (generalText) return generalText;
  return fallbackParts.filter(Boolean).join('. ') + '.';
}

function parseTimespan(timespan) {
  const from = typeof timespan?.from === 'string' && /^\d{4}-\d{2}-\d{2}/.test(timespan.from) ? timespan.from.slice(0, 10) : undefined;
  const to = typeof timespan?.to === 'string' && /^\d{4}-\d{2}-\d{2}/.test(timespan.to) ? timespan.to.slice(0, 10) : undefined;
  let rentalType = 'long_term';
  if (to) {
    const start = from ? new Date(from).getTime() : Date.now();
    const end = new Date(to).getTime();
    rentalType = end - start <= 184 * 24 * 60 * 60 * 1000 ? 'temporary' : 'long_term';
  }
  return { from, to, rentalType };
}

async function decodeFinnAd(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'application/json, text/x-script, */*' },
    signal: AbortSignal.timeout(35000),
  });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status} for ${url}`);
    error.status = response.status;
    throw error;
  }
  const decoded = await decode(response.body);
  await decoded.done;
  const objectData = decoded.value?.['routes/realestate/item/lettings-ad']?.data?.objectData;
  if (!objectData?.ad) throw new Error(`Missing objectData for ${url}`);
  return objectData;
}

async function fetchFinnDetailWithRetry(url, retries = 4) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await decodeFinnAd(url);
    } catch (error) {
      if (error.status && ![403, 408, 425, 429, 500, 502, 503, 504].includes(error.status)) throw error;
      lastError = error;
      await sleep(700 * (attempt + 1) + Math.random() * 500);
    }
  }
  throw lastError;
}

async function scrapeRentals() {
  console.log('[rentals] fetching FINN search pages...');
  const searchBase = FINN_RENTALS_SEARCH_API_URL;
  const first = await fetchJson(searchBase);
  const total = first.metadata?.result_size?.match_count || first.docs?.length || 0;
  const pageCount = Math.ceil(total / 300);
  console.log(`[rentals] ${total} FINN lettings, ${pageCount} pages`);
  const otherPages = await mapLimit(Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) => i + 2), 4,
    (page) => fetchJson(`${searchBase}&page=${page}`),
    (done, all) => console.log(`[rentals] search pages ${done + 1}/${all + 1}`));
  const docs = [first, ...otherPages].flatMap((page) => page?.docs || []);
  const uniqueDocs = [...new Map(docs.map((doc) => [String(doc.ad_id || doc.id), doc])).values()];
  const limitedDocs = LIMIT_RENTALS ? uniqueDocs.slice(0, LIMIT_RENTALS) : uniqueDocs;
  console.log(`[rentals] fetching ${limitedDocs.length} detail records...`);

  const cacheFile = path.join(CACHE_DIR, 'finn-rental-details.jsonl');
  const cache = readCache(cacheFile);
  const details = await mapLimit(limitedDocs, 8, async (doc) => {
    const key = String(doc.ad_id || doc.id);
    if (cache.has(key)) return cache.get(key);
    const detailUrl = `https://www.finn.no/realestate/lettings/ad.html.data?finnkode=${encodeURIComponent(key)}`;
    const objectData = await fetchFinnDetailWithRetry(detailUrl);
    const compact = { ad: objectData?.ad, metaEdited: objectData?.meta?.edited };
    appendCache(cacheFile, key, compact);
    return compact;
  }, (done, all) => console.log(`[rentals] details ${done}/${all}`));

  const output = [];
  const failures = [];
  let invalid = 0;
  for (let i = 0; i < limitedDocs.length; i++) {
    const doc = limitedDocs[i];
    const detail = details[i];
    if (!detail || detail.__error || !detail.ad) {
      invalid++;
      if (failures.length < 10) failures.push(`${doc.ad_id || doc.id}: ${detail?.__error || "missing ad"}`);
      continue;
    }
    const ad = detail.ad;
    const adId = String(doc.ad_id || doc.id);
    const title = String(ad.title || doc.heading || '').trim();
    const price = Number(ad.price?.monthly ?? doc.price_total?.amount);
    const size = Number(ad.size?.primary ?? ad.size?.usable ?? doc.area_range?.size_from);
    const bedrooms = Number(ad.bedrooms ?? doc.number_of_bedrooms);
    const furnishing = String(ad.furnishing || doc.furnished_state || '').toLocaleLowerCase('no-NO');
    const furnished = furnishing ? !furnishing.includes('umøblert') && furnishing.includes('møblert') : undefined;
    const facts = [
      ad.propertyType || doc.property_type_description,
      ad.location?.postalName || doc.local_area_name || doc.location,
      Number.isFinite(size) ? `${size} m²` : undefined,
      Number.isFinite(bedrooms) ? `${bedrooms} soverom` : undefined,
      ad.furnishing || doc.furnished_state,
    ];
    const description = extractRentalDescription(ad, [title, ...facts]);
    const position = ad.location?.position || {};
    const postalCode = ad.location?.postalCode || doc.postal_code;
    const postalRow = pickPostalRow({ postalCode, city: ad.location?.postalName || doc.local_area_name });
    let latitude = Number(position.lat);
    let longitude = Number(position.lng ?? position.lon);
    if ((!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude === 0 || longitude === 0) && postalRow) {
      latitude = postalRow.latitude;
      longitude = postalRow.longitude;
    }
    if (!title || !description || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude === 0 || longitude === 0) {
      invalid++;
      continue;
    }
    const accuracy = Number(position.accuracy);
    const exact = Boolean(ad.location?.streetAddress && accuracy >= 8);
    const { from, to, rentalType } = parseTimespan(ad.timespan);
    const images = (ad.images || []).map((image) => image?.uri).filter(Boolean).slice(0, 4);
    const location = stripUndefined({
      latitude,
      longitude,
      city: ad.location?.postalName || postalRow?.place || doc.local_area_name,
      municipality: postalRow?.municipality,
      region: postalRow?.county,
      country: 'Norway',
      precision: exact ? 'exact' : 'approximate',
    });
    output.push(stripUndefined({
      id: `finn-${adId}`,
      category: 'rental',
      title,
      rentalType,
      priceNok: Number.isFinite(price) ? price : undefined,
      pricePeriod: Number.isFinite(price) ? 'month' : undefined,
      estimatedMonthlyNok: Number.isFinite(price) ? price : undefined,
      rooms: Number.isFinite(bedrooms) ? bedrooms : undefined,
      sizeM2: Number.isFinite(size) ? size : undefined,
      furnished,
      availableFrom: from,
      availableTo: to,
      description,
      location,
      source: 'finn',
      sourceUrl: doc.canonical_url || `https://www.finn.no/realestate/lettings/ad.html?finnkode=${adId}`,
      publishedAt: isoDate(doc.timestamp),
      imageUrl: images[0],
      images: images.length ? images : undefined,
    }));
  }
  output.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  fs.writeFileSync(OUT_RENTALS, JSON.stringify(output) + '\n');
  console.log(`[rentals] wrote ${output.length} rentals to ${OUT_RENTALS}; skipped/errors ${invalid}`);
  if (failures.length) console.log(`[rentals] first failures: ${failures.join(" | ")}`);
}

const mode = process.argv[2] || 'all';
if (mode === 'jobs' || mode === 'all') await scrapeJobs();
if (mode === 'rentals' || mode === 'all') await scrapeRentals();
