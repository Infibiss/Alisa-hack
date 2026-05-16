import { analyzeConfidence } from "@/lib/confidence";
import { clampScore, type ScoreMetrics } from "@/lib/readiness";
import { scoreAnswerWithYandex } from "@/lib/yandex/gpt";

export type ModelScore = ScoreMetrics & {
  feedback: string;
  weakSpots: string[] | string | null;
  followUp?: string;
};

export type ExamEvaluationInput = {
  question: string;
  expectedAnswer: string;
  transcript: string;
  context: string;
  scoreWithModel?: (input: Omit<ExamEvaluationInput, "scoreWithModel">) => Promise<ModelScore>;
};

export async function evaluateExamAnswer(input: ExamEvaluationInput) {
  const scorer = input.scoreWithModel ?? scoreAnswerWithYandex;
  const modelScore = await scorer({
    question: input.question,
    expectedAnswer: input.expectedAnswer,
    transcript: input.transcript,
    context: input.context
  });
  const confidence = analyzeConfidence(input.transcript);
  const metrics = {
    accuracy: clampScore(modelScore.accuracy),
    depth: clampScore(modelScore.depth),
    confidence: Math.min(clampScore(modelScore.confidence), confidence.score)
  };

  return {
    metrics,
    feedback: modelScore.feedback,
    weakSpots: normalizeWeakSpots(modelScore.weakSpots),
    followUp: modelScore.followUp,
    confidenceMarkers: confidence.markers
  };
}

export function normalizeWeakSpots(value: ModelScore["weakSpots"]): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return [String(value)].filter(Boolean);
}

export function selectNextQuestion(questions: Array<{ id: number; topicId: number; text: string; expectedAnswer: string }>) {
  if (questions.length === 0) return null;
  return questions[Math.floor(Math.random() * questions.length)];
}
