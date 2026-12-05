import { computed, Text, View } from "nsh";
import type { UsageStyle } from "../../core/types";
import type { UsageState } from "../../stores/usage";
import { formatUsageAge } from "../../utils/time";
import { getUsageWindows } from "../../utils/usage-windows";
import { UsageProgress } from "../../components/usage/UsageProgress";
import { PopoverIconButton } from "../../components/ui/PopoverIconButton";
import eye from "../../components/icons/eye.svg";
import eyeOff from "../../components/icons/eye-off.svg";
import refreshCw from "../../components/icons/refresh-cw.svg";
import settings from "../../components/icons/settings.svg";

// 额度页接收现有状态、当前时间和界面交互回调。
interface UsagePageProps {
  state: UsageState;
  usageStyle: UsageStyle;
  accountBlurred: boolean;
  now: number;
  onAccountBlurredChange: (blurred: boolean) => void;
  onRefresh: () => Promise<void>;
  onOpenSettings: () => void;
}

// 展示额度、账号信息和操作栏。
export function UsagePage(props: UsagePageProps) {
  const windows = computed(() => getUsageWindows(props.state.data));
  const loading = () => props.state.status === "loading";
  const email = () => props.state.data?.email;
  const accountAction = () => props.accountBlurred ? "显示账号信息" : "模糊账号信息";
  // 将原始订阅计划标识转换为展示文案（如 free → 免费版）。
  const plan = computed(() => {
    const value = props.state.data?.plan;
    return value === "free" ? "免费版" : value?.replace(/[_-]+/g, " ")
      .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  });
  // 底部状态文案：加载中、更新时间或暂无数据，并携带错误信息。
  const footer = computed(() => {
    const { data, status, error } = props.state;
    const hasUsage = !!data?.windows.length;
    return {
      primary: status === "loading" ? "正在刷新…"
        : data && hasUsage ? formatUsageAge(data.updatedAt, props.now) : "暂无额度数据",
      error,
    };
  });

  return (
    <>
      <View class={props.usageStyle === "circular" || props.usageStyle === "gauge" ? "flex-row gap-4" : "gap-4"}>
        {props.state.data?.plan !== "free" ? (
          <>
            <UsageProgress label="5h" accessibilityLabel="5 小时额度" usageStyle={props.usageStyle} usage={windows().session} now={props.now} />
            <UsageProgress label="7d" accessibilityLabel="每周额度" usageStyle={props.usageStyle} usage={windows().weekly} now={props.now} />
          </>
        ) : null}
        {props.state.data?.plan === "free" || windows().thirtyDay ? (
          <UsageProgress label="30d" accessibilityLabel="30 天额度" usageStyle={props.usageStyle} usage={windows().thirtyDay} now={props.now} />
        ) : null}
      </View>
      <View class="flex-1 justify-end border-t border-border pt-3" testID="usage-footer">
        {email() || plan() ? (
          <>
            <View class="flex-row items-center gap-2" testID="usage-account">
              <View
                class="min-w-0 flex-1 flex-row items-center gap-1"
                classList={{ "blur-[3px]": props.accountBlurred }}
                accessibilityElementsHidden={props.accountBlurred}
              >
                {email() ? (
                  <Text class="min-w-0 shrink truncate text-xs text-muted-foreground" testID="usage-email">
                    {email()}
                  </Text>
                ) : null}
                {plan() ? (
                  <Text class="max-w-1/2 shrink-0 truncate text-xs text-muted-foreground" testID="usage-plan">
                    {`(${plan()})`}
                  </Text>
                ) : null}
              </View>
              <PopoverIconButton
                src={props.accountBlurred ? eye : eyeOff}
                label={accountAction()}
                onPress={() => props.onAccountBlurredChange(!props.accountBlurred)}
              />
            </View>
            <View class="mt-2 mb-2.5 h-px bg-linear-to-r from-border/20 via-border to-border/20" testID="usage-account-divider" />
          </>
        ) : null}
        <View class="h-4 flex-row items-center gap-2">
          <PopoverIconButton src={settings} label="设置" onPress={props.onOpenSettings} />
          <View class="min-w-0 flex-1 flex-row items-center justify-end gap-2">
            <Text class="min-w-0 shrink truncate text-right text-xs text-muted-foreground" accessibilityLiveRegion={loading() ? "polite" : undefined}>
              {footer().primary}
            </Text>
            {footer().error ? (
              <Text class="shrink-0 text-xs font-medium text-popover-foreground" accessibilityLiveRegion="polite">{footer().error}</Text>
            ) : null}
            <PopoverIconButton
              src={refreshCw}
              label="刷新额度"
              busy={loading()}
              onPress={() => { void props.onRefresh(); }}
            />
          </View>
        </View>
      </View>
    </>
  );
}
