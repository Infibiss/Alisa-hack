import type { AppDb } from "@/lib/db";
import type { ScoreMetrics } from "@/lib/readiness";

export type AgentToolName =
  | "update_topic_readiness"
  | "log_weak_spot"
  | "drill_down_question"
  | "devils_advocate_mode"
  | "schedule_revision_session"
  | "generate_cheat_sheet"
  | "web_search"
  | "verbalize_diagram";

export type AgentToolCall = {
  name: AgentToolName;
  arguments: Record<string, unknown>;
};

export const TOOL_SCHEMAS = [
  "update_topic_readiness(topicId, metrics, reason)",
  "log_weak_spot(topicId, conceptName, note)",
  "drill_down_question(currentContext)",
  "devils_advocate_mode(topic)",
  "schedule_revision_session(time, focus)",
  "generate_cheat_sheet(userId)",
  "web_search(query)",
  "verbalize_diagram(text)"
];

function asMetrics(value: unknown): ScoreMetrics {
  const metrics = value as Partial<ScoreMetrics>;
  return {
    accuracy: Number(metrics.accuracy ?? 0),
    depth: Number(metrics.depth ?? 0),
    confidence: Number(metrics.confidence ?? 0)
  };
}

export function executeToolCall(db: AppDb, call: AgentToolCall) {
  switch (call.name) {
    case "update_topic_readiness": {
      const result = db.updateTopicReadiness(
        Number(call.arguments.topicId),
        asMetrics(call.arguments.metrics),
        String(call.arguments.reason ?? "")
      );
      return { ok: true, tool: call.name, result };
    }
    case "log_weak_spot": {
      const id = db.logWeakSpot({
        topicId: call.arguments.topicId === undefined ? null : Number(call.arguments.topicId),
        conceptName: String(call.arguments.conceptName ?? call.arguments.concept_name ?? "unknown concept"),
        note: String(call.arguments.note ?? "")
      });
      return { ok: true, tool: call.name, result: { id } };
    }
    case "drill_down_question":
      return {
        ok: true,
        tool: call.name,
        result: {
          question: `Хорошо, копаем глубже: ${String(call.arguments.currentContext ?? "какой крайний случай здесь ломает ответ?")}`
        }
      };
    case "devils_advocate_mode":
      return {
        ok: true,
        tool: call.name,
        result: {
          challenge: `Провокация по теме "${String(call.arguments.topic ?? "тема")}": я утверждаю обратное. Поправь меня строго и коротко.`
        }
      };
    case "schedule_revision_session": {
      const id = db.scheduleRevision({
        scheduledFor: String(call.arguments.time ?? new Date().toISOString()),
        focus: String(call.arguments.focus ?? "weak spots")
      });
      return { ok: true, tool: call.name, result: { id } };
    }
    case "generate_cheat_sheet":
      return { ok: true, tool: call.name, result: { weakSpots: db.listWeakSpots(10) } };
    case "web_search":
      return {
        ok: true,
        tool: call.name,
        result: { query: String(call.arguments.query ?? ""), delegated: true }
      };
    case "verbalize_diagram":
      return {
        ok: true,
        tool: call.name,
        result: { description: `Схема распознана как текст: ${String(call.arguments.text ?? "").slice(0, 300)}` }
      };
    default:
      return { ok: false, tool: call.name, error: "Unknown tool" };
  }
}
