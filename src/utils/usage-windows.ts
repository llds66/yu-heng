import type { UsageSnapshot } from "../core/types";

// 从额度快照中提取 5 小时会话窗口与每周窗口，便于按用途分别取用。
export function getUsageWindows(data: UsageSnapshot | null) {
  return {
    session: data?.windows.find(({ id }) => id === "five-hour"),
    weekly: data?.windows.find(({ id }) => id === "weekly"),
  };
}
