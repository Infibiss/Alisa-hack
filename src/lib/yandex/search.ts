import { getYandexConfig, yandexAuthHeaders } from "@/lib/yandex/config";

const SEARCH_URL = "https://searchapi.api.cloud.yandex.net/v2/web/search";

export type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
};

function extractTag(source: string, tag: string) {
  const match = source.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match?.[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "";
}

export function parseYandexSearchRawData(rawData: string): WebSearchResult[] {
  const docs = rawData.match(/<doc[\s\S]*?<\/doc>/gi) ?? [];
  return docs.slice(0, 5).map((doc) => ({
    title: extractTag(doc, "title"),
    url: extractTag(doc, "url"),
    snippet: extractTag(doc, "passages") || extractTag(doc, "headline")
  }));
}

export async function searchWebWithYandex(query: string): Promise<WebSearchResult[]> {
  const config = getYandexConfig();
  const response = await fetch(SEARCH_URL, {
    method: "POST",
    headers: {
      ...yandexAuthHeaders(config),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      query: {
        searchType: "SEARCH_TYPE_RU",
        queryText: query,
        familyMode: "FAMILY_MODE_NONE",
        page: "0",
        fixTypoMode: "FIX_TYPO_MODE_ON"
      },
      folderId: config.folderId
    })
  });

  if (!response.ok) {
    throw new Error(`Yandex Search API failed: ${response.status} ${await response.text()}`);
  }
  const payload = (await response.json()) as { rawData?: string };
  return parseYandexSearchRawData(payload.rawData ?? "");
}
