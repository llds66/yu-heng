import { appInfo, Image, Scroll, signal, Text, token, View } from "nsh";
import { Button, Link, Switch, Tooltip } from "nsh/base";
import type { UsageStyle } from "../../core/types";
import type { Appearance } from "../../stores/settings";
import arrowLeft from "../../components/icons/arrow-left.svg";
import sun from "../../components/icons/sun.svg";
import moon from "../../components/icons/moon.svg";
import monitor from "../../components/icons/monitor.svg";
import { PopoverIconButton } from "../../components/ui/PopoverIconButton";
import { UsageStyleCard } from "./components/UsageStyleCard";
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

// 相关链接暂时使用同一个项目地址。
const PROJECT_URL = "https://github.com/llds66/yun-heng";

// 设置页属性：当前样式、切换回调与返回回调。
interface SettingsPageProps {
  usageStyle: UsageStyle;
  appearance: Appearance;
  onUsageStyleChange: (style: UsageStyle) => void;
  onAppearanceChange: (appearance: Appearance) => void;
  onBack: () => void;
}

// 设置页：切换额度展示样式。
export function SettingsPage(props: SettingsPageProps) {
  // 自动更新仍为页面内的静态演示。
  const autoUpdate = signal(true);
  const launchAtLogin = useLaunchAtLogin();
  const version = appInfo().version;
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
          <View class="h-6 flex-row items-center justify-between">
            <Text class="text-xs font-medium text-muted-foreground">自动更新</Text>
            <Switch
              checked={autoUpdate()}
              onChange={({ checked }) => autoUpdate.set(checked)}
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
          <View class="h-6 flex-row items-center justify-between">
            <Text class="text-xs font-medium text-muted-foreground">相关链接</Text>
            <View class="flex-row items-center gap-4">
              <Link href={PROJECT_URL} openWith="system" class="rounded-sm hover:opacity-70 active:opacity-50 focus-visible:outline focus-visible:outline-ring" testID="link-github">
                <Text class="text-xs text-popover-foreground">GitHub</Text>
              </Link>
              <Link href={PROJECT_URL} openWith="system" class="rounded-sm hover:opacity-70 active:opacity-50 focus-visible:outline focus-visible:outline-ring" testID="link-website">
                <Text class="text-xs text-popover-foreground">官网</Text>
              </Link>
            </View>
          </View>
        </View>
      </Scroll>
    </View>
  );
}
