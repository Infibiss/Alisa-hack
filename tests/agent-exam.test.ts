import { describe, expect, it } from "vitest";
import { evaluateExamAnswer } from "@/lib/agent/exam";

describe("evaluateExamAnswer", () => {
  it("uses model scoring but caps confidence by transcript hesitation analysis", async () => {
    const result = await evaluateExamAnswer({
      question: "Что делает балансировщик?",
      expectedAnswer: "Распределяет входящий трафик между узлами.",
      transcript: "Ну, эээ, балансировщик типа распределяет трафик.",
      context: "Балансировщик распределяет входящий трафик между несколькими backend-узлами.",
      scoreWithModel: async () => ({
        accuracy: 90,
        depth: 70,
        confidence: 95,
        feedback: "Фактически верно, но ответ неглубокий.",
        weakSpots: ["алгоритмы балансировки"],
        followUp: "Какие алгоритмы балансировки знаешь?"
      })
    });

    expect(result.metrics.accuracy).toBe(90);
    expect(result.metrics.depth).toBe(70);
    expect(result.metrics.confidence).toBeLessThan(95);
    expect(result.weakSpots).toEqual(["алгоритмы балансировки"]);
  });

  it("normalizes weak spots when the model returns a single string instead of an array", async () => {
    const result = await evaluateExamAnswer({
      question: "Что делает TCP?",
      expectedAnswer: "Гарантирует доставку и порядок байтов.",
      transcript: "TCP гарантирует доставку.",
      context: "TCP гарантирует доставку и порядок байтов.",
      scoreWithModel: async () =>
        ({
          accuracy: 80,
          depth: 60,
          confidence: 90,
          feedback: "Нужно добавить порядок байтов.",
          weakSpots: "порядок байтов",
          followUp: "Как TCP сохраняет порядок?"
        }) as never
    });

    expect(result.weakSpots).toEqual(["порядок байтов"]);
  });
});
