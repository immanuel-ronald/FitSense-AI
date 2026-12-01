import { beforeEach, describe, expect, it } from "vitest";
import { defaultProfile } from "../types/profile";
import {
  clearLocalProfileAndPreferences,
  deleteProfile,
  loadProfile,
  saveProfile,
} from "./profileStorage";

describe("measurement profile storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("loads an empty profile when no profile is saved", async () => {
    await expect(loadProfile()).resolves.toEqual(defaultProfile());
  });

  it("persists profiles and removes them on request", async () => {
    const profile = {
      ...defaultProfile(),
      measurements: { ...defaultProfile().measurements, chest: 92 },
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    await saveProfile(profile);
    await expect(loadProfile()).resolves.toEqual(profile);

    await deleteProfile();
    await expect(loadProfile()).resolves.toEqual(defaultProfile());
  });

  it("rejects invalid profiles instead of saving them", async () => {
    const profile = {
      ...defaultProfile(),
      measurements: { ...defaultProfile().measurements, height: 300 },
    };

    await expect(saveProfile(profile)).rejects.toThrow("outside the allowed range");
    await expect(loadProfile()).resolves.toEqual(defaultProfile());
  });

  it("reports invalid stored profile data instead of treating it as a new profile", async () => {
    window.localStorage.setItem(
      "fitsense.measurementProfile.v1",
      JSON.stringify({
        ...defaultProfile(),
        measurements: { ...defaultProfile().measurements, height: 300 },
      }),
    );

    await expect(loadProfile()).rejects.toThrow("contains invalid values");
  });

  it("clears local measurements and fit preference together", async () => {
    window.localStorage.setItem("fitsense.measurementProfile.v1", "{}");
    window.localStorage.setItem("fitsense.fitPreference.v1", "slim");

    await clearLocalProfileAndPreferences();

    expect(window.localStorage.getItem("fitsense.measurementProfile.v1")).toBeNull();
    expect(window.localStorage.getItem("fitsense.fitPreference.v1")).toBeNull();
  });
});
