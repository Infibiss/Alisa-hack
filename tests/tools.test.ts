import { describe, expect, it } from "vitest";
import { createInMemoryDb } from "@/lib/db";
import { executeToolCall } from "@/lib/agent/tools";
import { calculateReadiness } from "@/lib/readiness";

describe("agent tools", () => {
  it("updates readiness and records weak spots through tool calls", () => {
    const db = createInMemoryDb();
    const topicId = db.upsertTopic({ materialId: null, name: "Сети", summary: "Network basics" });

    const readiness = executeToolCall(db, {
      name: "update_topic_readiness",
      arguments: {
        topicId,
        metrics: { accuracy: 80, depth: 70, confidence: 50 },
        reason: "answer was correct but hesitant"
      }
    });
    const weakSpot = executeToolCall(db, {
      name: "log_weak_spot",
      arguments: { topicId, conceptName: "TCP retransmission", note: "missed timeout details" }
    });

    expect(readiness.ok).toBe(true);
    expect(weakSpot.ok).toBe(true);
    expect(db.getTopicDashboard()[0]?.readiness).toBe(
      calculateReadiness({ accuracy: 80, depth: 70, confidence: 50 })
    );
    expect(db.listWeakSpots()[0]?.conceptName).toBe("TCP retransmission");
  });
});
