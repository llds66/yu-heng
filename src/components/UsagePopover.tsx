import { cleanup, effect, keymap, signal, untracked, View } from "nsh";
import { currentWindow } from "nsh/desktop";
import { SettingsPage } from "../pages/settings/SettingsPage";
import { UsagePage } from "../pages/usage/UsagePage";
import type { UsageStyle } from "../core/types";
import type { UsageState } from "../stores/usage";
import type { Accessor } from "nsh";
import type { UsageTrail } from "../composables/useUsageTransitions";
import type { Appearance } from "../stores/settings";
import type { UpdaterState } from "../services/updater";

// 额度浮窗属性：接收额度状态、展示样式与交互回调。
interface UsagePopoverProps {
  state: UsageState;
  usageTransitions: { values: Record<"five-hour" | "weekly" | "thirty-day", Accessor<number>>; trails: Record<"five-hour" | "weekly" | "thirty-day", Accessor<UsageTrail | null>>; setVisible: (visible: boolean) => void };
  usageStyle: UsageStyle;
  accountBlurred: boolean;
  appearance: Appearance;
  autoUpdate: boolean;
  autoUpdateBusy: boolean;
  autoUpdateError: boolean;
  updaterState: UpdaterState;
  onUsageStyleChange: (style: UsageStyle) => void;
  onAccountBlurredChange: (blurred: boolean) => void;
  onAppearanceChange: (appearance: Appearance) => void;
  onAutoUpdateChange: (enabled: boolean) => void;
  onCheckUpdate: () => Promise<void>;
  onDownloadUpdate: () => Promise<void>;
  onInstallUpdate: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onHide: () => void;
}

// 浮窗容器：管理公共外框、页面切换和可见时的计时。
export function UsagePopover(props: UsagePopoverProps) {
  const window = currentWindow();
  const now = signal(Date.now());
  const settingsOpen = signal(false);

  // 根据窗口和页面状态显式控制图表入场，不订阅额度或主题变化。
  effect(() => {
    const visible = !!window.state()?.visible && !settingsOpen();
    untracked(() => props.usageTransitions.setVisible(visible));
  });
  cleanup(() => props.usageTransitions.setVisible(false));

  // Esc 键触发隐藏浮窗。
  keymap.bind("escape", () => props.onHide());
  // 浮窗可见时每 30 秒刷新当前时间，用于更新倒计时与相对更新时间文案。
  effect(() => {
    if (!window.state()?.visible) {
      settingsOpen.set(false);
      return;
    }
    now.set(Date.now());
    const timer = setInterval(() => now.set(Date.now()), 30_000);
    return () => clearInterval(timer);
  });

  // 保存选中的额度样式并返回首页。
  function selectUsageStyle(style: UsageStyle) {
    props.onUsageStyleChange(style);
    settingsOpen.set(false);
  }

  return (
    // 每周额度行末尾和浮窗外框各占 1px，补足对应的 10px 间距。
    <View
      class="flex-1 gap-[9px] overflow-hidden rounded-(--radius) border border-border bg-popover px-4 pt-4 pb-[9px]"
      testID="usage-popover"
    >
      {settingsOpen() ? (
        <SettingsPage
          usageStyle={props.usageStyle}
          account={props.state.data}
          accountBlurred={props.accountBlurred}
          appearance={props.appearance}
          autoUpdate={props.autoUpdate}
          autoUpdateBusy={props.autoUpdateBusy}
          autoUpdateError={props.autoUpdateError}
          updaterState={props.updaterState}
          onAppearanceChange={props.onAppearanceChange}
          onUsageStyleChange={selectUsageStyle}
          onAccountBlurredChange={props.onAccountBlurredChange}
          onAutoUpdateChange={props.onAutoUpdateChange}
          onCheckUpdate={props.onCheckUpdate}
          onDownloadUpdate={props.onDownloadUpdate}
          onInstallUpdate={props.onInstallUpdate}
          onBack={() => settingsOpen.set(false)}
        />
      ) : (
        <UsagePage
          state={props.state}
          usageTransitions={props.usageTransitions.values}
          usageTrails={props.usageTransitions.trails}
          breathingEnabled={!!window.state()?.visible}
          usageStyle={props.usageStyle}
          now={now()}
          onRefresh={props.onRefresh}
          onOpenSettings={() => settingsOpen.set(true)}
        />
      )}
    </View>
  );
}
