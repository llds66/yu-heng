import { Canvas, colorScheme, Text, View } from "nsh";
import type { MeterProps } from "./UsageMeter";

// 环形计量条接收公共计量数据与已格式化的中心文案。
interface CircularMeterProps extends MeterProps {
  displayValue: string;
  size?: "default" | "small";
}

// 绘制额度圆环，进度方向与其他计量条一致，表示剩余额度。
export function CircularMeter(props: CircularMeterProps) {
  const small = () => props.size === "small";

  return (
    <View
      class={small() ? "size-8 items-center justify-center" : "size-16 items-center justify-center"}
      accessible
      role="progressbar"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityValue={props.value === undefined ? undefined : { min: 0, max: 100, now: props.value }}
      testID="usage-meter-circular"
    >
      <Canvas
        class={small() ? "absolute size-8" : "absolute size-16"}
        draw={(cx) => {
          const dark = colorScheme() === "dark";
          const center = small() ? 16 : 32;
          const radius = small() ? 14.5 : 29;
          cx.lineWidth = small() ? 2 : 4;
          cx.lineCap = "round";
          cx.strokeStyle = dark ? "#333333" : "#ededed";
          cx.beginPath();
          cx.arc(center, center, radius, 0, Math.PI * 2);
          cx.stroke();
          if (props.value !== undefined && props.value > 0) {
            cx.strokeStyle = props.lowQuota ? (dark ? "#a3a3a3" : "#666666") : (dark ? "#fafafa" : "#171717");
            cx.beginPath();
            cx.arc(center, center, radius, -Math.PI / 2, -Math.PI / 2 + props.value * Math.PI * 2 / 100);
            cx.stroke();
          }
        }}
      />
      <Text class={small() ? "text-[10px] leading-3 font-semibold tabular-nums text-popover-foreground" : "text-sm leading-5 font-semibold tabular-nums text-popover-foreground"} classList={{ "text-muted-foreground": props.value === undefined }}>
        {props.displayValue}
      </Text>
    </View>
  );
}
