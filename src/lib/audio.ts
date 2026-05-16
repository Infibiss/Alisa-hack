import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export type SpeechKitAudio = {
  audio: ArrayBuffer;
  format: "oggopus" | "mp3" | "lpcm";
};

type Converter = (audio: ArrayBuffer) => Promise<ArrayBuffer>;

export async function prepareAudioForSpeechKit(
  audio: ArrayBuffer,
  mimeType: string,
  convertWebmToOgg: Converter = convertWebmToOggOpus
): Promise<SpeechKitAudio> {
  const normalizedMime = mimeType.toLowerCase();
  if (normalizedMime.includes("ogg")) {
    return { audio, format: "oggopus" };
  }
  if (normalizedMime.includes("mpeg") || normalizedMime.includes("mp3")) {
    return { audio, format: "mp3" };
  }
  if (normalizedMime.includes("webm")) {
    return { audio: await convertWebmToOgg(audio), format: "oggopus" };
  }
  return { audio, format: "oggopus" };
}

export async function convertWebmToOggOpus(audio: ArrayBuffer): Promise<ArrayBuffer> {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "alisa-audio-"));
  const inputPath = path.join(tempDir, "input.webm");
  const outputPath = path.join(tempDir, "output.ogg");

  try {
    await writeFile(inputPath, Buffer.from(audio));
    await runFfmpeg(["-y", "-i", inputPath, "-vn", "-c:a", "libopus", "-f", "ogg", outputPath]);
    const converted = await readFile(outputPath);
    return converted.buffer.slice(converted.byteOffset, converted.byteOffset + converted.byteLength);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

function runFfmpeg(args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg failed with code ${code}: ${stderr.slice(-1000)}`));
      }
    });
  });
}
