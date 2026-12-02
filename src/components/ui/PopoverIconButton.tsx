import { Image, signal, Text, token } from "nsh";
import type { ImageAsset } from "nsh";
import { Button, Tooltip } from "nsh/base";

// 浮窗内图标按钮属性：图标资源、无障碍标签、忙碌状态与点击回调。
interface PopoverIconButtonProps {
  src: ImageAsset;
  label: string;
  busy?: boolean;
  onPress: () => void;
}

// 带悬停提示与按压反馈的图标按钮，busy 时禁用并旋转图标。
export function PopoverIconButton(props: PopoverIconButtonProps) {
  const pressed = signal(false);

  return (
    <Button
      class="size-4 shrink-0 items-center justify-center rounded-sm opacity-70 focus-visible:outline focus-visible:outline-ring disabled:opacity-50"
      classList={{ "hover:opacity-100": !props.busy }}
      hitSlop={8}
      accessibilityLabel={props.label}
      disabled={props.busy}
      busy={props.busy}
      tooltip={<Tooltip class="rounded-md bg-primary px-2 py-1">
        <Text class="text-xs text-primary-foreground">{props.label}</Text>
      </Tooltip>}
      onPressDown={() => pressed.set(true)}
      onPressUp={() => pressed.set(false)}
      onPress={props.onPress}
    >
      <Image
        src={props.src}
        class="size-3 motion-safe:transition-transform"
        classList={{ "scale-95": pressed() && !props.busy, "motion-safe:animate-spin": props.busy }}
        style={{ tintColor: token("popover-foreground") }}
        accessible={false}
      />
    </Button>
  );
}
