import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProductInfo } from "../adapters/types";
import { interpretChartWithAI } from "./aiChart";

const product: ProductInfo = {
  name: "Cotton Shirt",
  brand: "Northstar",
  category: "Tops",
  description: null,
  imageUrl: null,
  productUrl: "https://shop.example.test/shirt",
  sizes: ["M"],
  price: null,
  sizeChart: null,
  sizeChartTextCandidate: "Size Chest (in) M 38",
  sizeGuideAvailable: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("optional AI chart interpretation", () => {
  it("sends only chart/product extraction data after an explicit caller action and verifies the response", async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          kind: "body",
          category: "Tops",
          source: "ai",
          rows: [{ size: "M", measurementsCm: { chest: 96.5 } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const result = await interpretChartWithAI(product, "user-access-token", "https://api.example.test");
    const request = JSON.parse(fetch.mock.calls[0][1].body as string);
    expect(request).toEqual({
      product_name: "Cotton Shirt",
      category: "Tops",
      chart_text: "Size Chest (in) M 38",
      available_sizes: ["M"],
    });
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer user-access-token");
    expect(result.suggestedCategory).toBe("Tops");
    expect(result.rows[0].measurementsCm.chest).toBe(96.5);
  });

  it("rejects AI sizes not offered on the product page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            kind: "body",
            source: "ai",
            rows: [{ size: "L", measurementsCm: { chest: 96.5 } }],
          }),
          { status: 200 },
        ),
      ),
    );
    await expect(
      interpretChartWithAI(product, "user-access-token", "https://api.example.test"),
    ).rejects.toThrow("not verified on the product page");
  });

  it("does not call the backend when a readable chart or API URL is unavailable", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(
      interpretChartWithAI({ ...product, sizeChartTextCandidate: null }, "token", "https://api.example.test"),
    ).rejects.toThrow("No readable size-chart text");
    await expect(interpretChartWithAI(product, "token", "")).rejects.toThrow("not configured");
    expect(fetch).not.toHaveBeenCalled();
  });
});
