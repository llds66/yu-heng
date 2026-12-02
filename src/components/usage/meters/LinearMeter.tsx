import { Progress } from "nsh/base";
import type { MeterProps } from "./UsageMeter";

// 展示线性额度进度条。
export function LinearMeter(props: MeterProps) {
  const indicatorClass = () => props.lowQuota
    ? "h-full rounded-full bg-muted-foreground"
    : "h-full rounded-full bg-primary";

  return (
    <Progress
      class="min-w-0 flex-1"
      value={props.value}
      indeterminate={props.value === undefined}
      accessibilityLabel={props.accessibilityLabel}
      trackClass="h-[7px] overflow-hidden rounded-full bg-muted"
      indicatorClass={indicatorClass()}
      indicatorStyle={props.value === undefined ? { width: 0 } : undefined}
      testID="usage-meter-linear"
    />
  );
}
