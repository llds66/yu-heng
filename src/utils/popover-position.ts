import type { Bounds, Point, Size } from "nsh";
import type { Display } from "nsh/desktop";

type WorkArea = Pick<Display, "bounds" | "visibleBounds" | "primary">;
// 浮窗与显示器工作区边缘保留的间距。
const EDGE_GAP = 6;

// 计算浮窗位置：优先贴近点击的托盘图标，并限制在显示器工作区内。
// icon 为托盘图标边界（可能为空），displays 为可用显示器信息，size 为浮窗尺寸。
export function positionPopover(
  icon: Bounds | null,
  displays: readonly WorkArea[],
  size: Size,
): Point | undefined {
  const center = icon && {
    x: icon.origin.x + icon.size.width / 2,
    y: icon.origin.y + icon.size.height / 2,
  };
  const display = (center && displays.find(({ bounds }) => contains(bounds, center)))
    ?? displays.find((item) => item.primary)
    ?? displays[0];
  if (!display) return undefined;

  const { origin: { x: left, y: top }, size: areaSize } = display.visibleBounds;
  const right = left + areaSize.width;
  const bottom = top + areaSize.height;
  let x = right - size.width - EDGE_GAP;
  let y = bottom - size.height - EDGE_GAP;

  if (icon && center) {
    const iconRight = icon.origin.x + icon.size.width;
    const iconBottom = icon.origin.y + icon.size.height;
    if (center.x < left || center.x >= right) {
      // 图标位于屏幕左右侧时，浮窗水平贴近图标并垂直居中。
      x = center.x < left
        ? Math.max(left, iconRight) + EDGE_GAP
        : Math.min(right, icon.origin.x) - size.width - EDGE_GAP;
      y = center.y - size.height / 2;
    } else {
      x = center.x - size.width / 2;
      const above = Math.min(bottom, icon.origin.y);
      const below = Math.max(top, iconBottom);
      const spaceAbove = above - top;
      const spaceBelow = bottom - below;
      // 图标在上/下侧时，默认向上展开，空间不足时改为向下。
      y = spaceAbove < size.height + EDGE_GAP && spaceAbove < spaceBelow
        ? below + EDGE_GAP
        : above - size.height - EDGE_GAP;
    }
  }

  return {
    x: fit(x, left, right - size.width),
    y: fit(y, top, bottom - size.height),
  };
}

// 判断点是否落在给定矩形边界内（右、下边界不含）。
function contains({ origin, size }: Bounds, point: Point): boolean {
  return point.x >= origin.x && point.x < origin.x + size.width
    && point.y >= origin.y && point.y < origin.y + size.height;
}

// 将数值限制在 [min, max] 区间内。
function fit(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
