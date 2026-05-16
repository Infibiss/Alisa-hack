import { describe, expect, it } from "vitest";
import {
  COMMAND_PRESETS,
  buildAssessmentMessage,
  buildWelcomeMessage,
  detectVoiceCommand
} from "@/lib/chat-ui";

describe("voice-first chat UI helpers", () => {
  it("builds a concise Russian welcome message from dashboard state", () => {
    const message = buildWelcomeMessage({ topicCount: 3, questionCount: 12, readiness: 67 });

    expect(message.content).toContain("3 темы");
    expect(message.content).toContain("12 вопросов");
    expect(message.content).toContain("67%");
    expect(message.content).toContain("Скажи");
  });

  it("uses correct Russian endings and explains readiness", () => {
    const one = buildWelcomeMessage({ topicCount: 1, questionCount: 2, readiness: 95 });
    const many = buildWelcomeMessage({ topicCount: 5, questionCount: 21, readiness: 42 });

    expect(one.content).toContain("1 тему");
    expect(one.content).toContain("2 вопроса");
    expect(one.content).toContain("Средняя готовность 95%");
    expect(one.content).toContain("точность, глубину и уверенность");

    expect(many.content).toContain("5 тем");
    expect(many.content).toContain("21 вопрос");
  });

  it("detects spoken exam commands without text input", () => {
    expect(detectVoiceCommand("Алиса, проверь мои знания")).toBe("start_exam");
    expect(detectVoiceCommand("сформируй шпаргалку перед экзаменом")).toBe("cheat_sheet");
    expect(detectVoiceCommand("давай завтра вечером прогоним слабые места")).toBe("schedule_revision");
  });

  it("uses Russian preset labels without product-facing anglicisms", () => {
    expect(COMMAND_PRESETS.map((preset) => preset.label)).toEqual([
      "Начать экзамен",
      "Проверить слабые места",
      "Сформировать шпаргалку",
      "Запланировать повторение"
    ]);
  });

  it("renders answer metrics as an assistant message in Russian", () => {
    const message = buildAssessmentMessage({
      transcript: "TCP гарантирует доставку.",
      metrics: { accuracy: 90, depth: 65, confidence: 40 },
      readiness: 72,
      feedback: "Верно, но мало деталей.",
      weakSpots: ["механизм повторной передачи"],
      followUp: "Как TCP восстанавливает потерянный сегмент?"
    });

    expect(message.role).toBe("assistant");
    expect(message.kind).toBe("assessment");
    expect(message.content).toContain("Точность: 90%");
    expect(message.content).toContain("Глубина: 65%");
    expect(message.content).toContain("Уверенность: 40%");
    expect(message.content).toContain("Готовность: 72%");
    expect(message.content).toContain("механизм повторной передачи");
  });
});
