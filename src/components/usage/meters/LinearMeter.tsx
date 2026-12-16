import { Animated, colorScheme, createAnimatedValue, effect, reduceMotion, View } from "nsh";
import { Progress } from "nsh/base";
import type { UsageTrail } from "../../../composables/useUsageTransitions";
import type { MeterProps } from "./UsageMeter";

// 呼吸光晕的周期、强度、扩散范围与恢复时长。
const BREATH = { period: 3000, min: 0.2, max: 0.4, innerBlur: 6, outerBlur: 10, fadeIn: 200, frameRate: 30 } as const;

// 展示线性额度进度条。
export function LinearMeter(props: MeterProps & { trail?: UsageTrail | null; breathingEnabled?: boolean }) {
  const breath = createAnimatedValue(0);
  const indicatorClass = () => props.lowQuota
    ? "h-full rounded-full bg-muted-foreground"
    : "h-full rounded-full bg-primary";
  // 柔光位于轨道下方；亮色主题和低额度状态降低亮度。
  const glowColor = () => colorScheme() === "dark"
    ? (props.lowQuota ? "rgba(255, 255, 255, 0.10)" : "rgba(255, 255, 255, 0.18)")
    : (props.lowQuota ? "rgba(255, 255, 255, 0.025)" : "rgba(255, 255, 255, 0.05)");
  const tipColor = () => colorScheme() === "dark"
    ? (props.lowQuota ? "rgba(255, 255, 255, 0.16)" : "rgba(255, 255, 255, 0.28)")
    : (props.lowQuota ? "rgba(255, 255, 255, 0.04)" : "rgba(255, 255, 255, 0.08)");
  const progress = () => Math.min(100, Math.max(0, props.value ?? 0));
  // 根据移动方向让拖尾在远离端点处逐渐淡出。
  const trailGradient = () => props.trail?.direction === "increase"
    ? "linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.18) 42%, rgba(255, 255, 255, 0.58) 78%, rgba(255, 255, 255, 0.95) 100%)"
    : "linear-gradient(90deg, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0.58) 22%, rgba(255, 255, 255, 0.18) 58%, rgba(255, 255, 255, 0) 100%)";
  // 仅在浮窗首页静止且可见时启用原生循环；切换状态时立即停止。
  const canBreathe = () => !!props.breathingEnabled && !props.trail && props.value !== undefined && Number.isFinite(props.value) && props.value > 0 && !reduceMotion();
  effect(() => {
    if (!canBreathe()) return;
    breath.set(0);
    const cycle = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: BREATH.max, duration: BREATH.period / 2, easing: "easeInOut", frameRate: BREATH.frameRate }),
      Animated.timing(breath, { toValue: BREATH.min, duration: BREATH.period / 2, easing: "easeInOut", frameRate: BREATH.frameRate }),
    ]), { resetBeforeIteration: false });
    const animation = Animated.sequence([
      Animated.timing(breath, { toValue: BREATH.min, duration: BREATH.fadeIn, easing: "easeInOut", frameRate: BREATH.frameRate }),
      cycle,
    ]);
    void animation.start();
    return () => {
      animation.stop();
      breath.set(0);
    };
  });

  return (
    <View class="min-w-0 flex-1">
      {progress() > 0 ? (
        <View
          class="absolute left-0 top-0 h-[7px] rounded-full"
          style={{ width: `${progress()}%`, backgroundColor: glowColor(), boxShadow: [{ x: 0, y: 0, blur: 6, color: glowColor() }] }}
          accessible={false}
          testID="linear-glow"
        >
          <View
            class="absolute right-0 top-0 h-[7px] w-full max-w-[7px] rounded-full"
            style={{ backgroundColor: tipColor(), boxShadow: [{ x: 0, y: 0, blur: 8, color: tipColor() }] }}
            accessible={false}
          />
        </View>
      ) : null}
      {canBreathe() ? (
        <View
          class="absolute top-0 h-[7px] w-[6px] rounded-full"
          style={{ left: `${progress()}%`, transform: [{ translateX: -3 }], opacity: breath.mul(colorScheme() === "dark" ? (props.lowQuota ? 0.6 : 1) : 0.3), backgroundColor: "#ffffff", boxShadow: [{ x: 0, y: 0, blur: BREATH.innerBlur, color: "#ffffff" }, { x: 0, y: 0, blur: BREATH.outerBlur, color: "#ffffff" }] }}
          accessible={false}
          testID="linear-breath-glow"
        />
      ) : null}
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
      {props.trail && progress() > 0 ? (
        <View
          class="absolute top-0 h-[7px] w-px"
          style={{ left: `${progress()}%`, opacity: props.trail.opacity * (colorScheme() === "dark" ? (props.lowQuota ? 0.7 : 1) : 0.35) }}
          accessible={false}
          testID="linear-trail"
        >
          <View
            class="absolute h-[13px] w-8 rounded-full"
            style={{ top: -3, ...(props.trail.direction === "increase" ? { right: 1 } : { left: 0 }), backgroundImage: trailGradient(), filter: "blur(3px)" }}
            accessible={false}
            testID="linear-trail-halo"
          />
          <View
            class="absolute top-0 h-[7px] w-8 rounded-full"
            style={{ ...(props.trail.direction === "increase" ? { right: 1 } : { left: 0 }), backgroundImage: trailGradient() }}
            accessible={false}
            testID={`linear-trail-${props.trail.direction}`}
          />
          <View
            class="absolute top-0 h-[7px] w-[6px] rounded-full"
            style={{ left: -3, backgroundColor: "#ffffff", boxShadow: [{ x: 0, y: 0, blur: 5, color: "rgba(255, 255, 255, 0.95)" }, { x: 0, y: 0, blur: 12, color: "rgba(255, 255, 255, 0.6)" }] }}
            accessible={false}
            testID="linear-trail-tip"
          />
        </View>
      ) : null}
    </View>
  );
}
