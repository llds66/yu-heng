import type { UsageProvider } from "../../core/types";
import { CodexUsageRequestError, requestCodexUsage } from "./api";
import { CodexAuthError, readCodexCredentials } from "./auth";
import { CODEX_PROVIDER_ID, mapCodexUsage } from "./mapper";

// 创建 Codex 额度提供方；可注入凭证读取与请求实现以便测试。
export function createCodexProvider(
  readCredentials = readCodexCredentials,
  requestUsage = requestCodexUsage,
): UsageProvider {
  return {
    id: CODEX_PROVIDER_ID,
    async fetchUsage(signal) {
      let payload: unknown;
      let credentials = await readCredentials();
      try {
        payload = await requestUsage(credentials, signal);
      } catch (error) {
        if (!(error instanceof CodexUsageRequestError) || error.status !== 401) throw error;

        // CLI 可能刚更新了本地凭证，重新读取后只尝试一次。
        credentials = await readCredentials();
        try {
          payload = await requestUsage(credentials, signal);
        } catch (retryError) {
          if (retryError instanceof CodexUsageRequestError && retryError.status === 401) {
            throw new CodexAuthError("expired", "Codex credentials were rejected. Sign in to Codex again.");
          }
          throw retryError;
        }
      }
      // 将原始响应映射为统一快照，并补充展示用邮箱。
      const snapshot = mapCodexUsage(payload);
      return credentials.email ? { ...snapshot, email: credentials.email } : snapshot;
    },
  };
}

export const codexProvider = createCodexProvider();
