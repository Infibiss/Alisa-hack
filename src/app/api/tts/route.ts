import { NextResponse } from "next/server";
import { synthesizeSpeechWithYandex } from "@/lib/yandex/speechkit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { text } = (await request.json()) as { text?: string };
    if (!text) return new NextResponse("No text provided", { status: 400 });
    const audio = await synthesizeSpeechWithYandex(text.slice(0, 1500));
    return new NextResponse(audio, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    return new NextResponse(error instanceof Error ? error.message : String(error), { status: 500 });
  }
}
