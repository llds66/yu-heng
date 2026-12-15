// Windows 点击托盘时，失焦事件可能先于托盘点击事件到达。
const TRAY_CLICK_AFTER_BLUR_MS = 300;

// 协调失焦隐藏和托盘点击，避免同一次点击把浮窗重新打开。
export function createPopoverVisibility(now: () => number = Date.now) {
  let shown = false;
  let blurredAt: number | undefined;

  return {
    // 显示浮窗并清除上一次失焦记录。
    show() {
      shown = true;
      blurredAt = undefined;
    },
    // 主动隐藏时不拦截下一次托盘点击。
    hide() {
      shown = false;
      blurredAt = undefined;
    },
    // 记录失焦隐藏的时间，供紧随其后的托盘点击判断。
    blur() {
      if (!shown) return false;
      shown = false;
      blurredAt = now();
      return true;
    },
    // 返回托盘点击后应显示还是隐藏；一次失焦只消费一个点击。
    toggle() {
      const elapsed = blurredAt === undefined ? undefined : now() - blurredAt;
      const recentlyBlurred = elapsed !== undefined && elapsed >= 0 && elapsed < TRAY_CLICK_AFTER_BLUR_MS;
      blurredAt = undefined;
      shown = !shown && !recentlyBlurred;
      return shown;
    },
    // 判断当前期望的浮窗状态。
    isShown() {
      return shown;
    },
  };
}
