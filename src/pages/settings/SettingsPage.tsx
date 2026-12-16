import { appInfo, computed, Image, Scroll, Text, token, View } from "nsh";
import { Button, Link, Switch, Tooltip } from "nsh/base";
import type { UsageSnapshot, UsageStyle } from "../../core/types";
import type { Appearance } from "../../stores/settings";
import type { UpdaterState } from "../../services/updater";
import arrowLeft from "../../components/icons/arrow-left.svg";
import sun from "../../components/icons/sun.svg";
import moon from "../../components/icons/moon.svg";
import monitor from "../../components/icons/monitor.svg";
import eye from "../../components/icons/eye.svg";
import eyeOff from "../../components/icons/eye-off.svg";
import { PopoverIconButton } from "../../components/ui/PopoverIconButton";
import { UsageStyleCard } from "./components/UsageStyleCard";
import { AccountEmail } from "./components/AccountEmail";
import { useLaunchAtLogin } from "../../composables/useLaunchAtLogin";

// 可选的额度展示样式列表。
const USAGE_STYLES: ReadonlyArray<{ id: UsageStyle; title: string }> = [
  { id: "linear", title: "线性进度条" },
  { id: "segmented", title: "分段状态条" },
  { id: "circular", title: "环形进度" },
  { id: "gauge", title: "刻度仪表" },
];

// 外观选项的图标和无障碍文案。
const APPEARANCES = [
  { id: "light", title: "浅色", icon: sun },
  { id: "dark", title: "深色", icon: moon },
  { id: "system", title: "跟随系统", icon: monitor },
] as const;

// 项目的 GitHub 地址。
const PROJECT_URL = "https://github.com/llds66/yu-heng";

// 设置页属性：当前样式、切换回调与返回回调。
interface SettingsPageProps {
  usageStyle: UsageStyle;
  account: UsageSnapshot | null;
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
  onBack: () => void;
}

// 设置页：管理外观、账号和应用设置。
export function SettingsPage(props: SettingsPageProps) {
  const launchAtLogin = useLaunchAtLogin();
  const version = appInfo().version;
  // 将订阅计划标识转换为展示文案。
  const plan = computed(() => {
    const value = props.account?.plan;
    return value === "free" ? "免费版" : value?.replace(/[_-]+/g, " ")
      .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  });

  // 更新操作进行中不允许发起其他操作。
  function updateBusy() {
    return props.updaterState.status === "checking" || props.updaterState.status === "downloading" || props.updaterState.status === "installing";
  }

  // 把进度及当前状态转换为简洁的设置行文案。
  function updateLabel() {
    const { status, update, progress, error } = props.updaterState;
    if (status === "checking") return "正在检查…";
    if (status === "downloading") {
      if (progress?.total && progress.total > 0) return `正在下载 ${Math.min(100, Math.max(0, Math.floor(progress.received / progress.total * 100)))}%`;
      return "正在下载…";
    }
    if (status === "installing") return "正在安装…";
    if (status === "current") return "已是最新版本";
    if (status === "unavailable") return "当前环境无法检查更新";
    if (status === "error") return error === "download" ? "下载失败" : error === "install" ? "安装失败" : "检查失败";
    if (status === "downloaded") return `v${update?.version} 已下载`;
    if (status === "available") return `发现新版本 v${update?.version}`;
    return "更新";
  }

  // 根据失败阶段重新执行相应操作；安装重试仍需用户确认。
  function retryUpdate() {
    if (props.updaterState.error === "download") void props.onDownloadUpdate();
    else if (props.updaterState.error === "install") void props.onInstallUpdate();
    else void props.onCheckUpdate();
  }
  return (
    <View class="flex-1 gap-2" testID="settings-page">
      <View class="h-5 flex-row items-center gap-2">
        <PopoverIconButton src={arrowLeft} label="返回" onPress={props.onBack} />
        <Text class="flex-1 text-center text-sm font-semibold text-popover-foreground" role="header">设置</Text>
        <View class="size-4 shrink-0" accessible={false} />
      </View>
      <Scroll
        class="min-h-0 flex-1"
        scrollbar={{ mode: "scrolling", vertical: { class: "absolute inset-y-0 right-0 w-1", thumbClass: "rounded-full bg-muted-foreground/30" } }}
        testID="settings-scroll"
      >
        <View class="gap-2 pr-3">
          <View class="h-5 flex-row items-center justify-between">
            <Text class="text-xs font-medium text-muted-foreground">外观</Text>
            <View class="flex-row gap-1">
              {APPEARANCES.map((option) => (
                <Button
                  class="size-5 items-center justify-center rounded-md hover:bg-accent/60 active:opacity-70 selected:bg-accent focus-visible:outline focus-visible:outline-ring"
                  selected={props.appearance === option.id}
                  accessibilityLabel={option.title}
                  tooltip={<Tooltip class="rounded-md bg-primary px-2 py-1"><Text class="text-xs text-primary-foreground">{option.title}</Text></Tooltip>}
                  onPress={() => props.onAppearanceChange(option.id)}
                  testID={`appearance-${option.id}`}
                >
                  <Image src={option.icon} class="size-3" style={{ tintColor: token("popover-foreground") }} accessible={false} />
                </Button>
              ))}
            </View>
          </View>
          <View class="gap-1.5">
            <Text class="text-xs font-medium text-muted-foreground">样式</Text>
            <View class="gap-2">
              {[USAGE_STYLES.slice(0, 2), USAGE_STYLES.slice(2, 4)].map((row) => (
                <View class="flex-row gap-2">
                  {row.map((option) => (
                    <UsageStyleCard
                      usageStyle={option.id}
                      title={option.title}
                      selected={props.usageStyle === option.id}
                      onSelect={() => props.onUsageStyleChange(option.id)}
                    />
                  ))}
                </View>
              ))}
            </View>
          </View>
          <View class="h-6 flex-row items-center gap-2" testID="settings-account">
            <Text class="shrink-0 text-xs font-medium text-muted-foreground">账号</Text>
            <View class="min-w-0 flex-1 flex-row items-center justify-end gap-2">
              <View class="min-w-0 shrink flex-row items-center justify-end gap-1" classList={{ "blur-[3px]": props.accountBlurred && !!(props.account?.email || plan()) }} accessibilityElementsHidden={props.accountBlurred && !!(props.account?.email || plan())}>
                {props.account?.email ? <AccountEmail email={props.account.email} blurred={props.accountBlurred} /> : null}
                {plan() ? <Text class="max-w-1/2 shrink-0 truncate text-xs text-muted-foreground" testID="usage-plan">{`(${plan()})`}</Text> : null}
                {!props.account?.email && !plan() ? <Text class="text-xs text-muted-foreground">暂无账号信息</Text> : null}
              </View>
              {props.account?.email || plan() ? (
                <PopoverIconButton src={props.accountBlurred ? eye : eyeOff} label={props.accountBlurred ? "显示账号信息" : "模糊账号信息"} onPress={() => props.onAccountBlurredChange(!props.accountBlurred)} />
              ) : null}
            </View>
          </View>
          <View class="h-6 flex-row items-center justify-between">
            <Text class="text-xs font-medium text-muted-foreground">自动更新</Text>
            {props.autoUpdateError ? <Text class="text-xs text-muted-foreground" testID="auto-update-save-error">保存失败</Text> : null}
            <Switch
              checked={props.autoUpdate}
              disabled={props.autoUpdateBusy}
              onChange={({ checked }) => props.onAutoUpdateChange(checked)}
              accessibilityLabel="自动更新"
              trackClass="w-8 rounded-full bg-muted p-0.5 checked:bg-primary"
              thumbClass="size-3 rounded-full bg-popover checked:translate-x-4"
              testID="settings-auto-update"
            />
          </View>
          <View class="h-6 flex-row items-center justify-between">
            <Text class="text-xs font-medium text-muted-foreground">开机自启</Text>
            <Switch
              checked={launchAtLogin.enabled()}
              disabled={launchAtLogin.disabled()}
              onChange={({ checked }) => launchAtLogin.setEnabled(checked)}
              accessibilityLabel="开机自启"
              trackClass="w-8 rounded-full bg-muted p-0.5 checked:bg-primary"
              thumbClass="size-3 rounded-full bg-popover checked:translate-x-4"
              testID="settings-launch-at-login"
            />
          </View>
          <View class="h-5 flex-row items-center justify-between">
            <Text class="text-xs text-muted-foreground">Yuheng</Text>
            <Text class="text-xs text-muted-foreground">{version ? `v.${version}` : "—"}</Text>
          </View>
          <View class="min-h-5 flex-row items-center justify-between gap-1">
            <Text class="flex-1 text-xs font-medium text-muted-foreground" testID="update-status">{updateLabel()}</Text>
            {props.updaterState.status === "available" && props.updaterState.update?.canInstall ? (
              <Button class="rounded-sm px-1 hover:opacity-70 active:opacity-50 focus-visible:outline focus-visible:outline-ring" onPress={() => { void props.onDownloadUpdate(); }} accessibilityLabel="下载更新" testID="update-download">
                <Text class="text-xs text-popover-foreground">下载</Text>
              </Button>
            ) : props.updaterState.status === "available" && props.updaterState.update ? (
              <Link href={props.updaterState.update.url} openWith="system" class="rounded-sm px-1 hover:opacity-70 focus-visible:outline focus-visible:outline-ring" testID="update-manual-download"><Text class="text-xs text-popover-foreground">手动下载</Text></Link>
            ) : props.updaterState.status === "downloaded" ? (
              <Button class="rounded-sm px-1 hover:opacity-70 active:opacity-50 focus-visible:outline focus-visible:outline-ring" onPress={() => { void props.onInstallUpdate(); }} accessibilityLabel="安装并重启" testID="update-install">
                <Text class="text-xs text-popover-foreground">安装并重启</Text>
              </Button>
            ) : props.updaterState.status === "error" ? (
              <Button class="rounded-sm px-1 hover:opacity-70 active:opacity-50 focus-visible:outline focus-visible:outline-ring" onPress={retryUpdate} accessibilityLabel="重试更新" testID="update-retry">
                <Text class="text-xs text-popover-foreground">重试</Text>
              </Button>
            ) : (
              <Button class="rounded-sm px-1 hover:opacity-70 active:opacity-50 disabled:opacity-40 focus-visible:outline focus-visible:outline-ring" disabled={updateBusy() || props.updaterState.downloaded} onPress={() => { void props.onCheckUpdate(); }} accessibilityLabel="检查更新" testID="update-check">
                <Text class="text-xs text-popover-foreground">检查更新</Text>
              </Button>
            )}
          </View>
          <View class="h-6 flex-row items-center justify-between">
            <Text class="text-xs font-medium text-muted-foreground">相关链接</Text>
            <View class="flex-row items-center gap-4">
              <Link href={PROJECT_URL} openWith="system" class="rounded-sm hover:opacity-70 active:opacity-50 focus-visible:outline focus-visible:outline-ring" testID="link-github">
                <Text class="text-xs text-popover-foreground">GitHub</Text>
              </Link>
            </View>
          </View>
        </View>
      </Scroll>
    </View>
  );
}
