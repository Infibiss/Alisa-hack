import { NextResponse } from "next/server";
import { recognizeSpeechWithYandex } from "@/lib/yandex/speechkit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const audio = formData.get("audio");
    if (!(audio instanceof File) || audio.size === 0) {
      return new NextResponse("audio is required", { status: 400 });
    }
    const transcript = await recognizeSpeechWithYandex(await audio.arrayBuffer(), audio.type);
    return NextResponse.json({ transcript });
  } catch (error) {
    return new NextResponse(error instanceof Error ? error.message : String(error), { status: 500 });
  }
}
