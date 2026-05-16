import { NextResponse } from "next/server";
import { evaluateExamAnswer } from "@/lib/agent/exam";
import { getDb } from "@/lib/db";
import { buildSearchIndex, retrieveContext } from "@/lib/rag";
import { recognizeSpeechWithYandex } from "@/lib/yandex/speechkit";
import { searchWebWithYandex } from "@/lib/yandex/search";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const db = getDb();
    const sessionId = Number(formData.get("sessionId") || 0) || null;
    const questionId = Number(formData.get("questionId"));
    const topicId = Number(formData.get("topicId"));
    const question = db.getQuestion(questionId);
    if (!question) return new NextResponse("Question not found", { status: 404 });

    let transcript = String(formData.get("transcript") || "").trim();
    const audio = formData.get("audio");
    if (!transcript && audio instanceof File && audio.size > 0) {
      transcript = await recognizeSpeechWithYandex(await audio.arrayBuffer(), audio.type);
    }
    if (!transcript) return new NextResponse("No answer transcript provided", { status: 400 });

    const retrieval = retrieveContext(buildSearchIndex(db.getChunks()), `${question.text}\n${transcript}`, 4);
    let context = retrieval.context;
    let webSearchUsed = false;
    if (retrieval.needsWebSearch) {
      try {
        const results = await searchWebWithYandex(question.text);
        webSearchUsed = results.length > 0;
        context = `${context}\n\nWEB:\n${results
          .map((result) => `${result.title}\n${result.url}\n${result.snippet}`)
          .join("\n\n")}`;
      } catch {
        webSearchUsed = false;
      }
    }

    const evaluation = await evaluateExamAnswer({
      question: question.text,
      expectedAnswer: question.expectedAnswer,
      transcript,
      context
    });
    const updated = db.updateTopicReadiness(topicId, evaluation.metrics, evaluation.feedback);
    db.logAnswerAttempt({
      sessionId,
      topicId,
      questionId,
      transcript,
      metrics: evaluation.metrics,
      feedback: evaluation.feedback
    });
    evaluation.weakSpots.forEach((conceptName) => {
      db.logWeakSpot({ topicId, conceptName, note: evaluation.feedback });
    });

    return NextResponse.json({
      transcript,
      metrics: evaluation.metrics,
      readiness: updated.readiness,
      feedback: evaluation.feedback,
      followUp: evaluation.followUp,
      weakSpots: evaluation.weakSpots,
      confidenceMarkers: evaluation.confidenceMarkers,
      webSearchUsed
    });
  } catch (error) {
    return new NextResponse(error instanceof Error ? error.message : String(error), { status: 500 });
  }
}
