import type { UsageSnapshot, UsageWindow } from "../../core/types";
import { asRecord } from "../../utils/json";

// 统一提供方标识。
export const CODEX_PROVIDER_ID = "codex";
// 已知额度窗口定义：按窗口时长识别，并映射为固定 id 与展示名称。
const WINDOWS = [
  { id: "five-hour", label: "5h Session", seconds: 18_000 },
  { id: "weekly", label: "Weekly", seconds: 604_800 },
  { id: "thirty-day", label: "30 Days", seconds: 2_592_000 },
] as const;

// 将 Codex 原始响应映射为统一额度快照，按窗口时长匹配并约束数值范围。
export function mapCodexUsage(payload: unknown, updatedAt = Date.now()): UsageSnapshot {
  const response = asRecord(payload);
  const limits = asRecord(response?.rate_limit);
  const plan = typeof response?.plan_type === "string" ? response.plan_type.trim() : "";
  if (!response || (!plan && !("rate_limit" in response)) || (response.rate_limit != null && !limits)) {
    throw new Error("Codex usage response has an unexpected format.");
  }

  const candidates = [asRecord(limits?.primary_window), asRecord(limits?.secondary_window)];
  const windows: UsageWindow[] = [];
  for (const { id, label, seconds } of WINDOWS) {
    const window = candidates.find((candidate) =>
      candidate?.limit_window_seconds === seconds
      && typeof candidate.used_percent === "number"
      && Number.isFinite(candidate.used_percent));
    if (typeof window?.used_percent !== "number") continue;

    const usedPercent = Math.min(100, Math.max(0, window.used_percent));
    windows.push({
      id,
      label,
      usedPercent,
      remainingPercent: 100 - usedPercent,
      resetsAt: resetTimestamp(window.reset_at),
    });
  }

  return { providerId: CODEX_PROVIDER_ID, ...(plan ? { plan } : {}), windows, updatedAt };
}

// 将秒级重置时间转换为毫秒时间戳；非法值返回 null。
function resetTimestamp(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) return null;
  const milliseconds = value * 1000;
  return Number.isFinite(new Date(milliseconds).getTime()) ? milliseconds : null;
}
