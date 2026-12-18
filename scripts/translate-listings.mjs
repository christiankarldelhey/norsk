import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const DATA_DIR = path.join(ROOT, 'src/data');
const CACHE_DIR = process.env.NORSK_CACHE_DIR || path.join(ROOT, '.cache/norsk-scraper');
const JOBS_FILE = path.join(DATA_DIR, 'job-postings.json');
const RENTALS_FILE = path.join(DATA_DIR, 'rental-listings.json');
const OUTPUT_FILE = path.join(DATA_DIR, 'listing-translations.json');
const CACHE_FILE = path.join(CACHE_DIR, 'listing-translations.jsonl');
const PROGRESS_FILE = path.join(CACHE_DIR, 'translation-progress.json');
const ERRORS_FILE = path.join(CACHE_DIR, 'translation-errors.json');
const readEnvValue = (name) => {
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return undefined;
  const line = fs.readFileSync(envFile, 'utf8').split('\n').find((entry) => entry.startsWith(`${name}=`));
  return line?.slice(name.length + 1).trim().replace(/^['"]|['"]$/g, '');
};
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const API_KEY = process.env.GEMINI_API_KEY || readEnvValue('GEMINI_API_KEY');
const CONCURRENCY = Number(process.env.TRANSLATION_CONCURRENCY || 30);
const BATCH_CHARS = Number(process.env.TRANSLATION_BATCH_CHARS || 60000);
const MIN_REQUEST_INTERVAL_MS = Number(process.env.TRANSLATION_MIN_REQUEST_INTERVAL_MS || 6000);
const BATCH_LIMIT = Number(process.env.TRANSLATION_LIMIT || 0);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let requestPacing = Promise.resolve();
const paceRequest = async () => {
  const currentTurn = requestPacing.then(() => sleep(MIN_REQUEST_INTERVAL_MS));
  requestPacing = currentTurn.catch(() => {});
  await currentTurn;
};

if (!API_KEY) throw new Error('GEMINI_API_KEY is not set');
const writeOutputOnly = Boolean(process.env.TRANSLATION_WRITE_OUTPUT_ONLY);
fs.mkdirSync(CACHE_DIR, { recursive: true });
if (!writeOutputOnly) fs.rmSync(ERRORS_FILE, { force: true });

const JOB_CATEGORIES = [
  'limpieza',
  'cocina_cafeteria',
  'camarero_bar',
  'hotel_alojamiento',
  'turismo_ocio',
  'comercio_ventas',
  'atencion_cliente',
  'almacen_logistica',
  'construccion',
  'industria_produccion',
  'transporte_conduccion',
  'salud_cuidados',
  'educacion_infancia',
  'oficina_administracion',
  'tecnologia',
  'belleza_bienestar',
  'seguridad',
  'mecanica_mantenimiento',
  'agricultura_pesca',
  'gestion_liderazgo',
  'medios_creativos',
  'otro',
];
const categorySet = new Set(JOB_CATEGORIES);

function hashText(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0, ch; i < str.length; i++) {
    ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
const contentHash = (title, description, occupation = '') => hashText(`${title || ''}\n---\n${occupation}\n---\n${description || ''}`);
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
const cleanTranslationArtifacts = (text) => {
  return text
    .replace(/^[^\S\n]*(?:null|undefined)[^\S\n]*$/gim, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const jobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf8'));
const rentals = JSON.parse(fs.readFileSync(RENTALS_FILE, 'utf8'));
const records = [
  ...jobs.map((item) => ({ id: item.id, kind: 'employment', title: item.title, occupation: item.occupation || '', description: item.description, sourceHash: contentHash(item.title, item.description, item.occupation) })),
  ...rentals.map((item) => ({ id: item.id, kind: 'rental', title: item.title, occupation: '', description: item.description, sourceHash: contentHash(item.title, item.description) })),
];

const translationsByHash = new Map();
function addCacheEntry(entry) {
  if (!entry?.sourceHash || !entry?.title || !entry?.description) return;
  const existing = translationsByHash.get(entry.sourceHash);
  if (!existing) {
    translationsByHash.set(entry.sourceHash, entry);
    return;
  }
  const merged = { ...entry };
  if (!merged.occupation && existing.occupation) merged.occupation = existing.occupation;
  if (!merged.jobCategories?.length && existing.jobCategories?.length) merged.jobCategories = existing.jobCategories;
  translationsByHash.set(entry.sourceHash, merged);
}
if (fs.existsSync(OUTPUT_FILE)) {
  try {
    const existing = JSON.parse(fs.readFileSync(OUTPUT_FILE, 'utf8'));
    for (const entry of Object.values(existing)) {
      addCacheEntry({
        sourceHash: entry.sourceHash,
        language: entry.language,
        title: entry.title,
        occupation: entry.occupation,
        description: entry.description,
        jobCategories: entry.jobCategories,
      });
    }
  } catch {}
}
if (fs.existsSync(CACHE_FILE)) {
  for (const line of fs.readFileSync(CACHE_FILE, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { addCacheEntry(JSON.parse(line)); } catch {}
  }
}

const byHash = new Map();
for (const record of records) {
  if (!byHash.has(record.sourceHash)) byHash.set(record.sourceHash, record);
}
const isCompleteTranslation = (record, translation) => {
  if (!translation) return false;
  if (isUntranslatedLongText(record.description, translation.description, translation.language)) return false;
  if (containsNonSpanishProse(translation.description)) return false;
  if (record.kind !== 'employment') return true;
  if (!translation.jobCategories?.length) return false;
  if (record.occupation && !translation.occupation) return false;
  return true;
};
const pending = [...byHash.values()].filter((record) => !isCompleteTranslation(record, translationsByHash.get(record.sourceHash)));
const totalUnique = byHash.size;
const alreadyCached = totalUnique - pending.length;

const batches = [];
let current = [];
let currentChars = 0;
for (const record of pending) {
  const chars = record.title.length + record.description.length;
  if (current.length && currentChars + chars > BATCH_CHARS) {
    batches.push(current);
    current = [];
    currentChars = 0;
  }
  current.push(record);
  currentChars += chars;
}
if (current.length) batches.push(current);
const effectiveBatches = BATCH_LIMIT ? batches.slice(0, BATCH_LIMIT) : batches;

const progress = {
  model: MODEL,
  totalListings: records.length,
  totalUnique,
  alreadyCached,
  completedUnique: alreadyCached,
  failedUnique: 0,
  totalBatches: batches.length,
  attemptedBatches: effectiveBatches.length,
  batchesCompleted: 0,
  batchesFailed: 0,
  percent: totalUnique ? Math.round((alreadyCached / totalUnique) * 1000) / 10 : 100,
  startedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};
function writeProgress() {
  progress.percent = progress.totalUnique ? Math.round((progress.completedUnique / progress.totalUnique) * 1000) / 10 : 100;
  progress.updatedAt = new Date().toISOString();
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
}
if (!writeOutputOnly) writeProgress();

const systemPrompt = `You are translating listings for a Norwegian relocation app used by Spanish speakers.

For every input item:
1. Detect the source language and return its ISO 639-1 code.
2. Translate the title, occupation when present, and full description into natural, neutral Spanish.
3. Do not summarize, omit sections, add facts, or add commentary.
4. Preserve paragraph breaks, line breaks and bullet structure as much as possible.
5. Keep numbers, dates, prices, URLs, email addresses, phone numbers, company names, place names and proper nouns unchanged unless they have a standard Spanish form.
6. If the source is already Spanish, return the original text.
7. The Spanish output must be entirely Spanish. If the input contains embedded Norwegian, English or other non-Spanish sections, translate those sections too; never leave source-language prose unchanged. Translate slogans and marketing taglines into Spanish as well; preserve only brand names and formal proper nouns. You may consolidate sections that are exact duplicates in different source languages, but do not omit unique information.
8. For employment postings only, choose up to two jobCategories that describe the actual role. Use only these IDs: ${JOB_CATEGORIES.join(', ')}. If uncertain, use otro. Do not classify by the employer's general industry when the actual role is different. For rental listings, omit jobCategories.

Return results in the same order and with the same ids as the input.`;

const responseSchema = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          language: { type: 'STRING' },
          titleEs: { type: 'STRING' },
          occupationEs: { type: 'STRING' },
          descriptionEs: { type: 'STRING' },
          jobCategories: { type: 'ARRAY', items: { type: 'STRING', enum: JOB_CATEGORIES }, maxItems: 2 },
        },
        required: ['id', 'language', 'titleEs', 'occupationEs', 'descriptionEs'],
      },
    },
  },
  required: ['items'],
};

async function callGemini(batch, strictTranslationCheck = false) {
  const input = batch.map((record) => ({
    id: record.id,
    kind: record.kind,
    title: record.title,
    occupation: record.occupation || undefined,
    description: record.description,
  }));
  const prompt = strictTranslationCheck
    ? `${systemPrompt}\n\nCritical final check: before returning, verify that every title, occupation and description is completely Spanish, including slogans, headings and embedded English or Norwegian sections. Also verify that every employment posting has a translated occupation when present and valid jobCategories.`
    : systemPrompt;
  const body = {
    contents: [{ parts: [{ text: `${prompt}\n\nInput JSON:\n${JSON.stringify(input)}` }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema,
      maxOutputTokens: 65536,
    },
  };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(API_KEY)}`;
  await paceRequest();
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(480000),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const error = new Error(`Gemini HTTP ${response.status}: ${text.slice(0, 500)}`);
    error.status = response.status;
    try {
      const payload = JSON.parse(text);
      const retryDelay = payload.error?.details?.find((detail) => detail['@type']?.includes('RetryInfo'))?.retryDelay;
      const seconds = Number(String(retryDelay || '').replace('s', ''));
      if (Number.isFinite(seconds) && seconds > 0) error.retryDelayMs = seconds * 1000;
    } catch {}
    throw error;
  }
  const payload = await response.json();
  if (payload.promptFeedback?.blockReason) throw new Error(`Gemini blocked: ${payload.promptFeedback.blockReason}`);
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
  const finishReason = payload.candidates?.[0]?.finishReason;
  if (!text) throw new Error(`Gemini empty response (${finishReason || 'no finish reason'})`);
  let parsed;
  try { parsed = JSON.parse(text); }
  catch (error) { throw new Error(`Gemini invalid JSON: ${error.message}; finish=${finishReason}`); }
  if (!Array.isArray(parsed.items)) throw new Error('Gemini response missing items array');
  return { items: parsed.items, finishReason, usage: payload.usageMetadata };
}

function validCategories(value) {
  if (!Array.isArray(value)) return undefined;
  const categories = [...new Set(value.filter((entry) => categorySet.has(entry)))].slice(0, 2);
  return categories.length ? categories : undefined;
}

function validateResults(batch, items) {
  const expected = new Map(batch.map((record) => [record.id, record]));
  const results = new Map();
  const rejections = [];
  for (const item of items) {
    const record = expected.get(String(item?.id || ''));
    if (!record) continue;
    if (typeof item.language !== 'string' || typeof item.titleEs !== 'string' || typeof item.descriptionEs !== 'string') {
      rejections.push(`${record.id}: missing typed translation fields`);
      continue;
    }
    if (!item.titleEs.trim() || !item.descriptionEs.trim()) {
      rejections.push(`${record.id}: empty title or description`);
      continue;
    }
    const categories = validCategories(item.jobCategories);
    const occupation = typeof item.occupationEs === 'string' && item.occupationEs.trim() ? item.occupationEs : undefined;
    const language = item.language.toLowerCase().slice(0, 8);
    const description = cleanTranslationArtifacts(item.descriptionEs);
    if (!description) {
      rejections.push(`${record.id}: empty cleaned description`);
      continue;
    }
    if (isUntranslatedLongText(record.description, description, language)) {
      rejections.push(`${record.id}: long text appears untranslated`);
      continue;
    }
    if (containsNonSpanishProse(description)) {
      rejections.push(`${record.id}: non-Spanish prose remains`);
      continue;
    }
    if (record.kind === 'employment' && !categories) {
      rejections.push(`${record.id}: missing valid job categories`);
      continue;
    }
    if (record.kind === 'employment' && record.occupation && !occupation) {
      rejections.push(`${record.id}: missing occupation translation`);
      continue;
    }
    results.set(record.id, {
      sourceHash: record.sourceHash,
      language,
      title: item.titleEs,
      occupation,
      description,
      ...(record.kind === 'employment' && categories ? { jobCategories: categories } : {}),
    });
  }
  if (rejections.length) console.log(`[translate] rejected results: ${rejections.slice(0, 5).join(' | ')}${rejections.length > 5 ? ` | +${rejections.length - 5} more` : ''}`);
  return results;
}

async function processBatch(batch, depth = 0) {
  let lastError;
  for (let attempt = 0; attempt <= 3; attempt++) {
    try {
      const response = await callGemini(batch, depth > 0);
      const results = validateResults(batch, response.items);
      let missing = batch.filter((record) => !results.has(record.id));
      let error = missing.length ? `missing ${missing.length}/${batch.length} results` : undefined;
      if (missing.length && depth < 4) {
        if (missing.length > 1) {
          const midpoint = Math.ceil(missing.length / 2);
          const [left, right] = await Promise.all([
            processBatch(missing.slice(0, midpoint), depth + 1),
            processBatch(missing.slice(midpoint), depth + 1),
          ]);
          for (const [id, entry] of left.results) results.set(id, entry);
          for (const [id, entry] of right.results) results.set(id, entry);
          missing = [...left.missing, ...right.missing];
          error = [left.error, right.error].filter(Boolean).join('; ') || undefined;
        } else {
          const retried = await processBatch(missing, depth + 1);
          for (const [id, entry] of retried.results) results.set(id, entry);
          missing = retried.missing;
          error = retried.error;
        }
      }
      return { results, missing, error };
    } catch (error) {
      lastError = error;
      const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError' || /timed out|timeout/i.test(error?.message || '');
      const reason = error.status ? `HTTP ${error.status}` : (error.message || 'error').split('\n')[0].slice(0, 120);
      console.log(`[translate] retry batch (${batch.length} items, depth ${depth}, attempt ${attempt + 1}): ${reason}`);
      if (error.status && ![408, 425, 429, 500, 502, 503, 504].includes(error.status)) break;
      if ((isTimeout || /finish=MAX_TOKENS/.test(error?.message || '')) && batch.length > 1) break;
      const retryDelayMs = Number.isFinite(error.retryDelayMs) ? error.retryDelayMs : 0;
      await sleep(Math.max(2000 * (attempt + 1), retryDelayMs) + Math.random() * 1500);
    }
  }
  if (batch.length > 1 && depth < 4) {
    console.log(`[translate] splitting batch of ${batch.length} items at depth ${depth}`);
    const midpoint = Math.ceil(batch.length / 2);
    const [left, right] = await Promise.all([
      processBatch(batch.slice(0, midpoint), depth + 1),
      processBatch(batch.slice(midpoint), depth + 1),
    ]);
    return {
      results: new Map([...left.results, ...right.results]),
      missing: [...left.missing, ...right.missing],
      error: [left.error, right.error].filter(Boolean).join('; ') || undefined,
    };
  }
  return { results: new Map(), missing: batch, error: lastError?.message || 'unknown error' };
}

const errors = [];
let batchIndex = 0;
function writeTranslationOutput() {
  const output = {};
  let coveredListings = 0;
  for (const record of records) {
    const translation = translationsByHash.get(record.sourceHash);
    if (!translation) continue;
    output[record.id] = {
      sourceHash: record.sourceHash,
      language: translation.language,
      title: translation.title,
      occupation: translation.occupation,
      description: translation.description,
      ...(translation.jobCategories ? { jobCategories: translation.jobCategories } : {}),
    };
    coveredListings++;
  }
  const tmp = `${OUTPUT_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(output) + '\n');
  fs.renameSync(tmp, OUTPUT_FILE);
  return coveredListings;
}

async function worker() {
  while (batchIndex < effectiveBatches.length) {
    const currentIndex = batchIndex++;
    const batch = effectiveBatches[currentIndex];
    const result = await processBatch(batch);
    for (const entry of result.results.values()) {
      addCacheEntry(entry);
      fs.appendFileSync(CACHE_FILE, JSON.stringify(entry) + '\n');
      progress.completedUnique++;
    }
    for (const record of result.missing) {
      errors.push({ id: record.id, sourceHash: record.sourceHash, kind: record.kind, error: result.error || 'missing result' });
      progress.failedUnique++;
    }
    if (result.missing.length) fs.writeFileSync(ERRORS_FILE, JSON.stringify(errors, null, 2));
    progress.batchesCompleted++;
    if (result.missing.length) progress.batchesFailed++;
    writeProgress();
    if (progress.batchesCompleted % 5 === 0 || progress.batchesCompleted === effectiveBatches.length) {
      writeTranslationOutput();
      console.log(`[translate] batches ${progress.batchesCompleted}/${effectiveBatches.length}; unique ${progress.completedUnique}/${totalUnique} (${progress.percent}%); errors ${progress.failedUnique}`);
    }
  }
}

if (writeOutputOnly) {
  const coveredListings = writeTranslationOutput();
  console.log(`[translate] wrote ${OUTPUT_FILE} from cache only; covered ${coveredListings}/${records.length} listings; unique cache ${translationsByHash.size}`);
  process.exit(0);
}

console.log(`[translate] ${records.length} listings; ${totalUnique} unique texts; ${alreadyCached} cached; ${pending.length} pending; ${effectiveBatches.length}/${batches.length} batches; concurrency ${CONCURRENCY}`);
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, effectiveBatches.length) }, () => worker()));

fs.writeFileSync(ERRORS_FILE, JSON.stringify(errors, null, 2));
if (BATCH_LIMIT) {
  console.log(`[translate] test/partial run finished; cache entries ${translationsByHash.size}; not writing final output because TRANSLATION_LIMIT is set`);
  process.exit(errors.length ? 2 : 0);
}

const coveredListings = writeTranslationOutput();
console.log(`[translate] wrote ${OUTPUT_FILE}; covered ${coveredListings}/${records.length} listings; unique cache ${translationsByHash.size}; errors ${errors.length}`);
if (errors.length) {
  console.log(`[translate] first errors: ${errors.slice(0, 5).map((entry) => `${entry.id} (${entry.error})`).join(' | ')}`);
  process.exit(2);
}
