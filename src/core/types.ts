// 额度展示样式：线性、分段、环形或刻度仪表。
export type UsageStyle = "linear" | "segmented" | "circular" | "gauge";

// 单个额度窗口（如 5 小时会话、每周）的用量信息。
export interface UsageWindow {
  id: string;
  label: string;
  usedPercent: number;
  remainingPercent: number;
  // 重置时间（毫秒时间戳），未知时为 null。
  resetsAt: number | null;
}

// 一次成功拉取后的额度快照。
export interface UsageSnapshot {
  providerId: string;
  email?: string;
  plan?: string;
  windows: UsageWindow[];
  // 快照生成时间（毫秒时间戳）。
  updatedAt: number;
}

// 额度数据提供方接口，用于屏蔽不同平台或后端的差异。
export interface UsageProvider {
  id: string;
  // 拉取最新额度快照，支持通过 signal 取消请求。
  fetchUsage(signal?: AbortSignal): Promise<UsageSnapshot>;
}
