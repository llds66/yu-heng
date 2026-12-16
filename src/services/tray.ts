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
import { createPopoverVisibility } from "./popover-visibility";

// 浮窗默认尺寸（宽 280，高 180）。
export const POPOVER_SIZE: Size = { width: 280, height: 180 };

// 创建托盘交互：管理浮窗的显示状态、位置与失焦隐藏。
export function createTray(usage: Accessor<UsageState>, refresh: () => Promise<void>, prepareEntrance: () => void) {
  const open = signal(false);
  const position = signal<Point>();
  let popover: WindowRef | undefined;
  const visibility = createPopoverVisibility();

  // 隐藏浮窗并重置显示状态。
  function hide() {
    visibility.hide();
    popover?.hide();
  }

  // 显示浮窗后异步刷新额度，复用服务的并发与限流处理。
  function display(bounds: Bounds | null) {
    prepareEntrance();
    const origin = positionPopover(bounds, displays(), POPOVER_SIZE);
    if (popover) {
      if (origin) popover.setBounds({ origin });
      popover.focus();
    } else {
      position.set(origin);
      open.set(true);
    }
    void refresh();
  }

  // 显示尚未显示的浮窗。
  function show(bounds: Bounds | null) {
    if (visibility.isShown()) return;
    visibility.show();
    display(bounds);
  }

  // 绑定浮窗引用；首次显示时主动请求焦点，否则保持隐藏。
  function attach(ref: WindowRef) {
    popover = ref;
    if (visibility.isShown()) {
      popover.focus();
    } else hide();
  }

  // 焦点变化处理：失焦时立即隐藏浮窗。
  function onFocusChange({ focused }: { focused: boolean }) {
    if (!focused && visibility.blur()) popover?.hide();
  }

  if (platform.os === "windows") {
    // 注册托盘图标、提示与菜单，并随额度状态更新。
    let active = true;
    const removeTray = () => {
      if (!active) return;
      active = false;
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
          if (visibility.toggle()) {
            display(bounds);
          } else {
            popover?.hide();
          }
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
