// 托盘图标两级额度剩余百分比：会话与每周；null 表示暂无数据。
export type TrayLevels = readonly [session: number | null, weekly: number | null];

// 生成托盘图标 data URL（SVG），用两条横条分别表示会话与每周剩余额度。
export function trayIcon(levels: TrayLevels): string {
  const bars = drawBar(levels[0], 5) + drawBar(levels[1], 14);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${bars}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// 绘制单条额度横条：无数据时用虚线表示，有数据时按剩余比例填充。
function drawBar(remaining: number | null, y: number): string {
  if (remaining === null) {
    return `<path d="M3 ${y + 2.5}h18" stroke="black" stroke-opacity=".65" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 3"/>`;
  }

  // Windows 将 SVG 作为单色模板，使用透明度区分轨道与剩余额度。
  const track = `<rect x="2" y="${y}" width="20" height="5" rx="1.5" fill-opacity=".28"/>`;
  const width = Math.max(0, Math.min(remaining, 100)) / 5;
  if (width === 0) return track;
  return track + `<rect x="2" y="${y}" width="${width}" height="5" rx="1.5"/>`;
}

// 生成托盘悬停提示文案，展示会话与每周剩余额度。
export function trayTooltip([session, weekly]: TrayLevels): string {
  const remaining = (value: number | null) => value === null ? "暂无数据" : `剩余 ${value}%`;
  return `Codex\n5 小时额度：${remaining(session)}\n每周额度：${remaining(weekly)}`;
}
