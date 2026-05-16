import { NextResponse } from "next/server";
import { getDb, type SourceType } from "@/lib/db";
import { ingestRawMaterial } from "@/lib/upload";
import { analyzeMaterialWithYandex } from "@/lib/yandex/gpt";
import { recognizeTextWithYandexVision } from "@/lib/yandex/vision";

export const runtime = "nodejs";

async function textFromFile(file: File) {
  if (file.type.startsWith("image/") || file.type === "application/pdf") {
    return recognizeTextWithYandexVision(await file.arrayBuffer(), file.type || "application/octet-stream");
  }
  return file.text();
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const db = getDb();
    const title = String(formData.get("title") || "Материал");
    const file = formData.get("file");
    const rawText = String(formData.get("text") || "").trim();
    let sourceType: SourceType = "text";
    let text = rawText;
    let mimeType: string | null = null;

    if (file instanceof File && file.size > 0) {
      mimeType = file.type || "application/octet-stream";
      sourceType = mimeType.startsWith("image/") ? "image" : mimeType === "application/pdf" ? "pdf" : "text";
      text = `${rawText}\n${await textFromFile(file)}`.trim();
    }

    if (!text) return new NextResponse("No text extracted from upload", { status: 400 });

    let warning: string | null = null;
    const result = await ingestRawMaterial(db, {
      title,
      sourceType,
      text,
      mimeType,
      analyzeMaterial: async (materialText) => {
        try {
          return await analyzeMaterialWithYandex(materialText);
        } catch (error) {
          warning = error instanceof Error ? error.message : String(error);
          const { buildRuleBasedMaterialAnalysis } = await import("@/lib/upload");
          return buildRuleBasedMaterialAnalysis(materialText);
        }
      }
    });

    return NextResponse.json({ ...result, warning });
  } catch (error) {
    return new NextResponse(error instanceof Error ? error.message : String(error), { status: 500 });
  }
}
