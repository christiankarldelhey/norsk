import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dryRun = process.argv.includes('--dry-run');
const skipTranslation = process.argv.includes('--skip-translation') || process.env.SKIP_TRANSLATION === '1';
const commitChanges = !process.argv.includes('--no-commit') && process.env.UPDATE_LISTINGS_COMMIT !== '0';
const pushChanges = !process.argv.includes('--no-push') && process.env.UPDATE_LISTINGS_PUSH !== '0';
const DATA_FILES = [
  'src/data/job-postings.json',
  'src/data/rental-listings.json',
  'src/data/listing-translations.json',
  'src/data/favorite-listings-archive.json',
];

const steps = [
  {
    name: 'favorites-archive',
    label: 'Archivar snapshots de favoritos antes de actualizar',
    command: process.execPath,
    args: [path.join(ROOT, 'scripts/archive-favorite-listings.mjs')],
  },
  {
    name: 'scrape',
    label: 'Actualizar EURES y alquileres de FINN',
    command: process.execPath,
    args: [path.join(ROOT, 'scripts/scrape-norsk.mjs')],
  },
  {
    name: 'finn-jobs',
    label: 'Actualizar y sincronizar empleos de FINN',
    command: process.execPath,
    args: [path.join(ROOT, 'scripts/import-finn-job-filter.mjs')],
  },
  {
    name: 'cleanup',
    label: 'Eliminar listings expirados y traducciones obsoletas',
    command: process.execPath,
    args: [path.join(ROOT, 'scripts/clean-expired-listings.mjs')],
  },
  {
    name: 'translate',
    label: 'Traducir y categorizar listings nuevos o modificados',
    command: process.execPath,
    args: [path.join(ROOT, 'scripts/translate-listings.mjs')],
    skip: skipTranslation,
  },
  {
    name: 'validate',
    label: 'Validar integridad de datos y traducciones',
    command: process.execPath,
    args: [path.join(ROOT, 'scripts/validate-data.mjs')],
  },
];

function runStep(step) {
  return new Promise((resolve, reject) => {
    const child = spawn(step.command, step.args, {
      cwd: ROOT,
      env: process.env,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(signal ? `${step.name} terminó por señal ${signal}` : `${step.name} falló con código ${code}`));
    });
  });
}

async function git(args) {
  return execFileAsync('git', args, { cwd: ROOT, maxBuffer: 1024 * 1024 });
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8'));
}

function readDataSnapshot() {
  const jobs = readJson('src/data/job-postings.json');
  const rentals = readJson('src/data/rental-listings.json');
  const translations = readJson('src/data/listing-translations.json');
  const favoriteArchive = readJson('src/data/favorite-listings-archive.json');
  return {
    jobs: { count: jobs.length, ids: new Set(jobs.map((listing) => listing.id)) },
    rentals: { count: rentals.length, ids: new Set(rentals.map((listing) => listing.id)) },
    translationCount: Object.keys(translations).length,
    favoriteArchiveCount: favoriteArchive.length,
  };
}

function compareListingSets(before, after) {
  let added = 0;
  let removed = 0;
  for (const id of after.ids) if (!before.ids.has(id)) added += 1;
  for (const id of before.ids) if (!after.ids.has(id)) removed += 1;
  return { added, removed };
}

async function publishDataChanges(beforeSnapshot) {
  console.log('\n[update] ▶ Commitear y publicar cambios de datos');
  const status = await git(['status', '--porcelain', '--', ...DATA_FILES]);
  if (!status.stdout.trim()) {
    console.log('[update] ✔ no hay cambios de datos para commitear');
    return;
  }

  const staged = await git(['diff', '--cached', '--name-only']);
  const stagedFiles = staged.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
  const unrelatedStagedFiles = stagedFiles.filter((file) => !DATA_FILES.includes(file));
  if (unrelatedStagedFiles.length) {
    throw new Error(`hay archivos staged ajenos a los datos; no se commiteó nada: ${unrelatedStagedFiles.join(', ')}`);
  }

  const afterSnapshot = readDataSnapshot();
  const jobDiff = compareListingSets(beforeSnapshot.jobs, afterSnapshot.jobs);
  const rentalDiff = compareListingSets(beforeSnapshot.rentals, afterSnapshot.rentals);
  const message = [
    'Update listing data',
    '',
    `Jobs: ${beforeSnapshot.jobs.count} -> ${afterSnapshot.jobs.count} (+${jobDiff.added}/-${jobDiff.removed})`,
    `Rentals: ${beforeSnapshot.rentals.count} -> ${afterSnapshot.rentals.count} (+${rentalDiff.added}/-${rentalDiff.removed})`,
    `Translations: ${beforeSnapshot.translationCount} -> ${afterSnapshot.translationCount}`,
    `Favorite archive: ${beforeSnapshot.favoriteArchiveCount} -> ${afterSnapshot.favoriteArchiveCount}`,
  ].join('\n');

  await git(['add', '--', ...DATA_FILES]);
  await git(['commit', '-m', message]);
  console.log('[update] ✔ commit de datos creado');
  console.log(`[update] cambios: jobs +${jobDiff.added}/-${jobDiff.removed}, rentals +${rentalDiff.added}/-${rentalDiff.removed}`);

  if (!pushChanges) {
    console.log('[update] aviso: push omitido explícitamente');
    return;
  }
  const push = await git(['push']);
  if (push.stdout.trim()) console.log(push.stdout.trim());
  if (push.stderr.trim()) console.log(push.stderr.trim());
  console.log('[update] ✔ cambios de datos pusheados');
}

const startedAt = Date.now();
console.log(`[update] Norsk listings update started at ${new Date().toISOString()}`);
if (dryRun) console.log('[update] dry run: no se ejecutarán comandos');

const results = [];
try {
  const beforeSnapshot = !dryRun && commitChanges ? readDataSnapshot() : null;
  for (const step of steps.filter((entry) => !entry.skip)) {
    console.log(`\n[update] ▶ ${step.label}`);
    const stepStartedAt = Date.now();
    if (!dryRun) await runStep(step);
    const durationSeconds = Math.round((Date.now() - stepStartedAt) / 1000);
    results.push({ name: step.name, durationSeconds });
    console.log(`[update] ✔ ${step.name} completado en ${durationSeconds}s${dryRun ? ' (dry run)' : ''}`);
  }

  if (!dryRun && commitChanges && beforeSnapshot) await publishDataChanges(beforeSnapshot);
  if (!commitChanges) console.log('[update] aviso: commit automático omitido explícitamente');

  const totalSeconds = Math.round((Date.now() - startedAt) / 1000);
  console.log(`\n[update] actualización completada en ${totalSeconds}s`);
  console.log(`[update] resumen: ${results.map((result) => `${result.name}=${result.durationSeconds}s`).join(', ')}`);
  if (skipTranslation) console.log('[update] aviso: traducción omitida explícitamente');
} catch (error) {
  console.error(`\n[update] actualización detenida: ${error.message || error}`);
  process.exit(1);
}
