import { describe, expect, it } from "vitest";
import { prepareAudioForSpeechKit } from "@/lib/audio";

describe("prepareAudioForSpeechKit", () => {
  it("passes OggOpus audio through without conversion", async () => {
    const input = new Uint8Array([1, 2, 3]).buffer;

    const result = await prepareAudioForSpeechKit(input, "audio/ogg;codecs=opus");

    expect(result.format).toBe("oggopus");
    expect(new Uint8Array(result.audio)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("converts browser WebM recordings to OggOpus for Yandex STT", async () => {
    const input = new Uint8Array([4, 5, 6]).buffer;

    const result = await prepareAudioForSpeechKit(input, "audio/webm", async (audio) => {
      expect(new Uint8Array(audio)).toEqual(new Uint8Array([4, 5, 6]));
      return new Uint8Array([9, 8, 7]).buffer;
    });

    expect(result.format).toBe("oggopus");
    expect(new Uint8Array(result.audio)).toEqual(new Uint8Array([9, 8, 7]));
  });
});
