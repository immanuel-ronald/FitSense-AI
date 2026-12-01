import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProductDetection } from "../adapters/types";
import { defaultProfile } from "../types/profile";
import {
  getOverlayRecommendation,
  removeOverlay,
  updateOverlay,
} from "./overlay";

let capturedShadow: ShadowRoot | null = null;
let attachShadowSpy: ReturnType<typeof vi.spyOn> | null = null;

afterEach(() => {
  removeOverlay();
  vi.unstubAllGlobals();
  attachShadowSpy?.mockRestore();
  attachShadowSpy = null;
  capturedShadow = null;
});

function captureClosedShadowRoot(): void {
  const original = HTMLElement.prototype.attachShadow;
  attachShadowSpy = vi.spyOn(HTMLElement.prototype, "attachShadow").mockImplementation(function (
    this: HTMLElement,
    init: ShadowRootInit,
  ) {
    capturedShadow = Reflect.apply(original, this, [init]) as ShadowRoot;
    return capturedShadow;
  });
}

function detection(chartPresent = true): ProductDetection {
  return {
    status: "detected",
    site: "generic",
    siteName: "shop.example.test",
    pageUrl: "https://shop.example.test/products/shirt",
    reason: "Product detected.",
    product: {
      name: "Cotton Shirt",
      brand: "Northstar",
      category: "Tops",
      description: null,
      imageUrl: null,
      productUrl: "https://shop.example.test/products/shirt",
      sizes: ["S", "M"],
      price: null,
      sizeChart: chartPresent
        ? {
            kind: "body",
            source: "html-table",
            rows: [
              { size: "S", measurementsCm: { chest: 88, shoulder: 40 } },
              { size: "M", measurementsCm: { chest: 94, shoulder: 42 } },
            ],
          }
        : null,
      sizeChartTextCandidate: null,
      sizeGuideAvailable: false,
    },
  };
}

describe("universal recommendation overlay", () => {
  it("renders a recommendation, comparison, and fit control in a closed shadow root", () => {
    captureClosedShadowRoot();
    vi.stubGlobal("chrome", {
      storage: { local: { set: vi.fn().mockResolvedValue(undefined) } },
    });
    const profile = defaultProfile();
    profile.measurements.chest = 94;
    profile.measurements.shoulder = 42;
    updateOverlay(detection(), profile);

    expect(capturedShadow?.host.shadowRoot).toBeNull();
    expect(capturedShadow?.querySelector("[data-recommendation]")?.textContent).toBe("M");
    expect(capturedShadow?.querySelector("[data-alternative]")?.textContent).toBe("Alternative: S");
    expect(capturedShadow?.querySelector("[data-comparisons]")?.textContent).toContain("chest");
    expect(capturedShadow?.querySelector("#fitsense-fit")).not.toBeNull();
  });

  it("states that a missing chart cannot support a recommendation", () => {
    captureClosedShadowRoot();
    updateOverlay(detection(false), defaultProfile());
    expect(capturedShadow?.querySelector<HTMLElement>("[data-result]")?.hidden).toBe(true);
    expect(capturedShadow?.querySelector("[data-profile-warning]")?.textContent)
      .toContain("Add body measurements");
    expect(capturedShadow?.querySelector("[data-chart-status]")?.textContent?.toLowerCase())
      .toContain("no reliable size chart");
  });

  it("accepts a valid manual chart, calculates a recommendation, and permits resubmission", () => {
    captureClosedShadowRoot();
    vi.stubGlobal("chrome", {
      storage: { local: { set: vi.fn().mockResolvedValue(undefined) } },
    });
    const profile = defaultProfile();
    profile.measurements.chest = 94;
    profile.measurements.shoulder = 42;
    updateOverlay(detection(false), profile);

    const submit = (chartText: string) => {
      const textarea = capturedShadow!.querySelector<HTMLTextAreaElement>("#fitsense-chart")!;
      textarea.value = chartText;
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
      capturedShadow!.querySelector<HTMLSelectElement>("#fitsense-chart-kind")!.value = "body";
      capturedShadow!.querySelector<HTMLSelectElement>("#fitsense-chart-kind")!
        .dispatchEvent(new Event("change", { bubbles: true }));
      capturedShadow!.querySelector<HTMLButtonElement>("[data-parse-chart]")!.click();
    };

    submit("Size,Chest (cm),Shoulder (cm)\nM,94,42");
    expect(capturedShadow?.querySelector("[data-status]")?.textContent)
      .toContain("Chart accepted locally");
    expect(capturedShadow?.querySelector("#fitsense-chart")).not.toBeNull();
    expect(capturedShadow?.querySelector("[data-recommendation]")?.textContent).toBe("M");
    expect(getOverlayRecommendation()?.recommendedSize).toBe("M");

    submit("Size,Chest (cm),Shoulder (cm)\nS,88,40");
    expect(capturedShadow?.querySelector("[data-status]")?.textContent)
      .toContain("Chart accepted locally");
    expect(capturedShadow?.querySelector("[data-recommendation]")?.textContent).toBe("S");
    expect(getOverlayRecommendation()?.recommendedSize).toBe("S");
  });

  it("explains invalid chart input and missing profile measurements", () => {
    captureClosedShadowRoot();
    updateOverlay(detection(false), defaultProfile());
    const textarea = capturedShadow!.querySelector<HTMLTextAreaElement>("#fitsense-chart")!;
    textarea.value = "Size,Chest\nM,96";
    capturedShadow!.querySelector<HTMLButtonElement>("[data-parse-chart]")!.click();
    expect(capturedShadow?.querySelector("[data-status]")?.textContent)
      .toContain("Chart not accepted");
    expect(getOverlayRecommendation()).toBeNull();

    const validTextarea = capturedShadow!.querySelector<HTMLTextAreaElement>("#fitsense-chart")!;
    validTextarea.value = "Size,Chest (cm)\nM,96";
    validTextarea.dispatchEvent(new Event("input", { bubbles: true }));
    capturedShadow!.querySelector<HTMLSelectElement>("#fitsense-chart-kind")!.value = "body";
    capturedShadow!.querySelector<HTMLSelectElement>("#fitsense-chart-kind")!
      .dispatchEvent(new Event("change", { bubbles: true }));
    capturedShadow!.querySelector<HTMLButtonElement>("[data-parse-chart]")!.click();
    expect(capturedShadow?.querySelector("[data-status]")?.textContent)
      .toContain("Chart accepted locally");
    expect(getOverlayRecommendation()?.recommendedSize).toBeNull();
    expect(getOverlayRecommendation()?.missingInformation.join(" ")).toContain("chest");
  });

  it("withholds a manual-chart recommendation when available sizes are unknown", () => {
    captureClosedShadowRoot();
    vi.stubGlobal("chrome", {
      storage: { local: { set: vi.fn().mockResolvedValue(undefined) } },
    });
    const productDetection = detection(false);
    productDetection.product!.sizes = [];
    const profile = defaultProfile();
    profile.measurements.chest = 94;
    updateOverlay(productDetection, profile);
    capturedShadow!.querySelector<HTMLSelectElement>("#fitsense-chart-kind")!.value = "body";
    capturedShadow!.querySelector<HTMLSelectElement>("#fitsense-chart-kind")!
      .dispatchEvent(new Event("change", { bubbles: true }));
    const textarea = capturedShadow!.querySelector<HTMLTextAreaElement>("#fitsense-chart")!;
    textarea.value = "Size,Chest (cm)\nM,94";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    capturedShadow!.querySelector<HTMLButtonElement>("[data-parse-chart]")!.click();

    expect(capturedShadow?.querySelector("[data-status]")?.textContent)
      .toContain("No recommendation will be shown");
    expect(getOverlayRecommendation()?.recommendedSize).toBeNull();
    expect(getOverlayRecommendation()?.missingInformation.join(" "))
      .toContain("Available stock sizes were not detected");
  });

  it("shows recognized chart dimensions, available-size matches, and missing comparison data", () => {
    captureClosedShadowRoot();
    const productDetection = detection();
    productDetection.product!.sizeChart = {
      kind: "garment",
      source: "html-table",
      rows: [
        { size: "S", measurementsCm: { frontLength: 68.1, shoulder: 41.9 } },
        { size: "M", measurementsCm: { frontLength: 70.6, shoulder: 43.9 } },
        { size: "L", measurementsCm: { frontLength: 72.9, shoulder: 46 } },
        { size: "XL", measurementsCm: { frontLength: 75.4, shoulder: 48 } },
      ],
    };
    productDetection.product!.sizes = ["S", "M", "L", "XL"];
    updateOverlay(productDetection, defaultProfile());

    const status = capturedShadow?.querySelector("[data-chart-status]")?.textContent ?? "";
    expect(status).toContain("Chart detected: garment measurements.");
    expect(status).toContain("Recognized measurement columns: Front/body length, Shoulder width.");
    expect(status).toContain("Size rows extracted: 4.");
    expect(status).toContain("Rows matching available sizes: 4/4 (S, M, L, XL).");
    expect(status).toContain("Comparable for Tops: Shoulder width.");
    expect(status).toContain("Missing body measurements: Shoulder width.");
    expect(status).toContain("Not present in this chart: Chest / bust");
    expect(status).toContain("Recommendation withheld:");
  });
});
