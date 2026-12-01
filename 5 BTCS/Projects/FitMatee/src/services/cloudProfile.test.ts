import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { defaultProfile } from "../types/profile";

const cloudMocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  from: vi.fn(),
}));

vi.mock("./supabaseClient", () => ({
  getSupabaseClient: () => ({
    auth: { getUser: cloudMocks.getUser },
    from: cloudMocks.from,
  }),
}));

import {
  deleteCloudMeasurementProfile,
  fetchMeasurementProfile,
  fromMeasurementProfileRow,
  toMeasurementProfileRow,
  uploadMeasurementProfile,
} from "./cloudProfile";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20261129000000_create_measurement_profiles.sql"),
  "utf8",
);

describe("Supabase measurement profile mapping", () => {
  it("maps normalized centimetres to a user-owned database row", () => {
    const profile = {
      ...defaultProfile(),
      unit: "in" as const,
      measurements: {
        ...defaultProfile().measurements,
        chest: 91.5,
        height: 172,
      },
      updatedAt: "2026-11-29T00:00:00.000Z",
    };

    expect(toMeasurementProfileRow("user-123", profile)).toEqual({
      user_id: "user-123",
      preferred_unit: "in",
      chest_cm: 91.5,
      shoulder_cm: null,
      waist_cm: null,
      hip_cm: null,
      neck_cm: null,
      arm_length_cm: null,
      sleeve_length_cm: null,
      inseam_cm: null,
      height_cm: 172,
      updated_at: "2026-11-29T00:00:00.000Z",
    });
  });

  it("restores optional and incomplete measurements from a cloud row", () => {
    const profile = {
      ...defaultProfile(),
      measurements: { ...defaultProfile().measurements, waist: 76 },
      updatedAt: "2026-11-29T00:00:00.000Z",
    };

    expect(fromMeasurementProfileRow(toMeasurementProfileRow("user-123", profile))).toEqual(profile);
  });

  it("rejects malformed or out-of-range cloud values", () => {
    const row = toMeasurementProfileRow("user-123", defaultProfile());

    expect(() => fromMeasurementProfileRow({ ...row, height_cm: 300 }))
      .toThrow("outside the allowed range");
    expect(() => fromMeasurementProfileRow({ ...row, chest_cm: "large" }))
      .toThrow("invalid measurement values");
  });
});

describe("explicit Supabase cloud operations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cloudMocks.getUser.mockResolvedValue({
      data: { user: { id: "authenticated-user" } },
      error: null,
    });
  });

  it("uploads and updates the authenticated user's centimetre row with an upsert", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    cloudMocks.from.mockReturnValue({ upsert });
    const profile = {
      ...defaultProfile(),
      unit: "in" as const,
      measurements: { ...defaultProfile().measurements, chest: 91.44 },
    };

    await uploadMeasurementProfile(profile);

    expect(cloudMocks.from).toHaveBeenCalledWith("measurement_profiles");
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "authenticated-user",
        preferred_unit: "in",
        chest_cm: 91.44,
      }),
      { onConflict: "user_id" },
    );
  });

  it("restores only the authenticated user's row", async () => {
    const row = toMeasurementProfileRow("authenticated-user", {
      ...defaultProfile(),
      measurements: { ...defaultProfile().measurements, waist: 78 },
    });
    const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    cloudMocks.from.mockReturnValue({ select });

    const profile = await fetchMeasurementProfile();

    expect(eq).toHaveBeenCalledWith("user_id", "authenticated-user");
    expect(profile?.measurements.waist).toBe(78);
  });

  it("deletes only the authenticated user's cloud row", async () => {
    const eq = vi.fn().mockResolvedValue({ error: null });
    const deleteRows = vi.fn().mockReturnValue({ eq });
    cloudMocks.from.mockReturnValue({ delete: deleteRows });

    await deleteCloudMeasurementProfile();

    expect(deleteRows).toHaveBeenCalledOnce();
    expect(eq).toHaveBeenCalledWith("user_id", "authenticated-user");
  });

  it("does not issue data queries without a verified signed-in user", async () => {
    cloudMocks.getUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(fetchMeasurementProfile()).rejects.toThrow("Sign in before using cloud measurement sync");
    expect(cloudMocks.from).not.toHaveBeenCalled();
  });

  it("keeps the migration's owner-only RLS policy enabled for authenticated users", () => {
    expect(migration).toContain(
      "alter table public.measurement_profiles enable row level security;",
    );
    expect(migration).toContain("using ((select auth.uid()) = user_id)");
    expect(migration).toContain("with check ((select auth.uid()) = user_id);");
  });
});
