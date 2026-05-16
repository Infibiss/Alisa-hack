import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const formData = await request.formData();
  const sample = formData.get("sample");
  const consentText = String(formData.get("consentText") || "").trim();
  const label = String(formData.get("label") || "voice sample");

  if (!(sample instanceof File) || sample.size === 0) return new NextResponse("sample is required", { status: 400 });
  if (!consentText) return new NextResponse("consentText is required", { status: 400 });

  const id = getDb().saveVoiceSample({
    label,
    consentText,
    fileName: sample.name,
    mimeType: sample.type || "application/octet-stream"
  });
  return NextResponse.json({
    id,
    status: "stored-consent-only",
    tts: "standard-yandex-speechkit-voice"
  });
}
