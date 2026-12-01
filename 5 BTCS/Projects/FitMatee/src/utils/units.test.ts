import { describe, expect, it } from "vitest";
import { fromCentimeters, formatMeasurement, toCentimeters } from "./units";

describe("measurement units", () => {
  it("converts inches to centimetres and back", () => {
    expect(toCentimeters(10, "in")).toBe(25.4);
    expect(fromCentimeters(25.4, "in")).toBe(10);
  });

  it("does not convert centimetres and formats empty values", () => {
    expect(toCentimeters(72, "cm")).toBe(72);
    expect(formatMeasurement(null, "in")).toBe("");
  });
});
