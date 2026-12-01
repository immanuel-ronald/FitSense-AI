import type { SupabaseClient } from "@supabase/supabase-js";
import {
  emptyMeasurements,
  measurementFields,
  type MeasurementKey,
  type MeasurementProfile,
} from "../types/profile";
import type { Database, MeasurementProfileRow } from "../types/database";
import { getSupabaseClient } from "./supabaseClient";
import { validateMeasurements } from "../utils/validation";

type MeasurementColumn = Exclude<keyof MeasurementProfileRow, "user_id" | "preferred_unit" | "updated_at">;

const databaseColumns: Record<MeasurementKey, MeasurementColumn> = {
  chest: "chest_cm",
  shoulder: "shoulder_cm",
  waist: "waist_cm",
  hip: "hip_cm",
  neck: "neck_cm",
  armLength: "arm_length_cm",
  sleeveLength: "sleeve_length_cm",
  inseam: "inseam_cm",
  height: "height_cm",
};

export function toMeasurementProfileRow(
  userId: string,
  profile: MeasurementProfile,
): MeasurementProfileRow {
  const errors = validateMeasurements(profile.measurements);
  if (Object.keys(errors).length > 0) {
    throw new Error("The measurement profile contains values outside the allowed range.");
  }

  return {
    user_id: userId,
    preferred_unit: profile.unit,
    chest_cm: profile.measurements.chest,
    shoulder_cm: profile.measurements.shoulder,
    waist_cm: profile.measurements.waist,
    hip_cm: profile.measurements.hip,
    neck_cm: profile.measurements.neck,
    arm_length_cm: profile.measurements.armLength,
    sleeve_length_cm: profile.measurements.sleeveLength,
    inseam_cm: profile.measurements.inseam,
    height_cm: profile.measurements.height,
    updated_at: profile.updatedAt ?? new Date().toISOString(),
  };
}

export function fromMeasurementProfileRow(value: unknown): MeasurementProfile {
  if (typeof value !== "object" || value === null) {
    throw new Error("The cloud measurement profile has an invalid format.");
  }

  const row = value as Partial<MeasurementProfileRow>;
  if (
    typeof row.user_id !== "string" ||
    (row.preferred_unit !== "cm" && row.preferred_unit !== "in") ||
    typeof row.updated_at !== "string"
  ) {
    throw new Error("The cloud measurement profile has an invalid format.");
  }

  const measurements = emptyMeasurements();
  for (const field of measurementFields) {
    const column = databaseColumns[field];
    const stored = row[column];
    if (stored !== null && (typeof stored !== "number" || !Number.isFinite(stored))) {
      throw new Error("The cloud measurement profile contains invalid measurement values.");
    }
    measurements[field] = stored ?? null;
  }

  if (Object.keys(validateMeasurements(measurements)).length > 0) {
    throw new Error("The cloud measurement profile contains values outside the allowed range.");
  }

  return {
    unit: row.preferred_unit,
    measurements,
    updatedAt: row.updated_at,
  };
}

async function authenticatedUserId(client: SupabaseClient<Database>): Promise<string> {
  const { data, error } = await client.auth.getUser();
  if (error) throw new Error(`Could not verify your Supabase session: ${error.message}`);
  if (!data.user) throw new Error("Sign in before using cloud measurement sync.");
  return data.user.id;
}

export async function uploadMeasurementProfile(profile: MeasurementProfile): Promise<void> {
  const client = getSupabaseClient();
  const userId = await authenticatedUserId(client);
  const row = toMeasurementProfileRow(userId, profile);
  const { error } = await client
    .from("measurement_profiles")
    .upsert(row, { onConflict: "user_id" });
  if (error) throw new Error(`Could not upload your measurements: ${error.message}`);
}

export async function fetchMeasurementProfile(): Promise<MeasurementProfile | null> {
  const client = getSupabaseClient();
  const userId = await authenticatedUserId(client);
  const { data, error } = await client
    .from("measurement_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load your cloud measurements: ${error.message}`);
  return data ? fromMeasurementProfileRow(data) : null;
}

export async function deleteCloudMeasurementProfile(): Promise<void> {
  const client = getSupabaseClient();
  const userId = await authenticatedUserId(client);
  const { error } = await client
    .from("measurement_profiles")
    .delete()
    .eq("user_id", userId);
  if (error) throw new Error(`Could not delete your cloud measurements: ${error.message}`);
}
