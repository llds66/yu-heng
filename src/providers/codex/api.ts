import type { CodexCredentials } from "./auth";

// Codex 额度查询接口地址。
export const CODEX_USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";
const REQUEST_TIMEOUT_MS = 10_000;

// Codex 额度请求错误：kind 标识错误类别，status 为 HTTP 状态码，
// retryAfterMs 为服务端建议的重试间隔（毫秒）。
export class CodexUsageRequestError extends Error {
  constructor(
    message: string,
    readonly kind: "http" | "network" | "response" | "cancelled" | "timeout",
    readonly status: number | null = null,
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = "CodexUsageRequestError";
  }
}

// 请求 Codex 额度接口：内置超时与取消支持，并将底层错误归一化为 CodexUsageRequestError。
export async function requestCodexUsage(
  credentials: CodexCredentials,
  signal?: AbortSignal,
): Promise<unknown> {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), REQUEST_TIMEOUT_MS);

  try {
    const requestSignal = signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal;
    requestSignal.throwIfAborted();
    const response = await fetch(CODEX_USAGE_URL, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        "ChatGPT-Account-Id": credentials.accountId,
        Accept: "application/json",
      },
      redirect: "error",
      signal: requestSignal,
    });

    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      const retryAfterMs = parseRetryAfter(response.headers.get("Retry-After"));
      throw new CodexUsageRequestError(`Codex usage request failed (HTTP ${response.status}).`, "http", response.status, retryAfterMs);
    }

    try {
      return await response.json();
    } catch {
      requestSignal.throwIfAborted();
      throw new CodexUsageRequestError("Codex usage response is not valid JSON.", "response");
    }
  } catch (error) {
    if (signal?.aborted) {
      throw new CodexUsageRequestError("Codex usage request was cancelled.", "cancelled");
    }
    if (deadline.signal.aborted) {
      throw new CodexUsageRequestError("Codex usage request timed out.", "timeout");
    }
    if (error instanceof CodexUsageRequestError) throw error;
    throw new CodexUsageRequestError("Unable to reach the Codex usage endpoint.", "network");
  } finally {
    clearTimeout(timer);
  }
}

// 解析 Retry-After 响应头，返回毫秒间隔；无法解析时返回 null。
function parseRetryAfter(header: string | null): number | null {
  if (header === null) return null;
  const value = header.trim();
  if (/^\d+$/.test(value)) {
    const delay = Number(value) * 1000;
    return Number.isSafeInteger(delay) ? delay : null;
  }
  if (!/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? Math.max(0, time - Date.now()) : null;
}
