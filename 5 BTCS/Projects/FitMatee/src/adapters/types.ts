import type { MeasurementKey } from "../types/profile";

export const supportedSites = ["myntra", "amazon-india", "hm", "zara"] as const;

export type SupportedSite = (typeof supportedSites)[number] | "generic";
export type ProductCategory =
  | "Tops"
  | "Bottoms"
  | "Dresses & one-pieces"
  | "Outerwear"
  | "Activewear"
  | "Clothing";

export type SizeChartMeasurementKey = MeasurementKey | "frontLength" | "outseam";

export interface SizeChartRow {
  size: string;
  measurementsCm: Partial<Record<SizeChartMeasurementKey, number>>;
}

export interface SizeChart {
  kind: "body" | "garment" | "unknown";
  rows: SizeChartRow[];
  source: "html-table" | "structured-data" | "manual" | "ai";
  suggestedCategory?: ProductCategory;
}

export interface ProductInfo {
  name: string | null;
  brand: string | null;
  category: ProductCategory;
  description: string | null;
  imageUrl: string | null;
  productUrl: string;
  sizes: string[];
  price: string | null;
  sizeChart: SizeChart | null;
  sizeChartTextCandidate: string | null;
  sizeGuideAvailable: boolean;
}

export interface ProductDetection {
  status: "detected" | "not-detected";
  site: SupportedSite;
  siteName: string;
  pageUrl: string;
  reason: string;
  product: ProductInfo | null;
}

export interface SiteAdapter {
  site: SupportedSite;
  siteName: string;
  matches(url: URL): boolean;
  extract(document: Document, pageUrl: string): ProductDetection;
}
