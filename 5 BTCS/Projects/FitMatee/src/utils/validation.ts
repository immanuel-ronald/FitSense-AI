import {
  measurementFields,
  type MeasurementKey,
  type Measurements,
  type ValidationErrors,
} from "../types/profile";

const rangesCm: Record<MeasurementKey, readonly [number, number]> = {
  chest: [40, 200],
  shoulder: [20, 80],
  waist: [40, 200],
  hip: [40, 220],
  neck: [20, 80],
  armLength: [30, 100],
  sleeveLength: [20, 100],
  inseam: [30, 120],
  height: [80, 250],
};

export function validateMeasurements(measurements: Measurements): ValidationErrors {
  const errors: ValidationErrors = {};

  for (const field of measurementFields) {
    const value = measurements[field];
    if (value === null) continue;

    if (!Number.isFinite(value)) {
      errors[field] = "Enter a valid number.";
      continue;
    }

    const [minimum, maximum] = rangesCm[field];
    if (value < minimum || value > maximum) {
      errors[field] = `Enter a value between ${minimum} and ${maximum} cm.`;
    }
  }

  return errors;
}
