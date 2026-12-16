import { createAnimatedValue, effect, reduceMotion, Scroll, signal, Text } from "nsh";
import { Tooltip } from "nsh/base";
import type { ScrollRef } from "nsh";

// 邮箱可见区域：仅在内容超出时移动，模糊状态不暴露完整邮箱。
export function AccountEmail(props: { email: string; blurred: boolean }) {
  const viewportWidth = signal(0);
  const contentWidth = signal(0);
  const offset = createAnimatedValue(0);
  let scroller: ScrollRef | undefined;

  // 按实际溢出距离往返滚动，状态变化或组件卸载时取消任务。
  effect(() => {
    const email = props.email;
    const distance = Math.max(0, contentWidth() - viewportWidth());
    const disabled = props.blurred || reduceMotion();
    offset.set(0);
    scroller?.scrollTo({ x: 0, animated: false });
    if (!email || !viewportWidth() || distance <= 1 || disabled) return;

    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const duration = Math.max(1000, distance / 25 * 1000);
    // 在两端停留，便于阅读邮箱的开头和结尾。
    function move(target: number) {
      timer = setTimeout(() => {
        void offset.timing(target, { duration, easing: "linear" }).then(({ finished }) => {
          if (active && finished) move(target === 0 ? -distance : 0);
        });
      }, 1200);
    }
    move(-distance);
    return () => {
      active = false;
      if (timer !== undefined) clearTimeout(timer);
      offset.set(0);
    };
  });

  return (
    <Scroll
      horizontal
      scrollbar={false}
      scrollable={reduceMotion() && !props.blurred}
      class="min-w-0 shrink"
      ref={(ref) => { scroller = ref; }}
      onLayout={({ bounds }) => viewportWidth.set(bounds.size.width)}
      testID="account-email-scroll"
    >
      <Text
        class="whitespace-nowrap text-xs text-muted-foreground"
        style={{ transform: [{ translateX: offset }] }}
        onLayout={({ bounds }) => contentWidth.set(bounds.size.width)}
        tooltip={!props.blurred ? <Tooltip class="rounded-md bg-primary px-2 py-1"><Text class="text-xs text-primary-foreground">{props.email}</Text></Tooltip> : undefined}
        testID="usage-email"
      >
        {props.email}
      </Text>
    </Scroll>
  );
}
