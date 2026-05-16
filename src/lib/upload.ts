import type { AppDb, Difficulty, SourceType } from "@/lib/db";
import { chunkText } from "@/lib/rag";

export type GeneratedQuestion = {
  text: string;
  expectedAnswer: string;
  difficulty: Difficulty;
};

export type GeneratedTopic = {
  name: string;
  summary: string;
  questions: GeneratedQuestion[];
};

export type MaterialAnalysis = {
  topics: GeneratedTopic[];
};

export type IngestMaterialInput = {
  title: string;
  sourceType: SourceType;
  text: string;
  mimeType?: string | null;
  analyzeMaterial?: (text: string) => Promise<MaterialAnalysis>;
};

export async function ingestRawMaterial(db: AppDb, input: IngestMaterialInput) {
  const materialId = db.saveMaterial({
    title: input.title,
    sourceType: input.sourceType,
    text: input.text,
    mimeType: input.mimeType
  });
  const chunks = chunkText(input.text);
  chunks.forEach((chunk) => db.addChunk({ materialId, position: chunk.position, text: chunk.text }));

  const analysis = input.analyzeMaterial
    ? await input.analyzeMaterial(input.text)
    : buildRuleBasedMaterialAnalysis(input.text);

  const topicIds = analysis.topics.map((topic) => {
    const topicId = db.upsertTopic({ materialId, name: topic.name, summary: topic.summary });
    topic.questions.forEach((question) => db.createQuestion({ topicId, ...question }));
    return topicId;
  });

  return {
    materialId,
    topicIds,
    topicCount: topicIds.length,
    chunkCount: chunks.length
  };
}

export function buildRuleBasedMaterialAnalysis(text: string): MaterialAnalysis {
  const firstSentence = text.split(/[.!?\n]/).find((sentence) => sentence.trim().length > 20)?.trim();
  const summary = firstSentence ?? text.slice(0, 180);
  return {
    topics: [
      {
        name: "Загруженный материал",
        summary,
        questions: [
          {
            text: "Сформулируй главный тезис загруженного материала.",
            expectedAnswer: summary,
            difficulty: "base"
          },
          {
            text: "Назови крайний случай или исключение из этого материала.",
            expectedAnswer: "Ответ должен опираться на конкретные факты из конспекта.",
            difficulty: "hard"
          }
        ]
      }
    ]
  };
}
