import { getYandexConfig, yandexAuthHeaders } from "@/lib/yandex/config";

const OCR_URL = "https://ocr.api.cloud.yandex.net/ocr/v1/recognizeText";

function arrayBufferToBase64(buffer: ArrayBuffer) {
  return Buffer.from(buffer).toString("base64");
}

function extractText(payload: unknown): string {
  const result = payload as {
    result?: {
      textAnnotation?: {
        fullText?: string;
        blocks?: Array<{ lines?: Array<{ text?: string; words?: Array<{ text?: string }> }> }>;
      };
    };
  };
  const annotation = result.result?.textAnnotation;
  if (annotation?.fullText) return annotation.fullText;
  return (
    annotation?.blocks
      ?.flatMap((block) => block.lines ?? [])
      .map((line) => line.text ?? line.words?.map((word) => word.text).join(" ") ?? "")
      .join("\n") ?? ""
  );
}

export async function recognizeTextWithYandexVision(file: ArrayBuffer, mimeType: string) {
  const config = getYandexConfig();
  const response = await fetch(OCR_URL, {
    method: "POST",
    headers: {
      ...yandexAuthHeaders(config),
      "Content-Type": "application/json",
      "x-folder-id": config.folderId
    },
    body: JSON.stringify({
      mimeType,
      languageCodes: ["ru", "en"],
      model: "page",
      content: arrayBufferToBase64(file)
    })
  });

  if (!response.ok) {
    throw new Error(`Yandex Vision OCR failed: ${response.status} ${await response.text()}`);
  }
  return extractText(await response.json());
}
