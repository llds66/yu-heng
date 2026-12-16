import { batch, cleanup, effect, reduceMotion, signal } from "nsh";
import type { Accessor, Signal } from "nsh";
import type { UsageSnapshot } from "../core/types";

const TRANSITION_DURATION_MS = 500;

// 拖尾跟随可见的额度运动，方向决定渐隐方向。
export interface UsageTrail {
  opacity: number;
  direction: "increase" | "decrease";
}

// 每个额度周期独立保存当前值，跨页面与图表样式切换继续复用。
export function useUsageTransitions(snapshot: Accessor<UsageSnapshot | null>) {
  const ids = ["five-hour", "weekly", "thirty-day"] as const;
  const values = Object.fromEntries(ids.map((id) => [id, signal(0)])) as Record<(typeof ids)[number], Signal<number>>;
  const trails = Object.fromEntries(ids.map((id) => [id, signal<UsageTrail | null>(null)])) as Record<(typeof ids)[number], Signal<UsageTrail | null>>;
  const transitions = new Map<string, { from: number; target: number; started: number; duration: number; active: boolean; frame?: number }>();
  let visible = false;
  let prepared = false;

  // 按实际时间计算三次缓出插值，避免帧率影响动画时长。
  function sample(transition: { from: number; target: number; started: number; duration: number }, now: number) {
    const progress = Math.min(1, Math.max(0, (now - transition.started) / transition.duration));
    return transition.from + (transition.target - transition.from) * (1 - (1 - progress) ** 3);
  }

  // 入场从零开始，额度变化从旧动画当前位置继续。
  function update(id: (typeof ids)[number], target: number, reduced: boolean, entrance = false) {
    const previous = transitions.get(id);
    if (!entrance && previous && previous.target === target && (!reduced || previous.frame === undefined)) return;
    const now = performance.now();
    const from = entrance ? 0 : previous ? sample(previous, now) : 0;
    if (previous) {
      previous.active = false;
      cancelAnimationFrame(previous.frame);
    }
    const transition = { from, target, started: now, duration: TRANSITION_DURATION_MS, active: false, frame: undefined as number | undefined };
    transitions.set(id, transition);
    const direction = target > from ? "increase" : "decrease";
    if (!visible || reduced || from === target) {
      transition.from = target;
      batch(() => {
        values[id].set(target);
        trails[id].set(null);
      });
      return;
    }
    batch(() => {
      values[id].set(from);
      trails[id].set({ opacity: 1, direction });
    });
    transition.active = true;
    // 每一帧同时更新图形和数字读取的响应式值。
    function tick() {
      if (!visible || !transition.active || transitions.get(id) !== transition) return;
      const now = performance.now();
      const current = sample(transition, now);
      const opacity = Math.max(0, 1 - (now - transition.started) / transition.duration);
      batch(() => {
        values[id].set(current);
        trails[id].set(opacity > 0 ? { opacity, direction } : null);
      });
      if (now - transition.started < transition.duration) transition.frame = requestAnimationFrame(tick);
      else {
        transition.active = false;
        transition.frame = undefined;
      }
    }
    transition.frame = requestAnimationFrame(tick);
  }

  // 窗口显示前清除旧帧，等待可见后再启动入场。
  function prepareEntrance() {
    visible = false;
    prepared = true;
    const reduced = reduceMotion();
    batch(() => {
      for (const id of ids) {
        const transition = transitions.get(id);
        if (transition) {
          transition.active = false;
          cancelAnimationFrame(transition.frame);
          transition.frame = undefined;
        }
        values[id].set(reduced ? (transition?.target ?? 0) : 0);
        trails[id].set(null);
      }
    });
  }

  // 只在首页从不可见变为可见时重播入场；隐藏时停止后台动画。
  function setVisible(next: boolean) {
    if (next === visible) return;
    visible = next;
    prepared = false;
    if (!visible) {
      for (const id of ids) {
        const transition = transitions.get(id);
        if (!transition) continue;
        transition.active = false;
        cancelAnimationFrame(transition.frame);
        transition.frame = undefined;
        transition.from = transition.target;
        values[id].set(transition.target);
        trails[id].set(null);
      }
      return;
    }
    const data = snapshot();
    const reduced = reduceMotion();
    for (const id of ids) {
      const target = data?.windows.find((window) => window.id === id)?.remainingPercent;
      if (typeof target === "number" && Number.isFinite(target) && target >= 0 && target <= 100) update(id, target, reduced, true);
    }
  }

  effect(() => {
    const data = snapshot();
    const reduced = reduceMotion();
    if (prepared) return;
    for (const id of ids) {
      const target = data?.windows.find((window) => window.id === id)?.remainingPercent;
      if (typeof target === "number" && Number.isFinite(target) && target >= 0 && target <= 100) update(id, target, reduced);
    }
  });
  cleanup(() => {
    for (const transition of transitions.values()) {
      transition.active = false;
      cancelAnimationFrame(transition.frame);
    }
  });
  return { values, trails, setVisible, prepareEntrance };
}
