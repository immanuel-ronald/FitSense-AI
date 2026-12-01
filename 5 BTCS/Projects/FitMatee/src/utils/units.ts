import type { Unit } from "../types/profile";

const INCH_IN_CM = 2.54;

export function toCentimeters(value: number, unit: Unit): number {
  return unit === "in" ? value * INCH_IN_CM : value;
}

export function fromCentimeters(value: number, unit: Unit): number {
  return unit === "in" ? value / INCH_IN_CM : value;
}

export function formatMeasurement(value: number | null, unit: Unit): string {
  if (value === null) return "";
  const converted = fromCentimeters(value, unit);
  return converted.toFixed(1).replace(/\.0$/, "");
}
