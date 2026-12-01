import type {
  ProductCategory,
  SizeChart,
  SizeChartMeasurementKey,
} from "../adapters/types";
import { normalizeSizeLabel } from "../adapters/universal";
import {
  type MeasurementKey,
  type MeasurementProfile,
} from "../types/profile";

export type FitPreference = "slim" | "regular" | "relaxed" | "oversized";
export type Confidence = "low" | "medium" | "high";

export interface MeasurementComparison {
  measurement: MeasurementKey;
  bodyCm: number;
  chartCm: number;
  targetCm: number;
  differenceCm: number;
}

export interface SizeRecommendation {
  recommendedSize: string | null;
  alternativeSize: string | null;
  confidence: Confidence;
  comparisons: MeasurementComparison[];
  missingInformation: string[];
  explanation: string;
}

export interface SizeChartDiagnostics {
  recognizedMeasurements: SizeChartMeasurementKey[];
  extractedRows: number;
  matchingAvailableSizes: string[];
  comparableMeasurements: MeasurementKey[];
  missingProfileMeasurements: MeasurementKey[];
  missingChartMeasurements: MeasurementKey[];
}

const relevantMeasurements: Record<ProductCategory, MeasurementKey[]> = {
  Tops: ["chest", "shoulder", "sleeveLength", "armLength"],
  Bottoms: ["waist", "hip", "inseam"],
  "Dresses & one-pieces": ["chest", "waist", "hip", "shoulder"],
  Outerwear: ["chest", "shoulder", "sleeveLength"],
  Activewear: ["chest", "waist", "hip"],
  Clothing: ["chest", "waist", "hip", "shoulder"],
};

const easeCm: Record<FitPreference, Partial<Record<MeasurementKey, number>>> = {
  slim: { chest: 4, shoulder: 1, waist: 2, hip: 3, neck: 2 },
  regular: { chest: 8, shoulder: 3, waist: 4, hip: 6, neck: 4 },
  relaxed: { chest: 12, shoulder: 5, waist: 8, hip: 10, neck: 6 },
  oversized: { chest: 18, shoulder: 8, waist: 12, hip: 14, neck: 8 },
};

const scoreToleranceCm: Partial<Record<MeasurementKey, number>> = {
  chest: 8,
  shoulder: 5,
  waist: 7,
  hip: 8,
  neck: 4,
  armLength: 5,
  sleeveLength: 5,
  inseam: 6,
  height: 8,
};

function bodyMeasurement(profile: MeasurementProfile, key: MeasurementKey): number | null {
  const value = profile.measurements[key];
  if (value === null) return null;
  return profile.unit === "in" ? value * 2.54 : value;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function canonicalSize(value: string): string {
  return (normalizeSizeLabel(value) ?? value.normalize("NFKC").trim()).toLocaleLowerCase();
}

function targetMeasurement(
  bodyCm: number,
  key: MeasurementKey,
  chartKind: SizeChart["kind"],
  fit: FitPreference,
): number {
  if (chartKind !== "garment") return bodyCm;
  return bodyCm + (easeCm[fit][key] ?? 0);
}

function categoryCore(category: ProductCategory): MeasurementKey[] {
  switch (category) {
    case "Tops":
    case "Outerwear":
    case "Activewear":
      return ["chest"];
    case "Bottoms":
      return ["waist", "hip"];
    case "Dresses & one-pieces":
      return ["chest", "waist", "hip"];
    default:
      return ["chest", "waist", "hip"];
  }
}

export function diagnoseSizeChart(
  profile: MeasurementProfile | null,
  chart: SizeChart | null,
  category: ProductCategory,
  availableSizes: string[],
): SizeChartDiagnostics {
  const rows = chart?.rows ?? [];
  const chartKeys = new Set(
    rows.flatMap((row) => Object.keys(row.measurementsCm) as SizeChartMeasurementKey[]),
  );
  const normalizedAvailable = new Set(availableSizes.map(canonicalSize).filter(Boolean));
  const matchingAvailableSizes = [...new Set(
    rows
      .filter((row) => normalizedAvailable.has(canonicalSize(row.size)))
      .map((row) => row.size),
  )];
  const relevant = relevantMeasurements[category];
  const comparableMeasurements = relevant.filter((key) => chartKeys.has(key));

  return {
    recognizedMeasurements: [...chartKeys],
    extractedRows: rows.length,
    matchingAvailableSizes,
    comparableMeasurements,
    missingProfileMeasurements: comparableMeasurements.filter(
      (key) => !profile || bodyMeasurement(profile, key) === null,
    ),
    missingChartMeasurements: relevant.filter((key) => !chartKeys.has(key)),
  };
}

export function recommendSize(
  profile: MeasurementProfile,
  chart: SizeChart | null,
  category: ProductCategory,
  fit: FitPreference = "regular",
  availableSizes: string[] = [],
): SizeRecommendation {
  const warnings: string[] = [];
  if (!chart || chart.rows.length === 0) {
    return {
      recommendedSize: null,
      alternativeSize: null,
      confidence: "low",
      comparisons: [],
      missingInformation: ["A usable product size chart was not found."],
      explanation: "FitSense will not guess a size without product measurements.",
    };
  }
  if (chart.kind === "unknown") {
    return {
      recommendedSize: null,
      alternativeSize: null,
      confidence: "low",
      comparisons: [],
      missingInformation: ["The chart does not identify body versus finished-garment measurements."],
      explanation: "FitSense will not compare an ambiguous chart as if it were a body or garment chart.",
    };
  }
  const allowedSizes = new Set(availableSizes.map(canonicalSize).filter(Boolean));
  if (allowedSizes.size === 0) {
    return {
      recommendedSize: null,
      alternativeSize: null,
      confidence: "low",
      comparisons: [],
      missingInformation: ["Available stock sizes were not detected on the product page."],
      explanation: "FitSense will not guess a size when the product's available sizes are unknown.",
    };
  }
  const chartRows = allowedSizes.size > 0
    ? chart.rows.filter((row) => allowedSizes.has(canonicalSize(row.size)))
    : chart.rows;
  if (chartRows.length === 0) {
    return {
      recommendedSize: null,
      alternativeSize: null,
      confidence: "low",
      comparisons: [],
      missingInformation: ["No chart rows match the sizes detected as available on the product page."],
      explanation: "No available size has a matching measurement row, so no recommendation is made.",
    };
  }
  if (chart.source === "manual") {
    warnings.push("This recommendation uses the size chart you entered manually.");
  }

  const keys = relevantMeasurements[category];
  const bodyValues = new Map<MeasurementKey, number>();
  const chartKeys = new Set(
    chartRows.flatMap((row) => Object.keys(row.measurementsCm) as SizeChartMeasurementKey[]),
  );
  const missingBody = keys.filter(
    (key) => chartKeys.has(key) && bodyMeasurement(profile, key) === null,
  );
  for (const key of keys) {
    const value = bodyMeasurement(profile, key);
    if (value !== null) bodyValues.set(key, value);
  }

  const usableKeys = keys.filter((key) => bodyValues.has(key) && chartKeys.has(key));
  const missingChart = keys.filter((key) => bodyValues.has(key) && !chartKeys.has(key));
  if (missingBody.length > 0) {
    warnings.push(`Add ${missingBody.join(", ")} measurements for a more complete comparison.`);
  }
  if (missingChart.length > 0) {
    warnings.push(`The chart has no ${missingChart.join(", ")} measurement.`);
  }
  if (usableKeys.length === 0) {
    const missingCoreChart = categoryCore(category)
      .filter((key) => !chartKeys.has(key))
      .map((key) => `The chart has no ${key} measurement required for ${category} sizing.`);
    const missing = [...new Set([...warnings, ...missingCoreChart])];
    return {
      recommendedSize: null,
      alternativeSize: null,
      confidence: "low",
      comparisons: [],
      missingInformation: missing.length > 0
        ? missing
        : ["Your profile and this chart do not share a comparable measurement."],
      explanation: "No comparable measurements are available, so no size is recommended.",
    };
  }

  const coreMeasurements = categoryCore(category);
  const comparableCore = coreMeasurements.filter((key) => usableKeys.includes(key));
  if (comparableCore.length === 0) {
    const missingCore = coreMeasurements.filter((key) => !chartKeys.has(key));
    const missingCoreProfile = coreMeasurements.filter(
      (key) => chartKeys.has(key) && bodyMeasurement(profile, key) === null,
    );
    const reasons = [
      ...missingCore.map((key) => `The chart has no ${key} measurement required for ${category} sizing.`),
      ...missingCoreProfile.map((key) => `Add your ${key} body measurement to compare this chart.`),
    ];
    return {
      recommendedSize: null,
      alternativeSize: null,
      confidence: "low",
      comparisons: [],
      missingInformation: reasons.length > 0 ? reasons : warnings,
      explanation: "No recommendation is made because the chart and profile do not share a core sizing measurement.",
    };
  }

  const ranked = chartRows
    .map((row) => {
      const comparisons = usableKeys.flatMap((key) => {
        const bodyCm = bodyValues.get(key);
        const chartCm = row.measurementsCm[key];
        if (bodyCm === undefined || chartCm === undefined) return [];
        const targetCm = targetMeasurement(bodyCm, key, chart.kind, fit);
        return [{
          measurement: key,
          bodyCm: round(bodyCm),
          chartCm: round(chartCm),
          targetCm: round(targetCm),
          differenceCm: round(chartCm - targetCm),
        }];
      });
      const score =
        comparisons.reduce((total, item) => {
          const tolerance = scoreToleranceCm[item.measurement] ?? 6;
          return total + Math.abs(item.differenceCm) / tolerance;
        }, 0) / comparisons.length;
      return { size: row.size, comparisons, score };
    })
    .filter((entry) => entry.comparisons.length > 0)
    .sort((left, right) => left.score - right.score);

  const best = ranked[0];
  if (!best) {
    return {
      recommendedSize: null,
      alternativeSize: null,
      confidence: "low",
      comparisons: [],
      missingInformation: warnings.length > 0 ? warnings : ["The chart has no usable measurements."],
      explanation: "The chart could not be compared reliably with your profile.",
    };
  }

  const coreCount = categoryCore(category).filter((key) => usableKeys.includes(key)).length;
  const confidence: Confidence =
    allowedSizes.size > 0 && coreCount >= 2 && usableKeys.length >= 3
      ? "high"
      : allowedSizes.size > 0 && coreCount >= 1 && usableKeys.length >= 2
        ? "medium"
        : "low";
  if (confidence === "low") {
    warnings.push("Only limited comparable data is available; treat this as a cautious estimate.");
  }
  if (chart.kind === "garment") {
    warnings.push(`Garment ease is estimated using the ${fit} fit preference; brand construction can differ.`);
  }

  const alternative = ranked.find((entry) => entry.size !== best.size);
  const comparisonText = best.comparisons
    .map((item) => `${item.measurement}: chart ${item.chartCm} cm vs target ${item.targetCm} cm`)
    .join("; ");
  const explanation =
    `${best.size} is the closest chart match for your ${fit} fit preference (${comparisonText}).` +
    (warnings.length > 0 ? ` ${warnings.join(" ")}` : "");

  return {
    recommendedSize: best.size,
    alternativeSize: alternative?.size ?? null,
    confidence,
    comparisons: best.comparisons,
    missingInformation: warnings,
    explanation,
  };
}

export function missingProfileMeasurements(profile: MeasurementProfile): MeasurementKey[] {
  const fields: MeasurementKey[] = [
    "chest",
    "shoulder",
    "waist",
    "hip",
    "neck",
    "armLength",
    "sleeveLength",
    "inseam",
    "height",
  ];
  return fields.filter((field) => profile.measurements[field] === null);
}
