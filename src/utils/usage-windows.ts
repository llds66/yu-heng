import type { UsageSnapshot } from "../core/types";

// 从额度快照中提取各周期窗口，便于按用途分别取用。
export function getUsageWindows(data: UsageSnapshot | null) {
  return {
    session: data?.windows.find(({ id }) => id === "five-hour"),
    weekly: data?.windows.find(({ id }) => id === "weekly"),
    thirtyDay: data?.windows.find(({ id }) => id === "thirty-day"),
  };
}
