import { computed, Text, View } from "nsh";
import { Tooltip } from "nsh/base";
import type { UsageStyle, UsageWindow } from "../../core/types";
import type { UsageTrail } from "../../composables/useUsageTransitions";
import { formatResetCountdown, formatResetTime } from "../../utils/time";
import { UsageMeter } from "./meters/UsageMeter";
import { CircularMeter } from "./meters/CircularMeter";
import { GaugeMeter } from "./meters/GaugeMeter";

// 剩余百分比低于该阈值时视为余量偏低，使用弱化配色。
const LOW_QUOTA_PERCENT = 20;

// 单个额度窗口展示属性：周期标签、无障碍标签、样式、窗口数据与当前时间。
interface UsageProgressProps {
  label: string;
  accessibilityLabel: string;
  usageStyle: UsageStyle;
  usage?: UsageWindow;
  animatedValue: number;
  trail?: UsageTrail | null;
  breathingEnabled?: boolean;
  now: number;
}

// 单个额度窗口：展示进度、剩余百分比与重置倒计时。
export function UsageProgress(props: UsageProgressProps) {
  const remaining = () => {
    const value = props.usage?.remainingPercent;
    return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100 ? props.animatedValue : undefined;
  };
  // 使用图形当前值格式化数字，确保两者同步。
  const displayValue = () => {
    const value = remaining();
    return value === undefined ? "—" : `${Math.round(value)}%`;
  };
  // 判断剩余额度是否偏低，用于切换配色与无障碍提示。
  const lowQuota = () => {
    const value = props.usage?.remainingPercent;
    return value !== undefined && value <= LOW_QUOTA_PERCENT;
  };
  // 计算重置倒计时与绝对时间提示文案。
  const reset = computed(() => {
    const at = props.usage?.resetsAt;
    return at == null ? null : {
      countdown: formatResetCountdown(at, props.now),
      absolute: `重置时间：${formatResetTime(at)}`,
    };
  });

  return (
    <>
      {props.usageStyle === "circular" || props.usageStyle === "gauge" ? (
      <View class="min-w-0 flex-1 items-center gap-1" testID={`usage-window-${props.label}`}>
        <Text class="text-sm leading-4 font-medium text-popover-foreground">{props.label}</Text>
        {props.usageStyle === "gauge" ? <GaugeMeter
          value={remaining()}
          lowQuota={lowQuota()}
          accessibilityLabel={lowQuota() ? `${props.accessibilityLabel}，余量低` : props.accessibilityLabel}
          displayValue={displayValue()}
        /> : <CircularMeter
          value={remaining()}
          lowQuota={lowQuota()}
          accessibilityLabel={lowQuota() ? `${props.accessibilityLabel}，余量低` : props.accessibilityLabel}
          displayValue={displayValue()}
        />}
        {props.usage ? (
          <Text
            class="w-full truncate text-center text-xs leading-4 text-muted-foreground"
            accessibilityLabel={reset()?.absolute}
            tooltip={reset() ? <Tooltip class="rounded-md bg-primary px-2 py-1">
              <Text class="text-xs text-primary-foreground">{reset()?.absolute}</Text>
            </Tooltip> : undefined}
          >
            {reset()?.countdown ?? "重置时间未知"}
          </Text>
        ) : null}
      </View>
      ) : (
    <View class="min-h-[52px] justify-end gap-2 pb-px" testID={`usage-window-${props.label}`}>
      <View class="flex-row items-center gap-2">
        <UsageMeter
          usageStyle={props.usageStyle}
          value={remaining()}
          trail={props.trail}
          breathingEnabled={props.breathingEnabled}
          lowQuota={lowQuota()}
          accessibilityLabel={lowQuota() ? `${props.accessibilityLabel}，余量低` : props.accessibilityLabel}
        />
        <Text
          class="w-12 shrink-0 whitespace-nowrap text-right text-sm leading-5 font-semibold tabular-nums text-popover-foreground"
          classList={{ "text-muted-foreground": remaining() === undefined }}
        >
          {displayValue()}
        </Text>
      </View>
      <View class="flex-row items-center gap-2">
        <Text class="shrink-0 text-sm leading-4 font-medium text-popover-foreground">{props.label}</Text>
        {props.usage ? (
          <Text
            class="min-w-0 flex-1 truncate text-right text-xs leading-4 text-muted-foreground"
            accessibilityLabel={reset()?.absolute}
            tooltip={reset() ? <Tooltip class="rounded-md bg-primary px-2 py-1">
              <Text class="text-xs text-primary-foreground">{reset()?.absolute}</Text>
            </Tooltip> : undefined}
          >
            {reset()?.countdown ?? "重置时间未知"}
          </Text>
        ) : null}
      </View>
    </View>
      )}
    </>
  );
}
