// 将未知值收窄为非数组的对象，否则返回 undefined，便于安全读取字段。
export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}
