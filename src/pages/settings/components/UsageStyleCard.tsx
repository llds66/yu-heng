import { Text, View } from "nsh";
import { Button, Tooltip } from "nsh/base";
import type { UsageStyle } from "../../../core/types";
import { CircularMeter } from "../../../components/usage/meters/CircularMeter";
import { GaugeMeter } from "../../../components/usage/meters/GaugeMeter";
import { UsageMeter } from "../../../components/usage/meters/UsageMeter";

// 样式卡片只依赖静态示例和选中状态。
interface UsageStyleCardProps {
  usageStyle: UsageStyle;
  title: string;
  selected: boolean;
  onSelect: () => void;
}

// 展示固定额度的预览图形和可点击的样式选项。
export function UsageStyleCard(props: UsageStyleCardProps) {
  const radial = () => props.usageStyle === "circular" || props.usageStyle === "gauge";
  return (
    <Button
      class="h-[52px] min-w-0 flex-1 justify-center rounded-md border border-border px-2 hover:bg-accent/60 active:opacity-70 selected:bg-accent focus-visible:outline focus-visible:outline-ring"
      selected={props.selected}
      accessibilityLabel={props.title}
      tooltip={<Tooltip class="rounded-md bg-primary px-2 py-1">
        <Text class="text-xs text-primary-foreground">{props.title}</Text>
      </Tooltip>}
      onPress={props.onSelect}
      testID={`usage-style-${props.usageStyle}`}
    >
      <View class="h-8 justify-center" accessibilityElementsHidden>
        {radial() ? (
          <View class="flex-row items-center justify-center gap-2">
            {[75, 45].map((value) => (
              <View testID={`preview-${value}`}>
                {props.usageStyle === "circular" ? (
                  <CircularMeter size="small" value={value} lowQuota={false} accessibilityLabel="预览额度" displayValue={`${value}%`} />
                ) : (
                  <GaugeMeter size="small" value={value} lowQuota={false} accessibilityLabel="预览额度" displayValue={`${value}%`} />
                )}
              </View>
            ))}
          </View>
        ) : (
          <View class="gap-1.5 px-2">
            {[75, 45].map((value) => (
              <View class={props.usageStyle === "segmented" ? "h-[7px] flex-row items-center" : "h-[7px] flex-row"} testID={`preview-${value}`}>
                <UsageMeter usageStyle={props.usageStyle} value={value} lowQuota={false} accessibilityLabel="预览额度" size={props.usageStyle === "segmented" ? "small" : "default"} />
              </View>
            ))}
          </View>
        )}
      </View>
    </Button>
  );
}
