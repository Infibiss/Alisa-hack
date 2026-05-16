import { describe, expect, it } from "vitest";
import { analyzeConfidence } from "@/lib/confidence";

describe("analyzeConfidence", () => {
  it("penalizes filler words and hesitations even when an answer has content", () => {
    const result = analyzeConfidence("Ну, эээ, вроде балансировщик типа распределяет трафик.");

    expect(result.score).toBeLessThan(70);
    expect(result.fillerCount).toBe(4);
    expect(result.markers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ token: "ну" }),
        expect.objectContaining({ token: "эээ" }),
        expect.objectContaining({ token: "вроде" }),
        expect.objectContaining({ token: "типа" })
      ])
    );
  });

  it("keeps a concise confident answer near the top of the scale", () => {
    const result = analyzeConfidence("Балансировщик распределяет входящие запросы между несколькими узлами.");

    expect(result.score).toBeGreaterThanOrEqual(90);
    expect(result.fillerCount).toBe(0);
  });
});
