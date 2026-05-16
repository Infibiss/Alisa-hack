import { afterEach, describe, expect, it, vi } from "vitest";
import { getYandexConfig } from "@/lib/yandex/config";

describe("Yandex config", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts the existing AI Studio env names as backwards-compatible credentials", () => {
    vi.stubEnv("YANDEX_API_KEY", "");
    vi.stubEnv("YANDEX_FOLDER_ID", "");
    vi.stubEnv("YANDEX_AI_STUDIO_SECRET_KEY", "secret-key");
    vi.stubEnv("YANDEX_AI_STUDIO_ID_KEY", "folder-id");
    vi.stubEnv("YANDEX_SERVICE_ACCOUNT_ID", "ajensqag6efqs2u04hn0");

    expect(getYandexConfig()).toEqual({
      apiKey: "secret-key",
      folderId: "folder-id",
      serviceAccountId: "ajensqag6efqs2u04hn0",
      configured: true
    });
  });
});
