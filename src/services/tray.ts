import { cleanup, effect, platform, signal } from "nsh";
import type { Accessor, Bounds, Point, Size } from "nsh";
import { Application, displays, Tray } from "nsh/desktop";
import type { WindowRef } from "nsh/desktop";
import type { UsageState } from "../stores/usage";
import { positionPopover } from "../utils/popover-position";
import { formatUsageTime } from "../utils/time";
import { trayIcon, trayTooltip } from "../utils/tray-icon";
import type { TrayLevels } from "../utils/tray-icon";
import { getUsageWindows } from "../utils/usage-windows";

// 浮窗默认尺寸（宽 280，高 220）。
export const POPOVER_SIZE: Size = { width: 280, height: 220 };

// 创建托盘交互：管理浮窗的显示状态、位置与失焦隐藏。
export function createTray(usage: Accessor<UsageState>, refresh: () => Promise<void>) {
  const open = signal(false);
  const position = signal<Point>();
  let popover: WindowRef | undefined;
  let shown = false;
  let blurTimer: ReturnType<typeof setTimeout> | undefined;

  // 取消待执行的失焦隐藏定时器。
  function cancelBlur() {
    clearTimeout(blurTimer);
    blurTimer = undefined;
  }

  // 隐藏浮窗并重置显示状态。
  function hide() {
    cancelBlur();
    shown = false;
    popover?.hide();
  }

  // 显示浮窗：复用已创建窗口或首次创建，并贴近托盘图标定位。
  function show(bounds: Bounds | null) {
    if (shown) return;
    shown = true;
    const origin = positionPopover(bounds, displays(), POPOVER_SIZE);
    if (popover) {
      if (origin) popover.setBounds({ origin });
      popover.focus();
    } else {
      position.set(origin);
      open.set(true);
    }
  }

  // 绑定浮窗引用；未处于显示状态时保持隐藏。
  function attach(ref: WindowRef) {
    popover = ref;
    if (!shown) hide();
  }

  // 焦点变化处理：失焦时延迟隐藏，兼顾点击托盘时的显示/隐藏切换。
  function onFocusChange({ focused }: { focused: boolean }) {
    cancelBlur();
    // 点击托盘时可能先失焦，给同一次点击留出触发切换的时间。
    if (!focused && shown) blurTimer = setTimeout(hide, 150);
  }

  if (platform.os === "windows") {
    // 注册托盘图标、提示与菜单，并随额度状态更新。
    let active = true;
    const removeTray = () => {
      if (!active) return;
      active = false;
      cancelBlur();
      Tray.set(null);
    };

    effect(() => {
      if (!active) return;
      const { data, status, error } = usage();
      const { session, weekly } = getUsageWindows(data);
      const levels: TrayLevels = [session?.remainingPercent ?? null, weekly?.remainingPercent ?? null];
      const updated = data ? `更新于 ${formatUsageTime(data.updatedAt)}` : "";
      const note = error ?? (status === "loading" ? "正在刷新…" : updated);
      Tray.set({
        icon: trayIcon(levels),
        tooltip: note ? `${trayTooltip(levels)}\n${note}` : trayTooltip(levels),
        onClick: ({ bounds }) => {
          if (shown) hide();
          else show(bounds);
        },
        menu: [
          { label: "刷新", disabled: status === "loading", onSelect: () => { void refresh(); } },
          { role: "quit", label: "退出" },
        ],
      });
    });

    const stopQuit = Application.on("quit", removeTray);
    const stopReopen = Application.on("reopen", () => show(null));
    cleanup(() => {
      stopQuit();
      stopReopen();
      removeTray();
    });
  }

  return { open, position, hide, attach, onFocusChange };
}
