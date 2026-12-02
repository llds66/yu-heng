import { View } from "nsh";
import type { MeterProps } from "./UsageMeter";

// 分段状态条的段数及每段对应的百分比。
const SEGMENTS = Array.from({ length: 10 }, (_, index) => index);
const SEGMENT_PERCENT = 100 / SEGMENTS.length;

// 展示分段额度状态条；紧凑尺寸仅调整高度，宽度由容器分配。
export function SegmentedMeter(props: MeterProps & { size?: "default" | "small" }) {
  const indicatorClass = () => props.lowQuota
    ? "h-full rounded-full bg-muted-foreground"
    : "h-full rounded-full bg-primary";

  return (
    <View
      class={props.size === "small" ? "h-[3px] min-w-0 flex-1 flex-row gap-0.5" : "h-[7px] min-w-0 flex-1 flex-row gap-0.5"}
      accessible
      role="progressbar"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityValue={props.value === undefined ? undefined : { min: 0, max: 100, now: props.value }}
      testID="usage-meter-segmented"
    >
      {SEGMENTS.map((index) => (
        <View class="h-full min-w-0 flex-1 overflow-hidden rounded-full bg-muted" testID={`usage-segment-${index}`}>
          <View
            class={indicatorClass()}
            style={{ width: `${segmentFill(props.value ?? 0, index)}%` }}
            testID="usage-segment-fill"
          />
        </View>
      ))}
    </View>
  );
}

// 计算指定分段应填充的百分比，使进度在分段之间平滑过渡。
function segmentFill(value: number, index: number) {
  return Math.max(0, Math.min(100, 100 * (value / SEGMENT_PERCENT - index)));
}
