import { describe, expect, it } from "vitest";
import { createInMemoryDb } from "@/lib/db";
import { ingestRawMaterial } from "@/lib/upload";

describe("material ingestion", () => {
  it("stores source text, chunks, topics, and generated questions", async () => {
    const db = createInMemoryDb();
    const result = await ingestRawMaterial(db, {
      title: "Билеты по сетям",
      sourceType: "text",
      text: "TCP гарантирует доставку. UDP не гарантирует доставку. Балансировщик распределяет трафик.",
      analyzeMaterial: async () => ({
        topics: [
          {
            name: "Транспортные протоколы",
            summary: "TCP and UDP differences",
            questions: [
              {
                text: "Чем TCP отличается от UDP?",
                expectedAnswer: "TCP гарантирует доставку и порядок, UDP нет.",
                difficulty: "base"
              }
            ]
          }
        ]
      })
    });

    expect(result.topicCount).toBe(1);
    expect(result.chunkCount).toBeGreaterThan(0);
    expect(db.getTopicDashboard()[0]?.name).toBe("Транспортные протоколы");
    expect(db.getQuestionPool()[0]?.text).toBe("Чем TCP отличается от UDP?");
  });
});
