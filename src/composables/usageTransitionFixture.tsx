import { mount, signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import type { UsageSnapshot, UsageStyle } from "../core/types";
import { UsageProgress } from "../components/usage/UsageProgress";
import { useUsageTransitions } from "./useUsageTransitions";

// 为无界面测试提供可控额度与样式切换。
function Fixture() {
  const snapshot = signal<UsageSnapshot | null>(null);
  const style = signal<UsageStyle>("linear");
  const visible = signal(true);
  const transitions = useUsageTransitions(snapshot);
  const values = transitions.values;
  transitions.setVisible(true);
  // 按周期 ID 构造额度，允许测试验证顺序变化。
  function setValue(value: number) {
    snapshot.set({ providerId: "test", updatedAt: 0, windows: [
      { id: "five-hour", label: "5h", remainingPercent: value, usedPercent: 100 - value, resetsAt: null },
      { id: "weekly", label: "7d", remainingPercent: 30, usedPercent: 70, resetsAt: null },
    ] });
  }
  return <View>
    {[0, 51, 60, 75, 92, 100, 85, 72, 90, 55, 85.32, 74.68, 99.5, 0.45].map((value) => <Button onPress={() => setValue(value)}><Text>{`set-${value}`}</Text></Button>)}
    <Button onPress={() => { const current = snapshot(); if (current) snapshot.set({ ...current, windows: [...current.windows].reverse() }); }}><Text>reverse</Text></Button>
    <Button onPress={() => snapshot.set(null)}><Text>clear</Text></Button>
    <Button onPress={() => { visible.set(false); transitions.setVisible(false); }}><Text>hide</Text></Button>
    <Button onPress={() => transitions.prepareEntrance()}><Text>prepare</Text></Button>
    <Button onPress={() => { transitions.setVisible(true); visible.set(true); }}><Text>show</Text></Button>
    {(["linear", "segmented", "circular", "gauge"] as const).map((value) => <Button onPress={() => { transitions.setVisible(false); style.set(value); transitions.setVisible(true); }}><Text>{value}</Text></Button>)}
    <Text testID="current">{values["five-hour"]().toFixed(2)}</Text>
    <Text testID="weekly">{values.weekly().toFixed(2)}</Text>
    <UsageProgress label="5h" accessibilityLabel="5 小时额度" usageStyle={style()} usage={snapshot()?.windows.find((window) => window.id === "five-hour")} animatedValue={values["five-hour"]()} trail={transitions.trails["five-hour"]()} breathingEnabled={visible()} now={0} />
  </View>;
}
mount(Fixture);
