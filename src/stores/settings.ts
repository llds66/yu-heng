import { signal } from "nsh";
import type { UsageStyle } from "../core/types";
import { createPersistence } from "./persistence";
import type { Persistence } from "./persistence";

// 应用设置统一存储键：整体以一个 JSON 对象保存。
const SETTINGS_KEY = "app.settings";
// 设置结构版本，便于未来演进；当前阶段不兼容旧数据。
const SETTINGS_VERSION = 1;

// 外观偏好：固定浅色、固定深色或跟随系统。
export type Appearance = "light" | "dark" | "system";

// 应用设置：仅包含普通用户偏好，不含任何敏感凭证。
export interface AppSettings {
  usageStyle: UsageStyle;
  accountBlurred: boolean;
  appearance: Appearance;
}

// 默认设置：首次启动或数据非法时使用。
export const DEFAULT_SETTINGS: Readonly<AppSettings> = {
  usageStyle: "linear",
  accountBlurred: false,
  appearance: "system",
};

// 落盘结构：在设置值之外附带版本号。
interface StoredSettings extends AppSettings {
  version: number;
}

// 判断取值是否为合法的额度展示样式。
function isUsageStyle(value: unknown): value is UsageStyle {
  return value === "linear" || value === "segmented" || value === "circular" || value === "gauge";
}

// 判断外观偏好是否受支持。
function isAppearance(value: unknown): value is Appearance {
  return value === "light" || value === "dark" || value === "system";
}

// 校验并规整存储数据：非法或缺失字段回退到默认值。
export function normalizeSettings(raw: unknown): AppSettings {
  const record = raw !== null && typeof raw === "object" && !Array.isArray(raw)
    ? raw as Record<string, unknown>
    : {};
  return {
    usageStyle: isUsageStyle(record.usageStyle) ? record.usageStyle : DEFAULT_SETTINGS.usageStyle,
    accountBlurred: typeof record.accountBlurred === "boolean"
      ? record.accountBlurred
      : DEFAULT_SETTINGS.accountBlurred,
    appearance: isAppearance(record.appearance) ? record.appearance : DEFAULT_SETTINGS.appearance,
  };
}

// 管理应用设置：启动读取、修改即保存，并处理异步初始化竞态。
export function createSettingsStore(persistence: Persistence = createPersistence()) {
  const state = signal<AppSettings>({ ...DEFAULT_SETTINGS });
  // 记录初始化期间被用户修改过的字段，避免异步读取覆盖新值。
  const dirtyFields = new Set<keyof AppSettings>();

  // 启动时异步读取并校验设置；读取失败或数据非法时保持默认值。
  void persistence.read<StoredSettings>(SETTINGS_KEY).then((saved) => {
    if (saved === undefined) return;
    const normalized = normalizeSettings(saved);
    state.update((current) => ({
      usageStyle: dirtyFields.has("usageStyle") ? current.usageStyle : normalized.usageStyle,
      accountBlurred: dirtyFields.has("accountBlurred") ? current.accountBlurred : normalized.accountBlurred,
      appearance: dirtyFields.has("appearance") ? current.appearance : normalized.appearance,
    }));
    // 初始化期间若已写入过临时值，这里用合并结果纠正落盘数据。
    if (dirtyFields.size > 0) persist();
  });

  // 将当前完整设置写回存储。
  function persist() {
    void persistence.write(SETTINGS_KEY, { version: SETTINGS_VERSION, ...state() });
  }

  // 修改额度展示样式并立即保存。
  function setUsageStyle(value: UsageStyle) {
    if (!isUsageStyle(value)) return;
    dirtyFields.add("usageStyle");
    state.update((previous) => ({ ...previous, usageStyle: value }));
    persist();
  }

  // 修改账号模糊偏好并立即保存。
  function setAccountBlurred(value: boolean) {
    dirtyFields.add("accountBlurred");
    state.update((previous) => ({ ...previous, accountBlurred: value }));
    persist();
  }

  // 修改外观偏好并立即保存。
  function setAppearance(value: Appearance) {
    if (!isAppearance(value)) return;
    dirtyFields.add("appearance");
    state.update((previous) => ({ ...previous, appearance: value }));
    persist();
  }

  return {
    state,
    usageStyle: () => state().usageStyle,
    accountBlurred: () => state().accountBlurred,
    appearance: () => state().appearance,
    setUsageStyle,
    setAccountBlurred,
    setAppearance,
  };
}
