import { signal } from "nsh";
import type { UsageSnapshot } from "../core/types";

// 额度状态：当前快照、加载状态及错误信息。
export interface UsageState {
  data: UsageSnapshot | null;
  // 当前请求状态：空闲、加载中、成功、失败或未登录。
  status: "idle" | "loading" | "success" | "error" | "unauthenticated";
  error: string | null;
}

// 创建额度状态信号，供服务与界面共享订阅。
export function createUsageStore() {
  return signal<UsageState>({ data: null, status: "idle", error: null });
}
