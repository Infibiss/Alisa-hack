import { getYandexConfig, yandexAuthHeaders } from "@/lib/yandex/config";
import type { MaterialAnalysis } from "@/lib/upload";
import type { ModelScore } from "@/lib/agent/exam";

type CompletionMessage = {
  role: "system" | "user" | "assistant";
  text: string;
};

type CompletionResponse = {
  result?: {
    alternatives?: Array<{
      message?: {
        text?: string;
      };
    }>;
  };
};

const COMPLETION_URL = "https://llm.api.cloud.yandex.net/foundationModels/v1/completion";

function extractJsonObject(text: string) {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return trimmed;
  const match = trimmed.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`YandexGPT did not return JSON: ${trimmed.slice(0, 160)}`);
  return match[0];
}

export async function completeWithYandexGpt(messages: CompletionMessage[], maxTokens = 1600) {
  const config = getYandexConfig();
  if (!config.configured) {
    throw new Error("YandexGPT is not configured");
  }

  const response = await fetch(COMPLETION_URL, {
    method: "POST",
    headers: {
      ...yandexAuthHeaders(config),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      modelUri: `gpt://${config.folderId}/yandexgpt/latest`,
      completionOptions: {
        stream: false,
        temperature: 0.2,
        maxTokens: String(maxTokens)
      },
      messages
    })
  });

  if (!response.ok) {
    throw new Error(`YandexGPT request failed: ${response.status} ${await response.text()}`);
  }

  const payload = (await response.json()) as CompletionResponse;
  const text = payload.result?.alternatives?.[0]?.message?.text;
  if (!text) throw new Error("YandexGPT response did not contain text");
  return text;
}

export async function completeJsonWithYandexGpt<T>(messages: CompletionMessage[], maxTokens = 1600): Promise<T> {
  const text = await completeWithYandexGpt(messages, maxTokens);
  return JSON.parse(extractJsonObject(text)) as T;
}

export async function analyzeMaterialWithYandex(text: string): Promise<MaterialAnalysis> {
  return completeJsonWithYandexGpt<MaterialAnalysis>(
    [
      {
        role: "system",
        text:
          "Ты строгий экзаменатор Revise Mode. Выдели 3-7 тем из конспекта и сгенерируй по 2 вопроса. Верни только JSON: {\"topics\":[{\"name\":\"\",\"summary\":\"\",\"questions\":[{\"text\":\"\",\"expectedAnswer\":\"\",\"difficulty\":\"base|medium|hard\"}]}]}."
      },
      { role: "user", text: text.slice(0, 12000) }
    ],
    2200
  );
}

export async function scoreAnswerWithYandex(input: {
  question: string;
  expectedAnswer: string;
  transcript: string;
  context: string;
}): Promise<ModelScore> {
  return completeJsonWithYandexGpt<ModelScore>(
    [
      {
        role: "system",
        text:
          "Ты строгий устный экзаменатор. Не учи с нуля. Оцени ответ по accuracy, depth, confidence от 0 до 100, дай короткий feedback, weakSpots и followUp. Верни только JSON."
      },
      {
        role: "user",
        text: JSON.stringify({
          question: input.question,
          expectedAnswer: input.expectedAnswer,
          transcript: input.transcript,
          context: input.context
        })
      }
    ],
    1400
  );
}

export async function generateCheatSheetWithYandex(weakSpots: Array<{ conceptName: string; note: string }>) {
  if (weakSpots.length === 0) return "Слабых мест пока нет. Пройди хотя бы один блиц.";
  return completeWithYandexGpt(
    [
      {
        role: "system",
        text:
          "Собери шпаргалку последнего шанса на русском: максимум 10 пунктов, каждый пункт короткий, только факты и определения."
      },
      { role: "user", text: JSON.stringify({ weakSpots }) }
    ],
    1000
  );
}
