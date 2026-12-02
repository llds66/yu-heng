import { appInfo, cleanup, platform, signal } from "nsh";
import { Application } from "nsh/desktop";

// 跨页面等待尚未完成的系统写入，避免重新进入时读取到旧状态。
let pendingChange: Promise<void> | undefined;

// 设置页的系统开机自启状态；开发构建不读取或修改实际启动项。
export function useLaunchAtLogin() {
  const available = platform.os === "windows" && !appInfo().development;
  const enabled = signal(false);
  const busy = signal(available);
  const ready = signal(false);
  let active = true;

  // 页面卸载后不再更新其状态。
  cleanup(() => { active = false; });

  // 等待前一页面的写入结束，再读取系统当前状态。
  async function load() {
    try {
      if (pendingChange) await pendingChange;
      if (!active) return;
      const current = await Application.launchAtLogin();
      if (active) {
        enabled.set(current);
        ready.set(true);
      }
    } catch (error) {
      console.error("读取开机自启状态失败", error);
    } finally {
      if (active) busy.set(false);
    }
  }

  // 接受用户操作，成功后重新读取系统状态；失败时保留原值。
  function setEnabled(value: boolean) {
    if (!active || !available || !ready() || busy() || pendingChange) return;
    busy.set(true);
    const task = (async () => {
      try {
        await Application.setLaunchAtLogin(value);
        const current = await Application.launchAtLogin();
        if (active) enabled.set(current);
      } catch (error) {
        console.error("修改开机自启状态失败", error);
      } finally {
        if (active) busy.set(false);
      }
    })();
    pendingChange = task;
    void task.then(() => { if (pendingChange === task) pendingChange = undefined; });
  }

  if (available) void load();
  return { enabled, disabled: () => !available || !ready() || busy(), setEnabled };
}
