import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProductInfo } from "../adapters/types";
import type { SizeRecommendation } from "../recommendation/engine";
import { explainRecommendationWithAI } from "./aiExplanation";

const product: ProductInfo = {
  name: "Cotton Shirt",
  brand: "Northstar",
  category: "Tops",
  description: null,
  imageUrl: null,
  productUrl: "https://shop.example.test/shirt",
  sizes: ["S", "M"],
  price: null,
  sizeChart: null,
  sizeChartTextCandidate: null,
  sizeGuideAvailable: false,
};

const recommendation: SizeRecommendation = {
  recommendedSize: "M",
  alternativeSize: "S",
  confidence: "medium",
  comparisons: [
    { measurement: "chest", bodyCm: 94, chartCm: 96, targetCm: 94, differenceCm: 2 },
  ],
  missingInformation: [],
  explanation: "M is the closest chart match.",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AI recommendation explanations", () => {
  it("sends comparison data only after explicit request and accepts a size-consistent explanation", async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ explanation: "M is closest because the chest comparison is the strongest match." }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const result = await explainRecommendationWithAI(
      product,
      recommendation,
      "user-access-token",
      "https://api.example.test",
    );
    const payload = JSON.parse(fetch.mock.calls[0][1].body as string);
    expect(payload).toMatchObject({
      recommended_size: "M",
      comparisons: [{ measurement: "chest", bodyCm: 94, chartCm: 96 }],
    });
    expect(payload).not.toHaveProperty("all_measurements");
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer user-access-token");
    expect(result).toContain("M is closest");
  });

  it("rejects explanations that add another size or numeric measurement", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ explanation: "L would fit better." }), { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ explanation: "M is 100 cm and closest." }), { status: 200 })),
    );
    await expect(
      explainRecommendationWithAI(product, recommendation, "token", "https://api.example.test"),
    ).rejects.toThrow("introduced a different size");
    await expect(
      explainRecommendationWithAI(product, recommendation, "token", "https://api.example.test"),
    ).rejects.toThrow("introduced new numeric measurements");
  });

  it("does not call AI without a result or backend URL", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(
      explainRecommendationWithAI(product, { ...recommendation, recommendedSize: null }, "token", "https://api.example.test"),
    ).rejects.toThrow("no reliable recommendation");
    await expect(
      explainRecommendationWithAI(product, recommendation, "token", ""),
    ).rejects.toThrow("not configured");
    expect(fetch).not.toHaveBeenCalled();
  });
});
