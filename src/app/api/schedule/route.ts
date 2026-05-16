import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as { scheduledFor?: string; focus?: string };
  if (!body.scheduledFor) return new NextResponse("scheduledFor is required", { status: 400 });
  const id = getDb().scheduleRevision({
    scheduledFor: body.scheduledFor,
    focus: body.focus || "weak spots"
  });
  return NextResponse.json({ id });
}
