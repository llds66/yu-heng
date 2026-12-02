import { cleanup, effect, mount, platform, setColorScheme, untracked, wakeCount } from "nsh";
import { Application, Window } from "nsh/desktop";
import { UsagePopover } from "./src/components/UsagePopover";
import { codexProvider } from "./src/providers/codex";
import { createTray, POPOVER_SIZE } from "./src/services/tray";
import { createUsageService } from "./src/services/usage";
import { createSettingsStore } from "./src/stores/settings";

// 应用根组件：初始化额度服务、托盘与展示样式，并渲染额度浮窗。
function App() {
  const usage = createUsageService(codexProvider);
  const tray = createTray(usage.state, usage.refresh);
  const settings = createSettingsStore();

  // 应用已保存的外观偏好；系统模式由 NSH 跟随系统变化。
  effect(() => setColorScheme(settings.appearance()));

  // Windows 托盘常驻：退出时停止额度服务，系统唤醒时按需补拉额度。
  if (platform.os === "windows") {
    const stopQuit = Application.on("quit", usage.stop);
    cleanup(() => {
      stopQuit();
      usage.stop();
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
        usageStyle={settings.usageStyle()}
        accountBlurred={settings.accountBlurred()}
        appearance={settings.appearance()}
        onUsageStyleChange={settings.setUsageStyle}
        onAccountBlurredChange={settings.setAccountBlurred}
        onAppearanceChange={settings.setAppearance}
        onRefresh={usage.refresh}
        onHide={tray.hide}
      />
    </Window>
  );
}

mount(App);
