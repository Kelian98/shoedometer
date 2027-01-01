// Backup file: a JSON document with every pair, run and setting. Photos are embedded as
// base64 "data URLs" (text), since JSON cannot hold binary data.
import { isAndroidApp, saveFile } from './android.js';
import { exportAll, replaceAll } from './db.js';
import { isPairColor } from './pair-colors.js';
import { isShoeType } from './shoe-types.js';
import { getTheme, setTheme } from './theme.js';
import { getUnits, setUnits } from './units.js';
import { todayISO } from './utils.js';

const APP_ID = 'shoedometer';
const FORMAT_VERSION = 1;
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

/** An error whose message can be shown to the user as is. */
export class BackupError extends Error {}

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

const dataUrlToBlob = async (dataUrl) => (await fetch(dataUrl)).blob();

// ---------- Export ----------

/**
 * Build the backup and let the user save it (browser download, or Android's "Save as" in the app).
 * Resolves to the counts exported, or null if the user cancelled.
 */
export async function downloadBackup() {
  const { pairs, runs } = await exportAll();
  const backup = {
    app: APP_ID,
    version: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    settings: { units: getUnits(), theme: getTheme() },
    pairs: await Promise.all(pairs.map(async (pair) => ({
      ...pair,
      photo: pair.photo ? await blobToDataUrl(pair.photo) : null,
    }))),
    runs,
  };

  const name = `shoedometer-backup-${todayISO()}.json`;
  const text = JSON.stringify(backup, null, 2);
  const counts = { pairs: pairs.length, runs: runs.length };
  if (isAndroidApp) return (await saveFile(name, 'application/json', text)) ? counts : null;

  const file = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);

  return counts;
}

// ---------- Import ----------

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * Read and check a backup file, without touching the stored data.
 * Resolves to { pairs, runs, settings } ready for restoreBackup(); throws BackupError if invalid.
 */
export async function readBackup(file) {
  if (file.size > MAX_FILE_SIZE) throw new BackupError('This file is too large to be a Shoedometer backup.');

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new BackupError("This file isn't a valid backup (it can't be read as JSON).");
  }

  if (data?.app !== APP_ID || !Array.isArray(data.pairs) || !Array.isArray(data.runs)) {
    throw new BackupError("This file isn't a Shoedometer backup.");
  }
  if (data.version !== FORMAT_VERSION) {
    throw new BackupError('This backup was made by a newer version of Shoedometer.');
  }

  const pairIds = new Set();
  const pairs = [];
  for (const p of data.pairs) {
    const valid = isText(p?.id) && !pairIds.has(p.id) && isText(p.brand) && isText(p.model)
      && (p.type === null || p.type === undefined || isShoeType(p.type))
      && (p.color === null || p.color === undefined || isPairColor(p.color))
      && isDate(p.purchaseDate) && isNumber(p.initialKm) && p.initialKm >= 0
      && isNumber(p.alertKm) && p.alertKm > 0 && isText(p.createdAt)
      && (p.photo === null || p.photo === undefined
        || (typeof p.photo === 'string' && p.photo.startsWith('data:image/')));
    if (!valid) throw new BackupError('This backup is damaged: one of the pairs is invalid.');
    pairIds.add(p.id);
    pairs.push({
      id: p.id,
      brand: p.brand.trim(),
      model: p.model.trim(),
      type: p.type ?? null,
      color: p.color ?? null,
      photo: p.photo ? await dataUrlToBlob(p.photo) : null,
      purchaseDate: p.purchaseDate,
      initialKm: p.initialKm,
      alertKm: p.alertKm,
      createdAt: p.createdAt,
    });
  }

  const runIds = new Set();
  const runs = data.runs.map((r) => {
    const valid = isText(r?.id) && !runIds.has(r.id) && pairIds.has(r.pairId) && isDate(r.date)
      && isNumber(r.km) && r.km > 0 && isText(r.createdAt);
    if (!valid) throw new BackupError('This backup is damaged: one of the runs is invalid.');
    runIds.add(r.id);
    return { id: r.id, pairId: r.pairId, date: r.date, km: r.km, createdAt: r.createdAt };
  });

  const units = data.settings?.units === 'mi' ? 'mi' : 'km';
  const theme = ['light', 'dark'].includes(data.settings?.theme) ? data.settings.theme : 'system';
  return { pairs, runs, settings: { units, theme } };
}

/** Replace all current data with a backup returned by readBackup(). */
export async function restoreBackup(backup) {
  await replaceAll(backup.pairs, backup.runs);
  setUnits(backup.settings.units);
  setTheme(backup.settings.theme);
}
