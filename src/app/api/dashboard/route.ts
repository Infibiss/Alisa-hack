import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const db = getDb();
  return NextResponse.json({
    topics: db.getTopicDashboard(),
    weakSpots: db.listWeakSpots(10),
    ledger: db.getReadinessLedger(),
    schedules: db.listRevisionSchedules(),
    questionCount: db.getQuestionPool().length
  });
}
