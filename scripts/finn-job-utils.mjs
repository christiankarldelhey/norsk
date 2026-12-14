import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode } from 'turbo-stream';
import he from 'he';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Norsk data import';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function htmlToText(html) {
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

export const norm = (value) => String(value || '').toLocaleLowerCase('no-NO').replace(/[\s-]+/g, ' ').trim();

export const stripUndefined = (value) => {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, stripUndefined(v)]));
  }
  return value;
};

export const isoFromMs = (ms) => {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return new Date(n).toISOString().slice(0, 10);
};

const postalRows = fs.readFileSync(path.join(SCRIPT_DIR, 'data/NO.txt'), 'utf8').split('\n').filter(Boolean).map((line) => {
  const f = line.split('\t');
  return { postalCode: f[1], place: f[2], county: f[3], municipality: f[5], latitude: Number(f[9]), longitude: Number(f[10]) };
}).filter((row) => Number.isFinite(row.latitude));
export const postalByCode = new Map(postalRows.map((row) => [row.postalCode, row]));

export async function decodeFinnJob(id) {
  const url = `https://www.finn.no/job/ad/${encodeURIComponent(id)}.data`;
  const response = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'application/json, text/x-script, */*' },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status} for ${url}`);
    error.status = response.status;
    throw error;
  }
  const decoded = await decode(response.body);
  await decoded.done;
  const data = decoded.value?.['routes/job.ad.$itemId._index']?.data?.jobAd;
  if (!data?.ad) throw new Error(`Missing jobAd for ${id}`);
  return data;
}

export async function fetchJobWithRetry(id, retries = 4) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try { return await decodeFinnJob(id); }
    catch (error) {
      if (error.status && ![403, 408, 425, 429, 500, 502, 503, 504].includes(error.status)) throw error;
      lastError = error;
      await sleep(650 * (attempt + 1) + Math.random() * 400);
    }
  }
  throw lastError;
}

const contractType = (value) => {
  const v = norm(value);
  if (!v) return undefined;
  if (v.includes('midlertidig') || v.includes('vikariat')) return 'temporary';
  if (v.includes('fast')) return 'permanent';
  if (v.includes('bemanningsbyrå') || v.includes('engasjement') || v.includes('kontrakt')) return 'contract';
  if (v.includes('frilan')) return 'freelance';
  return undefined;
};

function normalizeWorkLocation(workLocations) {
  const first = Array.isArray(workLocations?.[0]) ? workLocations[0] : [];
  const parts = first.filter((part) => typeof part === 'string' && part && part !== 'Norge');
  return {
    region: parts[0],
    municipality: parts.length > 1 ? parts[parts.length - 1] : undefined,
  };
}

const finiteOrUndefined = (...values) => values.find((value) => Number.isFinite(value));

export function normalizeFinnJob(finnId, detail, searchDoc, fallback = {}) {
  const ad = detail.ad;
  const description = htmlToText(ad.description) || fallback.description;
  if (!description) throw new Error(`empty description for ${finnId}`);
  const postal = postalByCode.get(String(ad.location?.postalCode || ''));
  const detailLat = Number(ad.location?.geoPosition?.lat);
  const detailLon = Number(ad.location?.geoPosition?.lon ?? ad.location?.geoPosition?.lng);
  const searchLat = Number(searchDoc?.coordinates?.lat);
  const searchLon = Number(searchDoc?.coordinates?.lon);
  const hierarchy = normalizeWorkLocation(searchDoc?.work_locations);
  const fallbackLocation = fallback.location || {};
  const latitude = finiteOrUndefined(detailLat, searchLat, postal?.latitude, Number(fallbackLocation.latitude));
  const longitude = finiteOrUndefined(detailLon, searchLon, postal?.longitude, Number(fallbackLocation.longitude));
  const city = ad.location?.postalName || postal?.place || hierarchy.municipality || searchDoc?.location || fallbackLocation.city;
  const location = stripUndefined({
    latitude,
    longitude,
    city,
    municipality: postal?.municipality || hierarchy.municipality || city || fallbackLocation.municipality,
    region: postal?.county || hierarchy.region || fallbackLocation.region,
    country: 'Norway',
    precision: ad.location?.streetAddress && !norm(ad.location.streetAddress).includes('norge') ? 'exact' : 'approximate',
  });
  if (!Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) throw new Error(`missing coordinates for ${finnId}`);
  const employer = ad.company?.name || searchDoc?.company_name || fallback.employer;
  if (!employer) throw new Error(`missing employer for ${finnId}`);
  const title = ad.heading || searchDoc?.heading || ad.jobTitle || fallback.title;
  if (!title) throw new Error(`missing title for ${finnId}`);
  return stripUndefined({
    id: `finn-${finnId}`,
    category: 'employment',
    title,
    employer,
    occupation: ad.structuredJobTitle || ad.occupations?.[0]?.value || ad.jobTitle || searchDoc?.job_title || fallback.occupation,
    employmentType: ad.jobType === 'FULLTIME' ? 'full_time' : ad.jobType === 'PARTTIME' ? 'part_time' : fallback.employmentType,
    contractType: contractType(ad.duration?.value) || fallback.contractType,
    description,
    location,
    source: 'finn',
    sourceUrl: `https://www.finn.no/job/ad/${finnId}`,
    publishedAt: detail.meta?.datePosted || isoFromMs(searchDoc?.published || searchDoc?.timestamp) || fallback.publishedAt,
    expiresAt: ad.applicationDeadline?.date || isoFromMs(searchDoc?.deadline) || fallback.expiresAt,
    imageUrl: ad.mainImage?.url || ad.additionalImages?.[0]?.url || ad.logo?.url || searchDoc?.image?.url || searchDoc?.logo?.url,
    industryLabels: Array.isArray(ad.industry) ? ad.industry.map((entry) => entry?.value).filter(Boolean) : undefined,
    keywords: Array.isArray(ad.keywords) && ad.keywords.length ? ad.keywords : undefined,
    numberOfPositions: Number.isFinite(Number(ad.noOfPositions)) ? Number(ad.noOfPositions) : undefined,
    euresId: fallback.euresId,
  });
}
