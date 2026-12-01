import { describe, expect, it } from "vitest";
import { defaultProfile } from "../types/profile";
import { recommendSize } from "./engine";
import type { SizeChart } from "../adapters/types";

const bodyChart: SizeChart = {
  kind: "body",
  source: "html-table",
  rows: [
    { size: "S", measurementsCm: { chest: 88, waist: 68, hip: 94 } },
    { size: "M", measurementsCm: { chest: 94, waist: 74, hip: 100 } },
    { size: "L", measurementsCm: { chest: 100, waist: 80, hip: 106 } },
  ],
};

describe("deterministic size recommendations", () => {
  it("ranks body chart sizes against the user's relevant measurements", () => {
    const profile = defaultProfile();
    profile.measurements.chest = 94;
    profile.measurements.waist = 74;
    profile.measurements.hip = 100;

    expect(recommendSize(profile, bodyChart, "Dresses & one-pieces"))
      .toMatchObject({ recommendedSize: null, confidence: "low" });
    expect(recommendSize(profile, bodyChart, "Dresses & one-pieces", "regular", ["S", "M", "L"]))
      .toMatchObject({ recommendedSize: "M", alternativeSize: "S", confidence: "high" });
  });

  it("converts profile inches to centimetres before scoring", () => {
    const profile = defaultProfile();
    profile.unit = "in";
    profile.measurements.chest = 37;
    profile.measurements.waist = 29.1;
    profile.measurements.hip = 39.4;

    expect(
      recommendSize(profile, bodyChart, "Dresses & one-pieces", "regular", ["S", "M", "L"])
        .recommendedSize,
    ).toBe("M");
  });

  it("applies category and fit-preference garment ease, and explains the assumption", () => {
    const profile = defaultProfile();
    profile.measurements.chest = 92;
    const garmentChart: SizeChart = {
      kind: "garment",
      source: "html-table",
      rows: [
        { size: "S", measurementsCm: { chest: 96 } },
        { size: "M", measurementsCm: { chest: 100 } },
        { size: "L", measurementsCm: { chest: 108 } },
      ],
    };

    const slim = recommendSize(profile, garmentChart, "Tops", "slim", ["S", "M", "L"]);
    const relaxed = recommendSize(profile, garmentChart, "Tops", "relaxed", ["S", "M", "L"]);
    expect(slim.recommendedSize).toBe("S");
    expect(relaxed.recommendedSize).toBe("M");
    expect(relaxed.explanation).toContain("Garment ease is estimated");
  });

  it("returns no size when the chart and profile have no comparable measurement", () => {
    const profile = defaultProfile();
    profile.measurements.inseam = 78;
    const result = recommendSize(profile, bodyChart, "Bottoms", "regular", ["S", "M", "L"]);
    expect(result.recommendedSize).toBeNull();
    expect(result.confidence).toBe("low");
    expect(result.missingInformation.join(" ")).toContain("waist");
  });

  it("does not recommend a size without a usable chart", () => {
    const profile = defaultProfile();
    profile.measurements.chest = 94;
    expect(recommendSize(profile, null, "Tops")).toMatchObject({
      recommendedSize: null,
      confidence: "low",
    });
  });

  it("only evaluates sizes actually detected as available", () => {
    const profile = defaultProfile();
    profile.measurements.chest = 94;
    profile.measurements.waist = 74;
    profile.measurements.hip = 100;
    const result = recommendSize(
      profile,
      bodyChart,
      "Dresses & one-pieces",
      "regular",
      ["L"],
    );
    expect(result.recommendedSize).toBe("L");
    expect(result.alternativeSize).toBeNull();
    expect(
      recommendSize(profile, bodyChart, "Dresses & one-pieces", "regular", ["XXL"])
        .recommendedSize,
    ).toBeNull();
  });

  it("withholds recommendations when chart measurement type is unknown", () => {
    const profile = defaultProfile();
    profile.measurements.chest = 94;
    const chart: SizeChart = {
      kind: "unknown",
      source: "html-table",
      rows: [{ size: "M", measurementsCm: { chest: 98 } }],
    };
    const result = recommendSize(profile, chart, "Tops", "regular", ["M"]);
    expect(result.recommendedSize).toBeNull();
    expect(result.confidence).toBe("low");
    expect(result.missingInformation.join(" ")).toContain("does not identify");
  });

  it("does not recommend from shoulder alone when a Tops chart lacks chest", () => {
    const profile = defaultProfile();
    profile.measurements.shoulder = 42;
    const chart: SizeChart = {
      kind: "garment",
      source: "html-table",
      rows: [
        { size: "S", measurementsCm: { shoulder: 41.9, frontLength: 68.1 } },
        { size: "M", measurementsCm: { shoulder: 43.9, frontLength: 70.6 } },
      ],
    };

    const result = recommendSize(profile, chart, "Tops", "regular", ["S", "M"]);
    expect(result.recommendedSize).toBeNull();
    expect(result.missingInformation.join(" ")).toContain("chest");
    expect(result.missingInformation.join(" ")).toContain("required for Tops sizing");
  });
});
