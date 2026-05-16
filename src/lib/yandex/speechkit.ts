import { getYandexConfig, yandexAuthHeaders } from "@/lib/yandex/config";
import { prepareAudioForSpeechKit } from "@/lib/audio";

const STT_URL = "https://stt.api.cloud.yandex.net/speech/v1/stt:recognize";
const TTS_URL = "https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize";

export async function recognizeSpeechWithYandex(audio: ArrayBuffer, mimeType: string) {
  const config = getYandexConfig();
  const prepared = await prepareAudioForSpeechKit(audio, mimeType);
  const params = new URLSearchParams({
    folderId: config.folderId,
    lang: "ru-RU",
    format: prepared.format
  });
  const response = await fetch(`${STT_URL}?${params.toString()}`, {
    method: "POST",
    headers: {
      ...yandexAuthHeaders(config),
      "Content-Type": mimeType || "application/octet-stream"
    },
    body: prepared.audio
  });

  if (!response.ok) {
    throw new Error(`Yandex SpeechKit STT failed: ${response.status} ${await response.text()}`);
  }
  const payload = (await response.json()) as { result?: string };
  return payload.result ?? "";
}

export async function synthesizeSpeechWithYandex(text: string) {
  const config = getYandexConfig();
  const body = new URLSearchParams({
    folderId: config.folderId,
    text,
    lang: "ru-RU",
    voice: "alena",
    emotion: "neutral",
    speed: "1.0",
    format: "mp3"
  });
  const response = await fetch(TTS_URL, {
    method: "POST",
    headers: {
      ...yandexAuthHeaders(config),
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  if (!response.ok) {
    throw new Error(`Yandex SpeechKit TTS failed: ${response.status} ${await response.text()}`);
  }
  return response.arrayBuffer();
}
