import { Canvas, colorScheme, Text, View } from "nsh";
import type { MeterProps } from "./UsageMeter";

const TICK_COUNT = 40;

// 将百分比映射为完整刻度数，并限制在仪表范围内。
export function gaugeTickCount(value: number | undefined): number {
  return value === undefined || !Number.isFinite(value)
    ? 0
    : Math.round(Math.max(0, Math.min(100, value)) * TICK_COUNT / 100);
}

// 绘制一个仪表的全部刻度；两个额度窗口共享此基础组件。
function GaugeTicks(props: Pick<MeterProps, "value" | "lowQuota"> & { small: boolean }) {
  return (
    <Canvas
      class={props.small ? "absolute size-8" : "absolute size-16"}
      draw={(cx) => {
        const dark = colorScheme() === "dark";
        const filled = gaugeTickCount(props.value);
        const track = dark ? "#333333" : "#ededed";
        const active = props.lowQuota ? (dark ? "#a3a3a3" : "#666666") : (dark ? "#fafafa" : "#171717");
        const scale = props.small ? 0.5 : 1;
        cx.lineWidth = 2 * scale;
        cx.lineCap = "round";
        for (let index = 0; index < TICK_COUNT; index += 1) {
          const angle = index * Math.PI * 2 / TICK_COUNT - Math.PI / 2;
          const x = Math.cos(angle);
          const y = Math.sin(angle);
          cx.strokeStyle = index < filled ? active : track;
          cx.beginPath();
          cx.moveTo((32 + x * 25) * scale, (32 + y * 25) * scale);
          cx.lineTo((32 + x * 30) * scale, (32 + y * 30) * scale);
          cx.stroke();
        }
      }}
    />
  );
}

// 展示剩余额度和对应的刻度仪表。
export function GaugeMeter(props: MeterProps & { displayValue: string; size?: "default" | "small" }) {
  return (
    <View
      class={props.size === "small" ? "size-8 items-center justify-center" : "size-16 items-center justify-center"}
      accessible
      role="progressbar"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityValue={props.value === undefined ? undefined : { min: 0, max: 100, now: props.value }}
      testID="usage-meter-gauge"
    >
      <GaugeTicks value={props.value} lowQuota={props.lowQuota} small={props.size === "small"} />
      <Text class={props.size === "small" ? "text-[10px] leading-3 font-semibold tabular-nums text-popover-foreground" : "text-sm leading-5 font-semibold tabular-nums text-popover-foreground"} classList={{ "text-muted-foreground": props.value === undefined }}>
        {props.displayValue}
      </Text>
    </View>
  );
}
