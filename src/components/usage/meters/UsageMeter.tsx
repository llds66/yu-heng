import type { UsageStyle } from "../../../core/types";
import type { UsageTrail } from "../../../composables/useUsageTransitions";
import { LinearMeter } from "./LinearMeter";
import { SegmentedMeter } from "./SegmentedMeter";

// 各种计量条共享的展示数据与无障碍标签。
export interface MeterProps {
  value: number | undefined;
  lowQuota: boolean;
  accessibilityLabel: string;
}

// 额度计量组件额外接收展示样式。
interface UsageMeterProps extends MeterProps {
  usageStyle: UsageStyle;
  size?: "default" | "small";
  trail?: UsageTrail | null;
  breathingEnabled?: boolean;
}

// 按展示样式选择计量组件，未知样式回退到线性进度条。
export function UsageMeter(props: UsageMeterProps) {
  return props.usageStyle === "segmented" ? (
    <SegmentedMeter value={props.value} lowQuota={props.lowQuota} accessibilityLabel={props.accessibilityLabel} size={props.size} />
  ) : (
    <LinearMeter value={props.value} lowQuota={props.lowQuota} accessibilityLabel={props.accessibilityLabel} trail={props.trail} breathingEnabled={props.breathingEnabled} />
  );
}
