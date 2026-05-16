import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { selectNextQuestion } from "@/lib/agent/exam";

export const runtime = "nodejs";

export async function POST() {
  const db = getDb();
  const questions = db.getQuestionPool();
  const question = selectNextQuestion(questions);
  if (!question) return new NextResponse("Upload material before starting an exam", { status: 409 });
  const sessionId = db.createExamSession("general blitz");
  return NextResponse.json({ sessionId, question });
}
