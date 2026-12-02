import { localeSettings } from "nsh";

const clockOptions: Intl.DateTimeFormatOptions = {
  hour: "2-digit",
  minute: "2-digit",
};

const MINUTE_MS = 60_000;

// 将重置时间格式化为“剩余多久重置”的倒计时文案。
// resetsAt 为重置时间戳，now 为当前时间戳，单位均为毫秒。
export function formatResetCountdown(resetsAt: number, now: number): string {
  const remaining = resetsAt - now;
  if (remaining <= 0) return "已到重置时间";
  if (remaining < MINUTE_MS) return "1 分钟内重置";

  const minutes = Math.ceil(remaining / MINUTE_MS);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) {
    const rest = hours % 24;
    return `${days} 天${rest ? ` ${rest} 小时` : ""}`;
  }
  if (hours > 0) {
    const rest = minutes % 60;
    return `${hours} 小时${rest ? ` ${rest} 分钟` : ""}`;
  }
  return `${minutes} 分钟`;
}

// 将快照更新时间格式化为“多久前更新”的相对时间文案。
export function formatUsageAge(updatedAt: number, now: number): string {
  const minutes = Math.floor((now - updatedAt) / MINUTE_MS);
  if (minutes < 1) return "刚刚更新";
  if (minutes < 60) return `${minutes} 分钟前更新`;
  if (minutes < 1_440) return `${Math.floor(minutes / 60)} 小时前更新`;
  return `${Math.floor(minutes / 1_440)} 天前更新`;
}

// 按本地时区格式化为“时:分”，用于托盘提示中的更新时间。
export function formatUsageTime(timestamp: number): string {
  return new Intl.DateTimeFormat("zh-CN", {
    ...clockOptions,
    timeZone: localeSettings().timeZone,
  }).format(timestamp);
}

// 按本地时区格式化为“月日 时:分”，用于展示绝对重置时间。
export function formatResetTime(timestamp: number): string {
  return new Intl.DateTimeFormat("zh-CN", {
    ...clockOptions,
    day: "numeric",
    month: "short",
    timeZone: localeSettings().timeZone,
  }).format(timestamp);
}
