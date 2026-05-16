export type MaterialChunk = {
  id: number;
  topicId: number | null;
  text: string;
};

export type ChunkInput = {
  maxWords?: number;
  overlapWords?: number;
};

export type SearchMatch = {
  chunk: MaterialChunk;
  score: number;
};

export type SearchIndex = {
  chunks: MaterialChunk[];
  documents: Array<{ chunk: MaterialChunk; tokens: string[]; termCounts: Map<string, number> }>;
  idf: Map<string, number>;
};

const STOP_WORDS = new Set([
  "и",
  "в",
  "во",
  "на",
  "по",
  "с",
  "со",
  "к",
  "а",
  "но",
  "как",
  "что",
  "кто",
  "где",
  "это",
  "the",
  "and",
  "or",
  "of",
  "to",
  "in"
]);

export function normalizeText(text: string): string {
  return text.toLowerCase().replace(/ё/g, "е");
}

export function tokenize(text: string): string[] {
  return (
    normalizeText(text)
      .match(/[a-zа-я0-9]+/gi)
      ?.filter((token) => token.length > 2 && !STOP_WORDS.has(token)) ?? []
  );
}

export function chunkText(text: string, options: ChunkInput = {}): Array<{ position: number; text: string }> {
  const maxWords = options.maxWords ?? 140;
  const overlapWords = options.overlapWords ?? 24;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (words.length <= maxWords) return [{ position: 0, text: words.join(" ") }];

  const chunks: Array<{ position: number; text: string }> = [];
  const step = Math.max(1, maxWords - overlapWords);
  for (let start = 0; start < words.length; start += step) {
    const slice = words.slice(start, start + maxWords);
    if (slice.length === 0) break;
    chunks.push({ position: chunks.length, text: slice.join(" ") });
    if (start + maxWords >= words.length) break;
  }
  return chunks;
}

export function buildSearchIndex(chunks: MaterialChunk[]): SearchIndex {
  const documents = chunks.map((chunk) => {
    const tokens = tokenize(chunk.text);
    const termCounts = new Map<string, number>();
    tokens.forEach((token) => termCounts.set(token, (termCounts.get(token) ?? 0) + 1));
    return { chunk, tokens, termCounts };
  });
  const documentFrequency = new Map<string, number>();
  documents.forEach((document) => {
    new Set(document.tokens).forEach((token) => {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    });
  });
  const idf = new Map<string, number>();
  documentFrequency.forEach((count, token) => {
    idf.set(token, Math.log((documents.length + 1) / (count + 0.5)) + 1);
  });
  return { chunks, documents, idf };
}

export function retrieveContext(index: SearchIndex, query: string, limit = 4) {
  const queryTokens = tokenize(query);
  const querySet = new Set(queryTokens);
  const matches = index.documents
    .map((document): SearchMatch => {
      const score = [...querySet].reduce((sum, token) => {
        const termFrequency = document.termCounts.get(token) ?? 0;
        return sum + termFrequency * (index.idf.get(token) ?? 0);
      }, 0);
      return { chunk: document.chunk, score };
    })
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const bestScore = matches[0]?.score ?? 0;
  return {
    matches,
    bestScore,
    context: matches.map((match) => match.chunk.text).join("\n\n"),
    needsWebSearch: bestScore < 1
  };
}
