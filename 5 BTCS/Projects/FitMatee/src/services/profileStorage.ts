import {
  defaultProfile,
  measurementFields,
  type MeasurementProfile,
} from "../types/profile";
import { validateMeasurements } from "../utils/validation";

const STORAGE_KEY = "fitsense.measurementProfile.v1";
const FIT_PREFERENCE_KEY = "fitsense.fitPreference.v1";

interface ChromeStorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string | string[]): Promise<void>;
}

function getChromeStorage(): ChromeStorageArea | null {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return null;
  return chrome.storage.local;
}

function isProfile(value: unknown): value is MeasurementProfile {
  if (typeof value !== "object" || value === null) return false;
  const profile = value as Partial<MeasurementProfile>;
  if (profile.unit !== "cm" && profile.unit !== "in") return false;
  if (typeof profile.measurements !== "object" || profile.measurements === null) return false;

  const measurements = profile.measurements as Record<string, unknown>;
  return (
    measurementFields.every(
      (field) =>
        measurements[field] === null ||
        (typeof measurements[field] === "number" && Number.isFinite(measurements[field])),
    ) &&
    (profile.updatedAt === null || typeof profile.updatedAt === "string")
  );
}

export async function loadProfile(): Promise<MeasurementProfile> {
  const chromeStorage = getChromeStorage();
  let stored: unknown;

  if (chromeStorage) {
    const result = await chromeStorage.get(STORAGE_KEY);
    stored = result[STORAGE_KEY];
  } else {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    stored = raw === null ? undefined : JSON.parse(raw);
  }

  if (stored === undefined) return defaultProfile();
  if (!isProfile(stored)) {
    throw new Error("Saved measurement profile has an unsupported format.");
  }
  if (Object.keys(validateMeasurements(stored.measurements)).length > 0) {
    throw new Error("Saved measurement profile contains invalid values.");
  }
  return stored;
}

export async function saveProfile(profile: MeasurementProfile): Promise<void> {
  const errors = validateMeasurements(profile.measurements);
  if (Object.keys(errors).length > 0) {
    throw new Error("One or more measurements are outside the allowed range.");
  }

  const chromeStorage = getChromeStorage();
  if (chromeStorage) {
    await chromeStorage.set({ [STORAGE_KEY]: profile });
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export async function deleteProfile(): Promise<void> {
  const chromeStorage = getChromeStorage();
  if (chromeStorage) {
    await chromeStorage.remove(STORAGE_KEY);
    return;
  }

  window.localStorage.removeItem(STORAGE_KEY);
}

export async function clearLocalProfileAndPreferences(): Promise<void> {
  const chromeStorage = getChromeStorage();
  if (chromeStorage) {
    await chromeStorage.remove([STORAGE_KEY, FIT_PREFERENCE_KEY]);
    return;
  }

  window.localStorage.removeItem(STORAGE_KEY);
  window.localStorage.removeItem(FIT_PREFERENCE_KEY);
}
