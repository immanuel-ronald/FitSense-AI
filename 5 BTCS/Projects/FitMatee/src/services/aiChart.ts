import type { ProductCategory, ProductInfo, SizeChart } from "../adapters/types";
import { measurementFields } from "../types/profile";
import { fetchWithTimeout } from "./apiRequest";

interface ChartRequest {
  product_name: string;
  category: string;
  chart_text: string;
  available_sizes: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sourceNumbers(value: string): number[] {
  return (value.match(/(?<![\w.])\d{1,3}(?:[.,]\d+)?(?![\w.])/g) ?? [])
    .map((item) => Number(item.replace(",", ".")))
    .filter((item) => Number.isFinite(item));
}

function canonicalSize(value: string): string {
  return value
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^(?:US|UK|EU|AU|IT|FR|JP)\s+/i, "")
    .trim()
    .toLocaleLowerCase();
}

function validateChart(
  value: unknown,
  source: string,
  availableSizes: string[],
  productName: string,
): SizeChart {
  if (!isRecord(value) || !["body", "garment", "unknown"].includes(String(value.kind))) {
    throw new Error("The AI returned an unsupported chart format.");
  }
  if (value.source !== "ai" || !Array.isArray(value.rows) || value.rows.length === 0) {
    throw new Error("The AI returned no validated size rows.");
  }
  const foundNumbers = sourceNumbers(source);
  const includesInches = /\b(?:in|inch(?:es)?)\b|[″”]/i.test(source);
  const allowedSizes = new Set(availableSizes.map(canonicalSize).filter(Boolean));
  const rows = value.rows.map((item) => {
    if (!isRecord(item) || typeof item.size !== "string" || !isRecord(item.measurementsCm)) {
      throw new Error("The AI returned an invalid size row.");
    }
    const size = canonicalSize(item.size);
    if (
      !size ||
      (allowedSizes.size > 0 && !allowedSizes.has(size.toLocaleLowerCase())) ||
      !new RegExp(`(^|[^\\p{L}\\p{N}])${size.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu").test(source)
    ) {
      throw new Error("The AI returned a size that was not verified on the product page.");
    }
    const measurements: Partial<Record<(typeof measurementFields)[number], number>> = {};
    for (const [key, measurement] of Object.entries(item.measurementsCm)) {
      if (
        !measurementFields.includes(key as (typeof measurementFields)[number]) ||
        typeof measurement !== "number" ||
        !Number.isFinite(measurement) ||
        measurement <= 0 ||
        measurement > 300
      ) {
        throw new Error("The AI returned an invalid measurement.");
      }
      const sourceMatched = foundNumbers.some(
        (number) =>
          Math.abs(number - measurement) <= 0.11 ||
          (includesInches && Math.abs(Math.round(number * 2.54 * 10) / 10 - measurement) <= 0.11),
      );
      if (!sourceMatched) {
        throw new Error("The AI returned a measurement not present in the chart text.");
      }
      measurements[key as (typeof measurementFields)[number]] = measurement;
    }
    if (Object.keys(measurements).length === 0) {
      throw new Error("The AI returned an empty measurement row.");
    }
    return { size, measurementsCm: measurements };
  });
  const categoryEvidence: Record<ProductCategory, RegExp> = {
    Tops: /\b(shirts?|tees?|tops?|blouses?|sweaters?|hoodies?|jumpers?|kurt[ai])\b/i,
    Bottoms: /\b(jeans|trousers?|pants?|shorts?|skirts?|leggings?|joggers?|chinos?)\b/i,
    "Dresses & one-pieces": /\b(dress(?:es)?|gowns?|jumpsuits?|rompers?)\b/i,
    Outerwear: /\b(jackets?|coats?|blazers?|outerwear)\b/i,
    Activewear: /\b(activewear|sportswear|gym wear|training wear)\b/i,
    Clothing: /\b(clothing|apparel|garment|wear)\b/i,
  };
  const suggestedCategory =
    typeof value.category === "string" &&
    Object.prototype.hasOwnProperty.call(categoryEvidence, value.category) &&
    categoryEvidence[value.category as ProductCategory].test(productName)
      ? (value.category as ProductCategory)
      : undefined;
  return {
    kind: value.kind as SizeChart["kind"],
    rows,
    source: "ai",
    suggestedCategory,
  };
}

export async function interpretChartWithAI(
  product: ProductInfo,
  accessToken: string,
  apiUrl = import.meta.env.VITE_FITSENSE_API_URL,
): Promise<SizeChart> {
  const chartText = product.sizeChartTextCandidate?.trim();
  if (!chartText) throw new Error("No readable size-chart text was found on this page.");
  if (!apiUrl) throw new Error("AI chart interpretation is not configured for this build.");
  if (!accessToken) throw new Error("Sign in to FitSense before using AI chart interpretation.");

  let baseUrl: URL;
  try {
    baseUrl = new URL(apiUrl);
  } catch {
    throw new Error("The configured FitSense API URL is invalid.");
  }
  if (baseUrl.protocol !== "https:" && baseUrl.hostname !== "localhost") {
    throw new Error("AI chart interpretation requires an HTTPS API.");
  }

  const request: ChartRequest = {
    product_name: product.name ?? "Clothing product",
    category: product.category,
    chart_text: chartText,
    available_sizes: product.sizes,
  };
  const response = await fetchWithTimeout(`${baseUrl.origin}/v1/interpret-size-chart`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    let message = "AI chart interpretation failed. You can enter the chart manually.";
    try {
      const error = (await response.json()) as { detail?: unknown };
      if (typeof error.detail === "string") message = error.detail;
    } catch {
      // Keep the actionable local fallback message for non-JSON API responses.
    }
    throw new Error(message);
  }
  const result: unknown = await response.json();
  return validateChart(result, chartText, product.sizes, product.name ?? "");
}
