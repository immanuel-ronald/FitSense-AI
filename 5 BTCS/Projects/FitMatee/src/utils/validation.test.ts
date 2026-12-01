import { describe, expect, it } from "vitest";
import { emptyMeasurements } from "../types/profile";
import { validateMeasurements } from "./validation";

describe("measurement validation", () => {
  it("allows incomplete profiles", () => {
    expect(validateMeasurements(emptyMeasurements())).toEqual({});
  });

  it("rejects values outside the field's plausible range", () => {
    const measurements = { ...emptyMeasurements(), height: 300, chest: 92 };
    expect(validateMeasurements(measurements)).toEqual({
      height: "Enter a value between 80 and 250 cm.",
    });
  });
});
