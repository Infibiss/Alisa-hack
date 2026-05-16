export type YandexConfig = {
  apiKey: string;
  folderId: string;
  serviceAccountId: string;
  configured: boolean;
};

export function getYandexConfig(): YandexConfig {
  const apiKey = process.env.YANDEX_API_KEY || process.env.YANDEX_AI_STUDIO_SECRET_KEY || "";
  const folderId = process.env.YANDEX_FOLDER_ID || process.env.YANDEX_AI_STUDIO_ID_KEY || "";
  const serviceAccountId = process.env.YANDEX_SERVICE_ACCOUNT_ID || "ajensqag6efqs2u04hn0";

  return {
    apiKey,
    folderId,
    serviceAccountId,
    configured: Boolean(apiKey && folderId)
  };
}

export function yandexAuthHeaders(config = getYandexConfig()) {
  if (!config.configured) {
    throw new Error("Yandex AI is not configured. Set YANDEX_API_KEY and YANDEX_FOLDER_ID.");
  }
  return {
    Authorization: `Api-Key ${config.apiKey}`
  };
}
