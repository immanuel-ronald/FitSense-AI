import type { ProductInfo } from "../adapters/types";
import type { SizeRecommendation } from "../recommendation/engine";
import { fetchWithTimeout } from "./apiRequest";

const SIZE_TOKEN =
  /(?<!\w)(?:(?:US|UK|EU|AU|IT|FR|JP)\s*)?(?:XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[2-5]XL|ONE SIZE|OS|(?:00|0|[2-9]|[1-5]\d)(?:\.\d+)?)(?!\w)/gi;

export async function explainRecommendationWithAI(
  product: ProductInfo,
  recommendation: SizeRecommendation,
  accessToken: string,
  apiUrl = import.meta.env.VITE_FITSENSE_API_URL,
): Promise<string> {
  if (!recommendation.recommendedSize || recommendation.comparisons.length === 0) {
    throw new Error("There is no reliable recommendation to explain.");
  }
  if (!apiUrl) throw new Error("AI explanations are not configured for this build.");
  if (!accessToken) throw new Error("Sign in to FitSense before requesting an AI explanation.");

  const baseUrl = new URL(apiUrl);
  if (baseUrl.protocol !== "https:" && baseUrl.hostname !== "localhost") {
    throw new Error("AI explanations require an HTTPS API.");
  }
  const response = await fetchWithTimeout(`${baseUrl.origin}/v1/explain-recommendation`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      product_name: product.name ?? "Clothing product",
      category: product.category,
      recommended_size: recommendation.recommendedSize,
      alternative_size: recommendation.alternativeSize,
      confidence: recommendation.confidence,
      comparisons: recommendation.comparisons,
      missing_information: recommendation.missingInformation,
    }),
  });
  if (!response.ok) {
    let message = "AI explanation failed. The deterministic explanation is still available.";
    try {
      const error = (await response.json()) as { detail?: unknown };
      if (typeof error.detail === "string") message = error.detail;
    } catch {
      // Keep the deterministic explanation available for non-JSON API responses.
    }
    throw new Error(message);
  }
  const value: unknown = await response.json();
  if (
    typeof value !== "object" ||
    value === null ||
    typeof (value as { explanation?: unknown }).explanation !== "string"
  ) {
    throw new Error("The AI returned an invalid explanation.");
  }
  const explanation = (value as { explanation: string }).explanation.trim();
  if (!explanation || explanation.length > 600) {
    throw new Error("The AI returned an invalid explanation.");
  }

  const allowedSizes = new Set(
    [recommendation.recommendedSize, recommendation.alternativeSize]
      .filter((size): size is string => Boolean(size))
      .map((size) => size.toLocaleLowerCase()),
  );
  const detectedSizes = explanation.match(SIZE_TOKEN) ?? [];
  if (detectedSizes.some((size) => !allowedSizes.has(size.trim().toLocaleLowerCase()))) {
    throw new Error("The AI explanation introduced a different size.");
  }
  const withoutKnownSizes = explanation.replace(SIZE_TOKEN, "");
  if (/\d/.test(withoutKnownSizes)) {
    throw new Error("The AI explanation introduced new numeric measurements.");
  }
  return explanation;
}
