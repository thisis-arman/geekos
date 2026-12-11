/**
 * Company settings. Read on almost every request, so each server instance keeps a copy for
 * 60 seconds (docs/02-data-model.md#settings).
 */
import { Settings, COMPANY_SETTINGS_ID, type SettingsDoc } from './settings.model';

const CACHE_MS = 60_000;
let cached: { value: SettingsDoc; at: number } | undefined;

export async function getSettings(): Promise<SettingsDoc> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  // Not lean: a full document fills in defaults for fields added after the record was saved.
  const doc =
    (await Settings.findById(COMPANY_SETTINGS_ID)) ??
    (await Settings.findOneAndUpdate(
      { _id: COMPANY_SETTINGS_ID },
      { $setOnInsert: { _id: COMPANY_SETTINGS_ID } },
      { upsert: true, new: true },
    ));
  const value = doc?.toObject();
  if (!value) throw new Error('Company settings could not be loaded');
  cached = { value, at: Date.now() };
  return value;
}

/** Forget the cached copy after a change (and between tests). */
export function clearSettingsCache(): void {
  cached = undefined;
}
