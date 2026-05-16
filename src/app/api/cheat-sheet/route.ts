import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { generateCheatSheetWithYandex } from "@/lib/yandex/gpt";

export const runtime = "nodejs";

export async function POST() {
  const weakSpots = getDb().listWeakSpots(10);
  try {
    const text = await generateCheatSheetWithYandex(weakSpots);
    return new NextResponse(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch {
    const fallback = weakSpots.length
      ? weakSpots.map((spot, index) => `${index + 1}. ${spot.conceptName}: ${spot.note || "повторить определение"}`).join("\n")
      : "Слабых мест пока нет. Пройди хотя бы один блиц.";
    return new NextResponse(fallback, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
