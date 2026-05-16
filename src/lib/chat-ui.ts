import type { ScoreMetrics } from "@/lib/readiness";

export type ChatMessageKind = "assistant_text" | "user_voice" | "assessment" | "summary" | "system";
export type ChatRole = "assistant" | "user" | "system";
export type VoiceCommand = "start_exam" | "weak_spots" | "cheat_sheet" | "schedule_revision";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  kind: ChatMessageKind;
  content: string;
  createdAt: string;
};

export type CommandPreset = {
  id: VoiceCommand;
  label: string;
  phrase: string;
};

export const COMMAND_PRESETS: CommandPreset[] = [
  { id: "start_exam", label: "Начать экзамен", phrase: "Проверь знания по загруженным материалам" },
  { id: "weak_spots", label: "Проверить слабые места", phrase: "Какие темы у меня проседают?" },
  { id: "cheat_sheet", label: "Сформировать шпаргалку", phrase: "Сформируй шпаргалку последнего шанса" },
  { id: "schedule_revision", label: "Запланировать повторение", phrase: "Давай завтра прогоним слабые места" }
];

export function pluralRu(count: number, forms: [string, string, string]) {
  const abs = Math.abs(count);
  const lastTwo = abs % 100;
  const last = abs % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}

function nowIso() {
  return new Date().toISOString();
}

export function createChatMessage(input: {
  role: ChatRole;
  kind: ChatMessageKind;
  content: string;
  id?: string;
}): ChatMessage {
  return {
    id: input.id ?? cryptoSafeId(),
    role: input.role,
    kind: input.kind,
    content: input.content,
    createdAt: nowIso()
  };
}

export function buildWelcomeMessage(input: { topicCount: number; questionCount: number; readiness: number }) {
  const materialStatus =
    input.topicCount > 0
      ? `Вижу ${input.topicCount} ${pluralRu(input.topicCount, ["тему", "темы", "тем"])} и ${input.questionCount} ${pluralRu(input.questionCount, ["вопрос", "вопроса", "вопросов"])}. Средняя готовность ${input.readiness}% — это оценка по прошлым ответам: точность, глубину и уверенность.`
      : "Материалы еще не загружены. Добавь конспект в боковой панели, затем скажи команду.";
  return createChatMessage({
    role: "assistant",
    kind: "assistant_text",
    content: `${materialStatus} Скажи: “начать экзамен”, “проверь знания” или выбери команду слева.`
  });
}

export function buildAssessmentMessage(input: {
  transcript: string;
  metrics: ScoreMetrics;
  readiness: number;
  feedback: string;
  weakSpots?: string[];
  followUp?: string | null;
}) {
  const weakSpots = input.weakSpots?.length ? `\nСлабые места: ${input.weakSpots.join(", ")}.` : "";
  const followUp = input.followUp ? `\nСледующий вопрос: ${input.followUp}` : "";
  return createChatMessage({
    role: "assistant",
    kind: "assessment",
    content: `${input.feedback}\n\nТочность: ${input.metrics.accuracy}% · Глубина: ${input.metrics.depth}% · Уверенность: ${input.metrics.confidence}% · Готовность: ${input.readiness}%.${weakSpots}${followUp}`
  });
}

export function buildWeakSpotsSummary(weakSpots: Array<{ conceptName: string; note: string; failCount: number }>) {
  if (weakSpots.length === 0) {
    return createChatMessage({
      role: "assistant",
      kind: "summary",
      content: "Слабых мест пока нет. Пройдем блиц, и я соберу список провалов."
    });
  }
  return createChatMessage({
    role: "assistant",
    kind: "summary",
    content: `Сейчас проседают:\n${weakSpots
      .map((spot, index) => `${index + 1}. ${spot.conceptName}${spot.note ? ` — ${spot.note}` : ""}`)
      .join("\n")}`
  });
}

export function detectVoiceCommand(transcript: string): VoiceCommand | null {
  const normalized = transcript.toLowerCase().replace(/ё/g, "е");
  if (/(нач(ни|ать)|запусти|старт).*(экзамен|блиц)|проверь.*знан|устн.*блиц/.test(normalized)) {
    return "start_exam";
  }
  if (/слаб|проседа|провал|красн.*зон/.test(normalized)) {
    if (/завтра|вечер|утр|заплан|повтор/.test(normalized)) return "schedule_revision";
    return "weak_spots";
  }
  if (/шпаргал|шорт.?лист|последн.*шанс/.test(normalized)) {
    return "cheat_sheet";
  }
  if (/завтра|вечер|утр|заплан|повтор/.test(normalized)) {
    return "schedule_revision";
  }
  return null;
}

function cryptoSafeId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
