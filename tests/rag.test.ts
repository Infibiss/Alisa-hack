import { describe, expect, it } from "vitest";
import { buildSearchIndex, chunkText, retrieveContext } from "@/lib/rag";

describe("local RAG", () => {
  it("chunks long material with overlap and keeps source order", () => {
    const chunks = chunkText("Один два три четыре пять шесть семь восемь девять десять", {
      maxWords: 4,
      overlapWords: 1
    });

    expect(chunks.map((chunk) => chunk.text)).toEqual([
      "Один два три четыре",
      "четыре пять шесть семь",
      "семь восемь девять десять"
    ]);
  });

  it("retrieves relevant chunks and reports when web fallback is needed", () => {
    const index = buildSearchIndex([
      { id: 1, topicId: 10, text: "TCP гарантирует доставку и порядок байтов." },
      { id: 2, topicId: 11, text: "B-tree индекс ускоряет поиск по отсортированным ключам." }
    ]);

    const tcp = retrieveContext(index, "как TCP гарантирует порядок?", 2);
    const unknown = retrieveContext(index, "кто написал Евгения Онегина?", 2);

    expect(tcp.needsWebSearch).toBe(false);
    expect(tcp.matches[0]?.chunk.id).toBe(1);
    expect(unknown.needsWebSearch).toBe(true);
  });
});
