import { clampScore } from "@/lib/readiness";

const FILLER_WORDS = new Set([
  "ну",
  "ээ",
  "эээ",
  "эм",
  "мм",
  "типа",
  "вроде",
  "какбы",
  "короче",
  "значит",
  "наверное"
]);

export type ConfidenceMarker = {
  token: string;
  index: number;
  kind: "filler" | "repeat" | "pause";
};

export type ConfidenceAnalysis = {
  score: number;
  fillerCount: number;
  markers: ConfidenceMarker[];
};

export function tokenizeTranscript(transcript: string): string[] {
  return transcript
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/как\s+бы/g, "какбы")
    .match(/[a-zа-я0-9]+/gi) ?? [];
}

export function analyzeConfidence(transcript: string): ConfidenceAnalysis {
  const tokens = tokenizeTranscript(transcript);
  const markers: ConfidenceMarker[] = [];

  tokens.forEach((token, index) => {
    if (FILLER_WORDS.has(token)) {
      markers.push({ token, index, kind: "filler" });
    }
    if (index > 0 && tokens[index - 1] === token && token.length > 2) {
      markers.push({ token, index, kind: "repeat" });
    }
  });

  const pauseMatches = transcript.match(/\.{3,}|—|--/g) ?? [];
  pauseMatches.forEach((pause, index) => {
    markers.push({ token: pause, index, kind: "pause" });
  });

  const fillerCount = markers.filter((marker) => marker.kind === "filler").length;
  const repeatCount = markers.filter((marker) => marker.kind === "repeat").length;
  const pauseCount = markers.filter((marker) => marker.kind === "pause").length;
  const brevityPenalty = tokens.length > 0 && tokens.length < 5 ? 10 : 0;
  const score = clampScore(100 - fillerCount * 10 - repeatCount * 6 - pauseCount * 8 - brevityPenalty);

  return { score, fillerCount, markers };
}
