export const measurementFields = [
  "chest",
  "shoulder",
  "waist",
  "hip",
  "neck",
  "armLength",
  "sleeveLength",
  "inseam",
  "height",
] as const;

export type MeasurementKey = (typeof measurementFields)[number];
export type Unit = "cm" | "in";

export type Measurements = Record<MeasurementKey, number | null>;

export interface MeasurementProfile {
  unit: Unit;
  measurements: Measurements;
  updatedAt: string | null;
}

export type ValidationErrors = Partial<Record<MeasurementKey, string>>;

export const measurementLabels: Record<MeasurementKey, string> = {
  chest: "Chest circumference",
  shoulder: "Shoulder width",
  waist: "Waist circumference",
  hip: "Hip circumference",
  neck: "Neck circumference",
  armLength: "Arm length",
  sleeveLength: "Sleeve length",
  inseam: "Inseam",
  height: "Height",
};

export const measurementHints: Record<MeasurementKey, string> = {
  chest: "Around the fullest part of your chest, tape level.",
  shoulder: "Across the back, between the outer shoulder points.",
  waist: "Around your natural waist, without pulling the tape tight.",
  hip: "Around the fullest part of your hips.",
  neck: "Around the base of your neck, leaving a little room.",
  armLength: "Shoulder point to wrist, arm slightly bent.",
  sleeveLength: "Shoulder seam to the wrist bone.",
  inseam: "Crotch seam to the ankle along the inside leg.",
  height: "From the floor to the top of your head.",
};

export const emptyMeasurements = (): Measurements => ({
  chest: null,
  shoulder: null,
  waist: null,
  hip: null,
  neck: null,
  armLength: null,
  sleeveLength: null,
  inseam: null,
  height: null,
});

export const defaultProfile = (): MeasurementProfile => ({
  unit: "cm",
  measurements: emptyMeasurements(),
  updatedAt: null,
});
