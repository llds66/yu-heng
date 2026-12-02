import type { UsageProvider } from "../core/types";
import { CodexUsageRequestError } from "../providers/codex/api";
import { CodexAuthError } from "../providers/codex/auth";
import { createUsageStore } from "../stores/usage";

const REFRESH_INTERVAL_MS = 5 * 60_000;
const SERVER_RETRY_MS = 60_000;
const MAX_TIMER_MS = 2_147_483_647;

// 创建额度服务：负责定时刷新、错误退避与状态广播。
export function createUsageService(provider: UsageProvider) {
  const state = createUsageStore();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let nextRefreshAt = 0;
  let rateLimitedUntil = 0;
  let inFlight: Promise<void> | undefined;
  let controller: AbortController | undefined;
  let stopped = false;

  // 触发一次刷新；并发调用复用同一请求，限流期间直接跳过。
  function refresh() {
    if (stopped) return Promise.resolve();
    if (inFlight) return inFlight;

    const now = Date.now();
    if (now < rateLimitedUntil) return Promise.resolve();

    clearTimeout(timer);
    rateLimitedUntil = 0;
    nextRefreshAt = now + REFRESH_INTERVAL_MS;
    const request = new AbortController();
    controller = request;

    // 先发布共享的 Promise，再通知状态订阅者，避免重复进入刷新。
    inFlight = Promise.resolve().then(async () => {
      if (stopped) return;
      try {
        const data = await provider.fetchUsage(request.signal);
        if (!stopped) state.set({ data, status: "success", error: null });
      } catch (error) {
        if (!stopped) recordFailure(error);
      }
    }).finally(() => {
      inFlight = undefined;
      controller = undefined;
      if (!stopped) schedule();
    });
    state.update((previous) => ({ ...previous, status: "loading", error: null }));
    return inFlight;
  }

  // 记录失败：按错误类型映射状态与文案，并调整下次刷新时间。
  function recordFailure(error: unknown) {
    let message = "刷新失败";
    const status = error instanceof CodexAuthError ? "unauthenticated" : "error";
    if (error instanceof CodexAuthError) {
      message = error.reason === "permission" || error.reason === "unreadable"
        ? "无法读取认证文件"
        : "请登录 Codex";
    } else if (error instanceof CodexUsageRequestError && error.status === 429) {
      message = "请求受限";
      // Retry-After 为零时稍作等待，避免连续收到 429 时立即循环。
      rateLimitedUntil = Date.now() + Math.max(1_000, error.retryAfterMs ?? REFRESH_INTERVAL_MS);
      nextRefreshAt = rateLimitedUntil;
    } else if (error instanceof CodexUsageRequestError && error.status !== null && error.status >= 500) {
      message = "服务暂不可用";
      nextRefreshAt = Date.now() + Math.max(SERVER_RETRY_MS, error.retryAfterMs ?? 0);
    } else if (error instanceof CodexUsageRequestError) {
      if (error.kind === "timeout") message = "请求超时";
      else if (error.kind === "network") message = "网络不可用";
      else if (error.kind === "response") message = "额度响应无效";
      else if (error.status !== null) message = `请求失败（HTTP ${error.status}）`;
    }
    state.update((previous) => ({ ...previous, status, error: message }));
  }

  // 依据 nextRefreshAt 安排下一次自动刷新，并限制单次定时最长时长。
  function schedule() {
    const delay = Math.min(MAX_TIMER_MS, Math.max(0, nextRefreshAt - Date.now()));
    timer = setTimeout(() => {
      if (Date.now() < nextRefreshAt) schedule();
      else void refresh();
    }, delay);
  }

  // 应用唤醒时若已超过预定时间，则立即刷新。
  function refreshIfDue() {
    if (Date.now() >= nextRefreshAt) void refresh();
  }

  // 停止服务：清除定时器并中止进行中的请求。
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    controller?.abort();
  }

  return { state: () => state(), refresh, refreshIfDue, stop };
}
