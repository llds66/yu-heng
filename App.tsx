import { appInfo, cleanup, effect, mount, platform, setColorScheme, untracked, wakeCount } from "nsh";
import { Application, Window } from "nsh/desktop";
import { AlertDialog } from "nsh/base";
import { UsagePopover } from "./src/components/UsagePopover";
import { codexProvider } from "./src/providers/codex";
import { createTray, POPOVER_SIZE } from "./src/services/tray";
import { createUsageService } from "./src/services/usage";
import { createUpdaterService } from "./src/services/updater";
import { createSettingsStore } from "./src/stores/settings";
import { useUsageTransitions } from "./src/composables/useUsageTransitions";

// 应用根组件：初始化额度服务、托盘与展示样式，并渲染额度浮窗。
function App() {
  const usage = createUsageService(codexProvider);
  const usageTransitions = useUsageTransitions(() => usage.state().data);
  const tray = createTray(usage.state, usage.refresh, usageTransitions.prepareEntrance);
  const settings = createSettingsStore();
  const updater = createUpdaterService({
    isAutoUpdateEnabled: () => settings.autoUpdate() && !settings.autoUpdateBusy(),
    isSupported: () => platform.os === "windows" && !appInfo().development,
  });
  let confirmingUpdate = false;

  // 安装前由用户确认；防止快速点击重复打开确认框。
  async function confirmUpdate() {
    if (confirmingUpdate || !updater.state().downloaded) return;
    confirmingUpdate = true;
    try {
      const result = await AlertDialog.show({
        title: "安装更新并重启？",
        actions: [
          { id: "cancel", label: "取消", role: "cancel" },
          { id: "install", label: "安装并重启" },
        ],
      });
      if (result.action === "install") await updater.install();
    } catch (error) {
      console.error("打开更新确认失败", error);
    } finally {
      confirmingUpdate = false;
    }
  }

  // 应用已保存的外观偏好；系统模式由 NSH 跟随系统变化。
  effect(() => setColorScheme(settings.appearance()));

  // Windows 托盘常驻：退出时停止额度服务，系统唤醒时按需补拉额度。
  if (platform.os === "windows") {
    // 等待持久化偏好加载，开发运行不触发更新检查。
    if (!appInfo().development) void settings.ready.then(() => updater.check(true));
    const stopQuit = Application.on("quit", usage.stop);
    const stopUpdater = Application.on("quit", updater.stop);
    cleanup(() => {
      stopQuit();
      stopUpdater();
      usage.stop();
      updater.stop();
    });
    effect(() => {
      wakeCount();
      untracked(usage.refreshIfDue);
    });
  }

  return (
    <Window
      id="usage"
      title="Codex"
      kind="popup"
      open={tray.open()}
      defaultSize={POPOVER_SIZE}
      defaultPosition={tray.position()}
      frame="none"
      taskbar={false}
      shadow={false}
      transparent
      focusable
      activate
      closeOnBlur={false}
      closeOnEscape={false}
      closeOnPress={false}
      onClosePress={tray.hide}
      onFocusChange={tray.onFocusChange}
      ref={(window) => tray.attach(window)}
    >
      <UsagePopover
        state={usage.state()}
        usageTransitions={usageTransitions}
        usageStyle={settings.usageStyle()}
        accountBlurred={settings.accountBlurred()}
        appearance={settings.appearance()}
        autoUpdate={settings.autoUpdate()}
        autoUpdateBusy={settings.autoUpdateBusy()}
        autoUpdateError={settings.autoUpdateError()}
        updaterState={updater.state()}
        onUsageStyleChange={settings.setUsageStyle}
        onAccountBlurredChange={settings.setAccountBlurred}
        onAppearanceChange={settings.setAppearance}
        onAutoUpdateChange={settings.setAutoUpdate}
        onCheckUpdate={() => updater.check()}
        onDownloadUpdate={updater.download}
        onInstallUpdate={confirmUpdate}
        onRefresh={usage.refresh}
        onHide={tray.hide}
      />
    </Window>
  );
}

mount(App);
