import { describe, expect, it } from "vitest";
import { calculateReadiness, mergeMetricScore } from "@/lib/readiness";

describe("readiness scoring", () => {
  it("combines accuracy, depth, and confidence into one readiness percentage", () => {
    expect(calculateReadiness({ accuracy: 80, depth: 60, confidence: 40 })).toBe(63);
  });

  it("smooths new attempts without erasing previous progress", () => {
    expect(mergeMetricScore(80, 40)).toBe(68);
    expect(mergeMetricScore(null, 75)).toBe(75);
  });
});
