import { Buffer } from "buffer";
import { expect, open, test } from "nsh/test";
import type { StubRequest, StubResponse } from "nsh/test";
import appConfig from "./nsh.json";
import { CODEX_USAGE_URL } from "./src/providers/codex/api";
import { positionPopover } from "./src/utils/popover-position";
import { trayIcon, trayTooltip } from "./src/utils/tray-icon";

const TEST_TIME = Date.parse("2026-12-02T08:00:00Z");
const EMPTY_USAGE: StubResponse = { body: { rate_limit: null } };
const REFRESH = "role:button[刷新额度]";
const SETTINGS = "role:button[设置]";
const BACK = "role:button[返回]";
const BLUR_ACCOUNT = "role:button[模糊账号信息]";
const SHOW_ACCOUNT = "role:button[显示账号信息]";

// 启动带模拟凭证、网络与时钟的测试应用，并返回测试句柄。
function openUsage(
  route: StubResponse | ((request: StubRequest) => StubResponse) = EMPTY_USAGE,
  email?: string,
  storage?: Record<string, string>,
  modules?: Record<string, Record<string, {} | null | ((...args: any[]) => unknown)>>,
) {
  const tokens = {
    access_token: "test-token",
    account_id: "test-account",
    id_token: email && `e30.${Buffer.from(JSON.stringify({ email })).toString("base64")
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}.c2ln`,
  };
  return open("./App.tsx", {
    platform: "windows",
    storage,
    clock: { time: TEST_TIME },
    localeSettings: { timeZone: "UTC" },
    modules: {
      "fs/promises": {
        readFile: () => JSON.stringify({ tokens }),
      },
      ...modules,
    },
    network: { [CODEX_USAGE_URL]: route },
  });
}

// 构造同时包含会话与每周窗口的额度响应。
function quotas(sessionUsed: number, weeklyUsed: number, resetAfter = { session: 18_000, weekly: 604_800 }): StubResponse {
  return { body: {
    plan_type: "plus",
    rate_limit: {
      primary_window: { limit_window_seconds: 604_800, used_percent: weeklyUsed, reset_at: TEST_TIME / 1000 + resetAfter.weekly },
      secondary_window: { limit_window_seconds: 18_000, used_percent: sessionUsed, reset_at: TEST_TIME / 1000 + resetAfter.session },
    },
  } };
}

// 构造统一设置结构的初始存储（键 app.settings，JSON 字符串）。
function settingsStorage(overrides: Record<string, unknown> = {}): Record<string, string> {
  return { "app.settings": JSON.stringify({ version: 1, usageStyle: "linear", accountBlurred: false, ...overrides }) };
}

// 读取测试存储中的统一设置对象；缺失或解析失败时返回 undefined。
function storedSettings(storage: Record<string, string>): Record<string, unknown> | undefined {
  const raw = storage["app.settings"];
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === "object" ? parsed as Record<string, unknown> : undefined;
  } catch {
    return undefined;
  }
}

test("starts without a visible popover", async () => {
  const app = await openUsage();
  expect(app.texts()).toEqual([]);
  expect(app.window("usage").state()).toBeNull();
});

test("opening refreshes cached usage and coalesces rapid reopen while a request is pending", async () => {
  let requests = 0;
  const app = await openUsage(() => {
    requests += 1;
    return requests === 1 ? quotas(15, 38) : { ...quotas(28, 38), delay: 1_000 };
  });
  await app.waitUntil(() => requests === 1);
  app.clock!.pause();
  await app.clock!.runFor(100);
  await app.reopen();
  expect(app.window("usage").state()).toMatchObject({ visible: true });
  await app.clock!.runFor(100);
  expect(app.texts()).toContain("41%");
  expect(requests).toBe(2);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await app.keyboard.press("Escape");
    await app.reopen();
    expect(app.window("usage").state()).toMatchObject({ visible: true });
  }
  expect(requests).toBe(2);
  await app.clock!.runFor(900);
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("72%");
  await app.press(SETTINGS);
  await app.press("id:usage-style-circular");
  await app.setColorScheme("dark");
  await app.press(SETTINGS);
  await app.press(BACK);
  expect(requests).toBe(2);
  await app.keyboard.press("Escape");
  expect(requests).toBe(2);
  await app.reopen();
  expect(requests).toBe(3);
});

test("first opening reuses an in-flight startup request", async () => {
  let requests = 0;
  const app = await openUsage(() => { requests += 1; return { ...quotas(15, 38), delay: 1_000 }; });
  app.clock!.pause();
  await app.reopen();
  expect(app.window("usage").state()).toMatchObject({ visible: true });
  expect(requests).toBe(1);
  await app.clock!.runFor(1_000);
  await app.clock!.runFor(100);
  expect(app.shows("id:usage-window-5h >> id:linear-trail-increase")).toBe(true);
  await app.clock!.runFor(400);
  expect(app.texts()).toContain("85%");
  expect(app.shows("id:usage-window-5h >> id:linear-trail")).toBe(false);
  expect(requests).toBe(1);
});

test("opening refresh retargets an entrance only when the quota changes", async () => {
  let requests = 0;
  const app = await openUsage(() => {
    requests += 1;
    return requests === 1 ? quotas(15, 38) : { ...quotas(28, 38), delay: 250 };
  });
  await app.waitUntil(() => requests === 1);
  app.clock!.pause();
  await app.clock!.runFor(100);
  await app.reopen();
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("74%");
  expect(app.shows("id:usage-window-5h >> id:linear-trail-decrease")).toBe(true);
  await app.clock!.runFor(100);
  expect(app.texts()).toContain("73%");
  await app.clock!.runFor(400);
  expect(app.texts()).toContain("72%");
  await app.keyboard.press("Escape");
  await app.reopen();
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("63%");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("72%");
  expect(requests).toBe(3);
});

test("a failed refresh on opening retains the last successful quota", async () => {
  let requests = 0;
  const app = await openUsage(() => ++requests === 1 ? quotas(15, 38) : { error: "offline" });
  await app.waitUntil(() => requests === 1);
  await app.reopen();
  await app.waitFor("网络不可用");
  await app.waitFor("85%");
  expect(requests).toBe(2);
  expect(app.texts()).toContain("62%");
});

test("replays entrance on opening and returning from settings without refetching", async () => {
  let requests = 0;
  const app = await openUsage(() => { requests += 1; return quotas(15, 38); });
  await app.waitUntil(() => requests === 1);
  app.clock!.pause();
  await app.clock!.runFor(100);
  await app.reopen();
  expect(app.texts()).toContain("0%");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("74%");
  expect(app.shows("id:usage-window-5h >> id:linear-trail-increase")).toBe(true);
  expect(app.shows("id:usage-window-5h >> id:linear-breath-glow")).toBe(false);
  await app.setColorScheme("dark");
  expect(app.texts()).toContain("74%");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("85%");
  expect(app.shows("id:usage-window-5h >> id:linear-breath-glow")).toBe(true);
  await app.keyboard.press("Escape");
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.reopen();
  expect(app.texts()).toContain("0%");
  await app.clock!.runFor(100);
  expect(app.shows("id:usage-window-5h >> id:linear-trail-increase")).toBe(true);
  await app.clock!.runFor(400);
  expect(app.texts()).toContain("85%");
  expect(app.shows("id:usage-window-5h >> id:linear-breath-glow")).toBe(true);
  await app.press(SETTINGS);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.press(BACK);
  expect(app.texts()).toContain("0%");
  await app.clock!.runFor(100);
  expect(app.shows("id:usage-window-5h >> id:linear-trail-increase")).toBe(true);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.clock!.runFor(400);
  expect(app.texts()).toContain("85%");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 40);
  await app.press("id:usage-style-circular");
  expect(app.texts()).toContain("0%");
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("85%");
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 40);
  await app.press("id:usage-style-gauge");
  expect(app.texts()).toContain("0%");
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("85%");
  await app.press(SETTINGS);
  await app.press("id:usage-style-linear");
  await app.clock!.runFor(100);
  expect(app.shows("id:usage-window-5h >> id:linear-trail-increase")).toBe(true);
  await app.clock!.runFor(400);
  expect(app.shows("id:usage-window-5h >> id:linear-trail")).toBe(false);
  expect(app.shows("id:usage-window-5h >> id:linear-breath-glow")).toBe(true);
  expect(requests).toBe(3);
});

test("animates changed manual and automatic refreshes while retaining unchanged or failed values", async () => {
  let requests = 0;
  const app = await openUsage(() => {
    requests += 1;
    if (requests <= 2) return quotas(15, 38);
    if (requests === 3 || requests === 5) return quotas(28, 38);
    if (requests === 4) return { error: "offline" };
    return quotas(10, 38);
  });
  await app.waitUntil(() => requests === 1);
  app.clock!.pause();
  await app.clock!.runFor(100);
  await app.reopen();
  await app.clock!.runFor(600);
  expect(app.texts()).toContain("85%");
  await app.press(REFRESH);
  expect(app.shows("id:usage-window-5h >> id:linear-trail-decrease")).toBe(true);
  expect(app.shows("id:usage-window-7d >> id:linear-trail")).toBe(false);
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("74%");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("72%");
  expect(app.shows("id:usage-window-5h >> id:linear-trail")).toBe(false);
  await app.press(REFRESH);
  expect(app.texts()).toContain("72%");
  await app.press(REFRESH);
  expect(app.texts()).toContain("72%");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("72%");
  await app.clock!.fastForward(300_000);
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("88%");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("90%");
  expect(requests).toBe(6);
});

test("restarts entrance cleanly after rapid popover reopen", async () => {
  let requests = 0;
  const app = await openUsage(() => { requests += 1; return quotas(15, 38); });
  await app.waitUntil(() => requests === 1);
  app.clock!.pause();
  await app.clock!.runFor(100);
  await app.reopen();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await app.clock!.runFor(100);
    expect(app.texts()).toContain("41%");
    await app.keyboard.press("Escape");
    await app.reopen();
    expect(app.texts()).toContain("0%");
  }
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("74%");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("85%");
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("85%");
  expect(requests).toBe(5);
});

test("reopens the same popover and stays active after hiding it", async () => {
  const app = await openUsage();
  const popup = app.window("usage");

  await app.reopen();
  expect(popup.state()).toMatchObject({ visible: true });
  await app.waitUntil(() => app.enabled(REFRESH));
  expect(app.texts()).toEqual(["—", "5h", "—", "7d", "暂无额度数据"]);
  expect(app.shows("id:usage-account")).toBe(false);
  expect(app.shows("id:usage-account-divider")).toBe(false);
  expect(app.shows(BLUR_ACCOUNT)).toBe(false);

  await app.keyboard.press("Escape");
  expect(popup.state()).toMatchObject({ visible: false });
  expect(app.quit()).toBe(false);

  await app.reopen();
  expect(popup.state()).toMatchObject({ visible: true, focused: true });
  expect(app.windowIds()).toEqual(["usage"]);
});

test("loads usage at startup and refreshes five minutes later with the popup hidden", async () => {
  let requests = 0;
  const app = await openUsage(() => ++requests <= 2 ? quotas(16, 38) : quotas(25, 45));
  await app.waitUntil(() => requests === 1);
  expect(app.window("usage").state()).toBeNull();

  await app.reopen();
  await app.waitFor("84%");
  expect(app.texts()).toContain("62%");
  expect(app.texts()).toContain("5 小时");
  expect(app.texts()).toContain("7 天");
  expect(app.texts()).toContain("刚刚更新");
  expect(app.layout("text:5 小时")).toMatchObject({ clipped: false });
  expect(app.layout("text:7 天")).toMatchObject({ clipped: false });

  await app.keyboard.press("Escape");
  await app.clock!.fastForward(299_000);
  expect(requests).toBe(2);
  await app.clock!.fastForward(2_000);
  await app.waitUntil(() => requests === 3);
  expect(app.window("usage").state()).toMatchObject({ visible: false });
  await app.reopen();
  await app.waitFor("75%");
  expect(app.texts()).toContain("55%");
});

test("shows the free account's 30-day quota without 5-hour or weekly cards", async () => {
  const app = await openUsage({ body: {
    plan_type: "free",
    rate_limit: {
      primary_window: { limit_window_seconds: 2_592_000, used_percent: 25, reset_at: TEST_TIME / 1000 + 2_592_000 },
    },
  } });
  await app.reopen();
  await app.waitFor("75%");
  expect(app.shows("id:usage-window-30d")).toBe(true);
  expect(app.shows("role:progressbar[30 天额度]")).toBe(true);
  expect(app.shows("id:usage-window-5h")).toBe(false);
  expect(app.shows("id:usage-window-7d")).toBe(false);
  expect(app.texts()).toContain("30 天");
  expect(app.texts()).not.toContain("(免费版)");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 120);
  expect(app.texts()).toContain("(免费版)");
});

test("manual refresh keeps usage visible during loading and after a network failure", async () => {
  let requests = 0;
  const email = "person@example.com";
  const app = await openUsage(() => {
    requests++;
    if (requests <= 2) return quotas(16, 38);
    if (requests === 3) return { ...quotas(25, 42), delay: 500 };
    return { error: "Offline" };
  }, email);
  await app.reopen();
  await app.waitFor("84%");
  const updated = app.layout("text:刚刚更新")!;
  await app.dragAndHold(REFRESH, { x: 0, y: 0 }, { hold: 160 });
  try {
    expect(requests).toBe(2);
  } finally {
    await app.drop();
  }
  expect(app.texts()).toContain("正在刷新…");
  expect(app.texts()).not.toContain("刚刚更新");
  const refreshing = app.layout("text:正在刷新…")!;
  expect(refreshing).toMatchObject({ y: updated.y, height: updated.height });
  expect(refreshing.x + refreshing.width).toBe(updated.x + updated.width);
  expect(app.texts()).toContain("84%");
  expect(app.texts()).not.toContain(email);
  expect(app.enabled(REFRESH)).toBe(false);
  await expect(app.press(REFRESH)).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });
  expect(requests).toBe(3);
  await app.clock!.fastForward(500);
  await app.waitFor("75%");
  expect(app.texts()).not.toContain("正在刷新…");
  expect(app.layout("text:刚刚更新")).toEqual(updated);
  expect(app.enabled(REFRESH)).toBe(true);

  // 点击按钮右侧的扩展热区。
  await app.press(REFRESH, { position: { x: 20, y: 8 } });
  await app.waitFor("网络不可用");
  expect(app.texts()).toContain("75%");
  expect(app.texts()).toContain("58%");
  expect(app.texts()).toContain("刚刚更新");
  expect(app.texts()).not.toContain(email);
  await app.clock!.fastForward(60_000);
  expect(requests).toBe(4);
});

test("shows a Chinese popover with neutral colors in light and dark mode", async () => {
  const app = await openUsage(quotas(80, 38));
  await app.reopen();
  await app.waitFor("20%");
  expect(app.texts()).not.toContain("(Plus)");
  expect(app.shows("id:usage-email")).toBe(false);
  const panel = app.layout("id:usage-popover")!;
  expect(app.texts()).not.toContain("更多");
  expect(app.texts().some((text) => text.startsWith("已用"))).toBe(false);
  expect(app.window("usage").state()).toMatchObject({ contentBounds: { size: { width: 280, height: 180 } } });
  const session = app.layout("role:progressbar[5 小时额度，余量低]");
  const weekly = app.layout("role:progressbar[每周额度]");
  expect(session).toMatchObject({ height: 7, clipped: false });
  expect(weekly).toMatchObject({ height: 7, clipped: false });
  expect(weekly!.y - session!.y).toBe(64);
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#ffffffff");
  expect(app.layout(REFRESH)).toMatchObject({ width: 16, height: 16, clipped: false });
  expect(app.viewStyle(REFRESH)?.backgroundColor).toBeFalsy();
  expect(app.viewStyle(REFRESH)?.opacity).toBeLessThan(1);
  await app.hover(REFRESH);
  expect(app.viewStyle(REFRESH)?.backgroundColor).toBeFalsy();
  expect(app.viewStyle(REFRESH)?.opacity).toBe(1);
  await app.waitFor("text:刷新额度");
  const tooltip = app.layout("text:刷新额度")!;
  expect(tooltip.clipped).toBe(false);
  expect(tooltip.y + tooltip.height).toBeLessThan(app.layout(REFRESH)!.y);
  await app.setColorScheme("dark");
  expect(app.viewStyle(REFRESH)?.backgroundColor).toBeFalsy();
  expect(app.viewStyle(REFRESH)?.opacity).toBe(1);
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#171717ff");

  await app.hover("text:5 小时");
  expect(app.viewStyle(REFRESH)?.opacity).toBeLessThan(1);
  await app.waitFor("text:重置时间：12月2日 13:00");
});

test("aligns both quota rows as percentage and reset lengths change", async () => {
  let requests = 0;
  const app = await openUsage(() => ++requests <= 2
    ? quotas(100, 0, { session: 45, weekly: 604_800 })
    : quotas(0.6, 92, { session: 17_940, weekly: 601_200 }));
  await app.reopen();
  await app.waitFor("text:100%");

  // 读取并校验某个额度窗口的布局，返回各元素布局以便后续断言。
  function readQuota(period: string, label: string, value: string, countdown: string) {
    const group = `id:usage-window-${period}`;
    const bar = app.layout(`role:progressbar[${label}]`)!;
    const percent = app.layout(`${group} >> text:${value}`)!;
    const cycle = app.layout(`text:${period}`)!;
    const reset = app.layout(`text:${countdown}`)!;
    expect(bar).toMatchObject({ x: cycle.x, height: 7, clipped: false });
    expect(percent).toMatchObject({ width: 48, height: 20, clipped: false });
    expect(app.spanStyle(`${group} >> text:${value}`).fontSize).toBe(14);
    expect(percent.x - (bar.x + bar.width)).toBe(8);
    expect(Math.abs((bar.y + bar.height / 2) - (percent.y + percent.height / 2))).toBeLessThanOrEqual(0.5);
    expect(reset).toMatchObject({ y: cycle.y, height: cycle.height, clipped: false });
    expect(reset.y).toBeGreaterThan(percent.y + percent.height);
    expect(reset.x + reset.width).toBe(percent.x + percent.width);
    return { bar, percent, cycle, reset };
  }

  const session = readQuota("5h", "5 小时额度，余量低", "0%", "1 分钟内重置");
  const weekly = readQuota("7d", "每周额度", "100%", "7 天");
  expect(weekly.bar.width).toBe(session.bar.width);
  expect(weekly.percent.x).toBe(session.percent.x);

  await app.press(REFRESH);
  await app.clock!.runFor(600);
  expect(readQuota("5h", "5 小时额度", "99%", "4 小时 59 分钟")).toEqual(session);
  expect(readQuota("7d", "每周额度，余量低", "8%", "6 天 23 小时")).toEqual(weekly);
});

test("keeps the footer and settings account aligned in both color schemes", async () => {
  const email = `${"account-name-".repeat(4)}@example.com`;
  const app = await openUsage(quotas(16, 38), email);
  await app.reopen();
  await app.waitFor("text:刚刚更新");

  for (const scheme of ["light", "dark"] as const) {
    await app.setColorScheme(scheme);
    const panel = app.layout("id:usage-popover")!;
    const footer = app.layout("id:usage-footer")!;
    const weeklyReset = app.layout("text:7 天")!;
    const updated = app.layout("text:刚刚更新")!;
    const settings = app.layout(SETTINGS)!;
    const refresh = app.layout(REFRESH)!;
    expect(weeklyReset).toMatchObject({ y: panel.y + 116, height: 16, clipped: false });
    expect(app.shows("text:Codex")).toBe(false);
    expect(updated.clipped).toBe(false);
    const gapAbove = footer.y - (weeklyReset.y + weeklyReset.height);
    expect(gapAbove).toBe(10);
    expect(refresh).toMatchObject({ y: updated.y, height: updated.height });
    expect(settings).toMatchObject({ x: footer.x, y: refresh.y, height: refresh.height, clipped: false });
    expect(updated.x - (settings.x + settings.width)).toBeGreaterThan(8);
    expect(refresh.x - (updated.x + updated.width)).toBe(8);
    expect(panel.y + panel.height - (refresh.y + refresh.height)).toBe(10);
  }
  await app.press(SETTINGS);
  expect(app.layout("id:settings-account")!.y).toBeGreaterThan(app.layout("id:usage-style-gauge")!.y);
  expect(app.layout("id:settings-auto-update")!.y).toBeGreaterThan(app.layout("id:settings-account")!.y);
  await app.scroll("id:settings-scroll", 120);
  for (const scheme of ["light", "dark"] as const) {
    await app.setColorScheme(scheme);
    const address = app.layout("id:usage-email")!;
    const viewport = app.layout("id:account-email-scroll")!;
    const plan = app.layout("id:usage-plan")!;
    const button = app.layout(BLUR_ACCOUNT)!;
    const label = app.layout("text:账号")!;
    expect(address).toMatchObject({ y: plan.y, height: 16 });
    expect(viewport.clipped).toBe(false);
    expect(address.width).toBeGreaterThan(viewport.width);
    expect(label.y + label.height / 2).toBe(address.y + address.height / 2);
    expect(address.x).toBeGreaterThan(label.x + label.width);
    expect(plan.clipped).toBe(false);
    expect(plan.x - (viewport.x + viewport.width)).toBe(4);
    expect(plan.x + plan.width).toBeLessThan(button.x);
    expect(button.clipped).toBe(false);
  }
});

test("opens and returns from the settings page in the same popover", async () => {
  const email = "person@example.com";
  const app = await openUsage(quotas(16, 38), email);
  await app.reopen();
  await app.waitFor("text:刚刚更新");
  expect(app.viewStyle(SETTINGS)?.backgroundColor).toBeFalsy();

  await app.press(SETTINGS);
  expect(app.windowIds()).toEqual(["usage"]);
  expect(app.window("usage").state()).toMatchObject({ contentBounds: { size: { width: 280, height: 180 } } });
  expect(app.texts()).toContain("样式");
  for (const title of ["线性进度条", "分段状态条", "环形进度", "刻度仪表"]) {
    expect(app.texts()).not.toContain(title);
    expect(app.enabled(`role:button[${title}]`)).toBe(true);
  }
  expect(app.shows(REFRESH)).toBe(false);
  expect(app.accessibility("id:usage-style-linear")?.selected).toBe(true);
  expect(app.accessibility("id:usage-style-segmented")?.selected).toBe(false);
  expect(app.enabled("role:button[分段状态条]")).toBe(true);
  await app.scroll("id:settings-scroll", 40);

  for (const scheme of ["light", "dark"] as const) {
    await app.setColorScheme(scheme);
    const panel = app.layout("id:usage-popover")!;
    const title = app.layout("text:设置")!;
    const back = app.layout(BACK)!;
    expect(title.x + title.width / 2).toBe(panel.x + panel.width / 2);
    expect(title.y + title.height / 2).toBe(back.y + back.height / 2);
    const linear = app.layout("id:usage-style-linear")!;
    const segmented = app.layout("id:usage-style-segmented")!;
    const circular = app.layout("id:usage-style-circular")!;
    const gauge = app.layout("id:usage-style-gauge")!;
    const scroll = app.layout("id:settings-scroll")!;
    expect(scroll.x + scroll.width - (segmented.x + segmented.width)).toBe(12);
    expect(linear.clipped).toBe(false);
    expect(segmented).toMatchObject({ y: linear.y, height: linear.height, clipped: false });
    expect(Math.abs(segmented.width - linear.width)).toBeLessThanOrEqual(1);
    expect(segmented.x - (linear.x + linear.width)).toBe(8);
    expect(circular).toMatchObject({ x: linear.x, height: linear.height, clipped: false });
    expect(circular.y - (linear.y + linear.height)).toBe(8);
    expect(Math.abs(circular.width - linear.width)).toBeLessThanOrEqual(1);
    expect(gauge).toMatchObject({ x: segmented.x, y: circular.y, width: segmented.width, height: linear.height, clipped: false });
    for (const id of ["linear", "segmented", "circular", "gauge"]) {
      expect(app.count(`id:usage-style-${id} >> id:usage-meter-${id}`)).toBe(2);
      expect(app.count(`id:usage-style-${id} >> id:usage-style-selected`)).toBe(0);
      for (const value of [75, 45]) {
        const preview = `id:usage-style-${id} >> id:preview-${value}`;
        expect(app.layout(preview)?.clipped).toBe(false);
        expect(app.layout(`${preview} >> id:usage-meter-${id}`)?.clipped).toBe(false);
      }
      const card = app.layout(`id:usage-style-${id}`)!;
      const first = app.layout(`id:usage-style-${id} >> id:preview-75`)!;
      const second = app.layout(`id:usage-style-${id} >> id:preview-45`)!;
      expect(Math.abs((first.y + second.y + second.height) / 2 - (card.y + card.height / 2))).toBeLessThanOrEqual(1);
    }
    for (const id of ["circular", "gauge"]) {
      expect(app.shows(`id:usage-style-${id} >> text:75%`)).toBe(true);
      expect(app.shows(`id:usage-style-${id} >> text:45%`)).toBe(true);
    }
    for (const value of [75, 45]) {
      const preview = `id:usage-style-segmented >> id:preview-${value}`;
      const first = app.layout(`${preview} >> id:usage-segment-0`)!;
      const next = app.layout(`${preview} >> id:usage-segment-1`)!;
      expect(first.height).toBe(3);
      expect(first.width).toBeGreaterThanOrEqual(first.height * 2);
      expect(next.x - (first.x + first.width)).toBe(2);
      for (let index = 0; index < 10; index += 1) expect(app.shows(`${preview} >> id:usage-segment-${index}`)).toBe(true);
      expect(app.viewStyle(`${preview} >> id:usage-segment-0 >> id:usage-segment-fill`)?.backgroundColor)
        .toBe(scheme === "light" ? "#171717ff" : "#fafafaff");
    }
    expect(app.viewStyle("id:usage-style-linear")?.backgroundColor).toBe(scheme === "light" ? "#f5f5f5ff" : "#262626ff");
    expect(app.viewStyle("id:usage-style-segmented")?.backgroundColor).toBeFalsy();
  }

  await app.hover("id:usage-style-gauge");
  await app.clock!.fastForward(600);
  expect(app.texts()).toContain("刻度仪表");

  await app.press(BACK);
  expect(app.shows("id:settings-page")).toBe(false);
  expect(app.texts()).not.toContain(email);
  expect(app.texts()).toContain("84%");
  expect(app.shows(BLUR_ACCOUNT)).toBe(false);
  expect(app.enabled(REFRESH)).toBe(true);

  await app.press(SETTINGS);
  await app.keyboard.press("Escape");
  expect(app.window("usage").state()).toMatchObject({ visible: false });
  await app.reopen();
  expect(app.shows("id:settings-page")).toBe(false);
  expect(app.shows(SETTINGS)).toBe(true);
  expect(app.requests()).toHaveLength(3);
});

test("switches both quota meters and restores the saved choice in a new instance", async () => {
  const data = quotas(16, 92);
  let requests = 0;
  const app = await openUsage(() => ++requests <= 2 ? data : quotas(65, 100));
  await app.reopen();
  await app.waitFor("text:84%");
  const sessionBar = "role:progressbar[5 小时额度]";
  const weeklyBar = "role:progressbar[每周额度，余量低]";
  const meterLayouts = [app.layout(sessionBar), app.layout(weeklyBar)];
  const contentLayout = app.layout("id:usage-content");
  expect(app.count("id:usage-meter-linear")).toBe(2);

  await app.press(SETTINGS);
  await app.press("id:usage-style-segmented");
  expect(app.shows("id:settings-page")).toBe(false);
  expect(app.count("id:usage-meter-segmented")).toBe(2);
  await app.waitUntil(() => storedSettings(app.storage())?.usageStyle === "segmented");
  await app.press(SETTINGS);
  expect(app.accessibility("id:usage-style-linear")?.selected).toBe(false);
  expect(app.accessibility("id:usage-style-segmented")?.selected).toBe(true);
  expect(app.viewStyle("id:usage-style-linear")?.backgroundColor).toBeFalsy();
  expect(app.viewStyle("id:usage-style-segmented")?.backgroundColor).toBe("#f5f5f5ff");
  await app.press(BACK);

  expect(app.count("id:usage-meter-segmented")).toBe(2);
  expect(app.layout("id:usage-window-5h >> id:usage-segment-0")?.height).toBe(7);
  expect(app.count("id:usage-meter-linear")).toBe(0);
  expect([app.layout(sessionBar), app.layout(weeklyBar)]).toEqual(meterLayouts);
  expect(app.layout("id:usage-content")).toEqual(contentLayout);
  expect(app.texts()).toContain("84%");
  expect(app.texts()).toContain("8%");
  const partial = "id:usage-window-5h >> id:usage-segment-8";
  const partialWidth = app.layout(partial)!.width;
  const fillWidth = app.layout(`${partial} >> id:usage-segment-fill`)!.width;
  expect(Math.abs(fillWidth - partialWidth * 0.4)).toBeLessThanOrEqual(1);
  expect(app.shows("id:usage-window-5h >> id:usage-segment-9")).toBe(true);
  expect(app.shows("id:usage-window-5h >> id:usage-segment-9 >> id:usage-segment-fill")).toBe(false);
  expect(app.viewStyle("id:usage-window-7d >> id:usage-segment-0 >> id:usage-segment-fill")?.backgroundColor).toBe("#666666ff");
  expect(app.requests()).toHaveLength(2);
  await app.press(REFRESH);
  await app.waitFor("text:35%");
  expect(app.count("id:usage-meter-segmented")).toBe(2);
  expect(app.texts()).toContain("0%");

  const savedStorage = app.storage();
  app.dispose();
  const restarted = await openUsage(data, undefined, savedStorage);
  await restarted.reopen();
  await restarted.waitFor("id:usage-meter-segmented");
  expect(restarted.count("id:usage-meter-segmented")).toBe(2);
  await restarted.press(SETTINGS);
  expect(restarted.accessibility("id:usage-style-segmented")?.selected).toBe(true);
  await restarted.press("id:usage-style-linear");
  await restarted.waitUntil(() => storedSettings(restarted.storage())?.usageStyle === "linear");
  expect(restarted.shows("id:settings-page")).toBe(false);
  expect(restarted.count("id:usage-meter-linear")).toBe(2);
});

test("switches to circular meters with shared usage and restores the selection", async () => {
  let requests = 0;
  const app = await openUsage(() => ++requests <= 2 ? quotas(16, 92) : quotas(65, 100), "person@example.com");
  await app.reopen();
  await app.waitFor("text:84%");
  const footer = app.layout(REFRESH)!;
  expect(app.layout("id:usage-content")?.height).toBe(116);
  await app.press(SETTINGS);
  await app.press("id:usage-style-circular");
  await app.waitUntil(() => storedSettings(app.storage())?.usageStyle === "circular");
  expect(app.shows("id:settings-page")).toBe(false);
  expect(app.count("id:usage-meter-circular")).toBe(2);
  expect(app.requests()).toHaveLength(2);
  expect(app.texts()).toContain("84%");
  expect(app.texts()).toContain("8%");
  expect(app.texts()).toContain("5 小时");
  expect(app.texts()).toContain("7 天");
  expect(app.layout(REFRESH)).toEqual(footer);
  expect(app.layout("id:usage-content")?.height).toBe(116);
  const session = app.layout("id:usage-window-5h >> id:usage-meter-circular")!;
  const weekly = app.layout("id:usage-window-7d >> id:usage-meter-circular")!;
  expect(session).toMatchObject({ width: 64, height: 64, clipped: false });
  expect(weekly).toMatchObject({ width: 64, height: 64, y: session.y, clipped: false });
  expect(weekly.x).toBeGreaterThan(session.x);
  expect(app.shows("id:usage-window-5h >> text:84%")).toBe(true);
  expect(app.shows("id:usage-window-7d >> text:8%")).toBe(true);
  expect(app.shows("role:progressbar[5 小时额度]")).toBe(true);
  expect(app.shows("role:progressbar[每周额度，余量低]")).toBe(true);
  await app.setColorScheme("dark");
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#171717ff");
  expect(app.layout("id:usage-window-5h >> id:usage-meter-circular")?.clipped).toBe(false);
  await app.press(REFRESH);
  await app.waitFor("text:35%");
  expect(app.shows("id:usage-window-7d >> text:0%")).toBe(true);
  const saved = app.storage();
  app.dispose();
  const restarted = await openUsage(quotas(16, 92), undefined, saved);
  await restarted.reopen();
  await restarted.waitFor("id:usage-meter-circular");
  expect(restarted.count("id:usage-meter-circular")).toBe(2);
  await restarted.press(SETTINGS);
  await restarted.press("id:usage-style-segmented");
  expect(restarted.count("id:usage-meter-segmented")).toBe(2);
  await restarted.press(SETTINGS);
  await restarted.press("id:usage-style-linear");
  expect(restarted.count("id:usage-meter-linear")).toBe(2);
});

test("keeps segmented meters empty without data and falls back for an invalid saved style", async () => {
  const segmented = await openUsage(EMPTY_USAGE, undefined, settingsStorage({ usageStyle: "segmented" }));
  await segmented.reopen();
  await segmented.waitFor("id:usage-meter-segmented");
  expect(segmented.texts().filter((value) => value === "—")).toHaveLength(2);
  expect(segmented.texts()).not.toContain("0%");
  expect(segmented.shows("id:usage-window-5h >> id:usage-segment-0")).toBe(true);
  expect(segmented.shows("id:usage-window-5h >> id:usage-segment-0 >> id:usage-segment-fill")).toBe(false);
  segmented.dispose();

  const fallback = await openUsage(EMPTY_USAGE, undefined, settingsStorage({ usageStyle: "obsolete", accountBlurred: "yes" }));
  await fallback.reopen();
  expect(fallback.count("id:usage-meter-linear")).toBe(2);
});

test("uses default settings on first launch", async () => {
  const email = "person@example.com";
  const app = await openUsage(quotas(16, 38), email);
  await app.reopen();
  await app.waitFor("text:刚刚更新");
  // 默认额度样式为线性。
  expect(app.count("id:usage-meter-linear")).toBe(2);
  expect(app.count("id:usage-meter-segmented")).toBe(0);
  expect(app.shows("id:usage-email")).toBe(false);
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 120);
  // 默认不模糊账号：展示“模糊账号信息”按钮且邮箱明文可见。
  expect(app.shows(BLUR_ACCOUNT)).toBe(true);
  expect(app.shows(SHOW_ACCOUNT)).toBe(false);
  expect(app.texts()).toContain(email);
});

test("persists account blur and restores it after restart", async () => {
  const email = "person@example.com";
  const app = await openUsage(quotas(16, 38), email);
  await app.reopen();
  await app.waitFor("text:刚刚更新");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 120);
  expect(app.shows(BLUR_ACCOUNT)).toBe(true);

  await app.press(BLUR_ACCOUNT);
  expect(app.shows(SHOW_ACCOUNT)).toBe(true);
  // 修改后立即写入统一设置结构。
  await app.waitUntil(() => storedSettings(app.storage())?.accountBlurred === true);

  const savedStorage = app.storage();
  app.dispose();

  const restarted = await openUsage(quotas(16, 38), email, savedStorage);
  await restarted.reopen();
  await restarted.waitFor("text:刚刚更新");
  await restarted.press(SETTINGS);
  await restarted.scroll("id:settings-scroll", 120);
  await restarted.waitFor(SHOW_ACCOUNT);
  expect(restarted.shows(SHOW_ACCOUNT)).toBe(true);
  expect(restarted.texts()).toContain(email);
});

test("ignores the legacy usageStyle key on startup", async () => {
  // 旧的扁平键 usageStyle 不再读取，回退默认线性样式。
  const app = await openUsage(EMPTY_USAGE, undefined, { usageStyle: "segmented" });
  await app.reopen();
  expect(app.count("id:usage-meter-linear")).toBe(2);
  expect(app.count("id:usage-meter-segmented")).toBe(0);
});

test("toggles account blur without changing the text, layout, or usage", async () => {
  const email = "person@example.com";
  const app = await openUsage(quotas(16, 38), email);
  await app.reopen();
  await app.waitFor("text:刚刚更新");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 120);
  const address = app.layout(`text:${email}`);
  const plan = app.layout("text:(Plus)");

  expect(app.layout("id:usage-plan")!.x).toBeLessThan(app.layout(BLUR_ACCOUNT)!.x);
  expect(app.viewStyle(BLUR_ACCOUNT)?.backgroundColor).toBeFalsy();
  expect(app.viewStyle(BLUR_ACCOUNT)?.opacity).toBeLessThan(1);
  await app.hover(BLUR_ACCOUNT);
  expect(app.viewStyle(BLUR_ACCOUNT)?.opacity).toBe(1);
  expect(app.viewStyle(BLUR_ACCOUNT)?.backgroundColor).toBeFalsy();

  await app.press(BLUR_ACCOUNT);
  expect(app.shows(SHOW_ACCOUNT)).toBe(true);
  expect(app.texts()).toContain(email);
  expect(app.texts()).toContain("(Plus)");
  expect(app.layout(`text:${email}`)).toEqual(address);
  expect(app.layout("text:(Plus)")).toEqual(plan);
  await app.setColorScheme("dark");
  expect(app.shows(SHOW_ACCOUNT)).toBe(true);

  await app.press(SHOW_ACCOUNT);
  expect(app.shows(BLUR_ACCOUNT)).toBe(true);
  expect(app.texts()).toContain(email);
  expect(app.texts()).toContain("(Plus)");
  expect(app.requests()).toHaveLength(2);
});

test("shows an email without inventing a missing subscription", async () => {
  const app = await openUsage(EMPTY_USAGE, "person@example.com");
  await app.reopen();
  await app.waitFor("text:暂无额度数据");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 120);
  await app.waitFor("text:person@example.com");
  expect(app.shows("id:usage-plan")).toBe(false);
});

test("updates the countdown and snapshot age while the popover stays open", async () => {
  const app = await openUsage(quotas(16, 38));
  await app.reopen();
  await app.waitFor("5 小时");
  await app.clock!.fastForward(61_000);
  expect(app.texts()).toContain("4 小时 59 分钟");
  expect(app.texts()).toContain("1 分钟前更新");
  expect(app.requests()).toHaveLength(2);
});

test("identifies a timeout without inventing usage", async () => {
  const app = await openUsage({ ...quotas(16, 38), delay: 20_000 });
  await app.reopen();
  await app.waitUntil(() => app.requests().length === 1);
  await app.clock!.fastForward(10_100);
  await app.waitFor("请求超时");
  expect(app.texts()).toContain("暂无额度数据");
  expect(app.texts().filter((text) => text === "—")).toHaveLength(2);
});

test("holds all refreshes until Retry-After expires on a first-request 429", async () => {
  let requests = 0;
  const app = await openUsage(() => ++requests === 1
    ? { status: 429, headers: { "Retry-After": "420" } }
    : quotas(0, 100));
  await app.reopen();
  await app.waitFor("请求受限");
  expect(app.texts()).toContain("暂无额度数据");
  expect(app.texts().filter((text) => text === "—")).toHaveLength(2);
  expect(app.texts()).not.toContain("0%");

  await app.press(REFRESH);
  await app.clock!.fastForward(419_000);
  expect(requests).toBe(1);
  await app.clock!.fastForward(2_000);
  await app.waitFor("100%");
  expect(requests).toBe(2);
  expect(app.texts()).toContain("0%");
});

test("retries a 5xx after one minute without dropping cached usage", async () => {
  let requests = 0;
  const app = await openUsage(() => {
    requests++;
    if (requests <= 2) return quotas(16, 38);
    if (requests === 3) return { status: 503 };
    return quotas(25, 42);
  });
  await app.reopen();
  await app.waitFor("84%");
  await app.press(REFRESH);
  await app.waitFor("服务暂不可用");
  expect(app.texts()).toContain("84%");
  await app.clock!.fastForward(59_000);
  expect(requests).toBe(3);
  await app.clock!.fastForward(2_000);
  await app.waitFor("75%");
  expect(requests).toBe(4);
});

test("refreshes on wake when the scheduled refresh is overdue", async () => {
  let requests = 0;
  const app = await openUsage(() => ++requests <= 2 ? quotas(16, 38) : quotas(25, 45));
  await app.reopen();
  await app.waitFor("84%");
  await app.wake();
  expect(requests).toBe(2);
  await app.clock!.setSystemTime(TEST_TIME + 600_000);
  await app.wake();
  await app.waitFor("75%");
  expect(requests).toBe(3);
});

test("tray bars change independently and distinguish unknown from zero", () => {
  // 将托盘图标 data URL 解码为 SVG 字符串，便于断言其中的图形元素。
  const decodeIcon = (url: string) => decodeURIComponent(url.split(",", 2)[1]);
  const hasUsage = decodeIcon(trayIcon([84, 62]));

  expect(hasUsage).toContain('y="5" width="16.8"');
  expect(hasUsage).toContain('y="14" width="12.4"');
  expect(decodeIcon(trayIcon([null, 0]))).toContain('stroke-dasharray="2 3"');
  expect(trayIcon([null, 0])).not.toBe(trayIcon([0, 0]));
  expect(trayTooltip([null, 0])).toBe("Codex\n5 小时额度：暂无数据\n每周额度：剩余 0%");
});

test("places the popover inside the work area of the clicked tray icon", () => {
  const displays = [
    {
      primary: true,
      bounds: { origin: { x: 0, y: 0 }, size: { width: 1600, height: 900 } },
      visibleBounds: { origin: { x: 0, y: 0 }, size: { width: 1600, height: 860 } },
    },
    {
      primary: false,
      bounds: { origin: { x: -1200, y: 0 }, size: { width: 1200, height: 900 } },
      visibleBounds: { origin: { x: -1200, y: 0 }, size: { width: 1200, height: 860 } },
    },
  ];
  const size = { width: 280, height: 240 };
  const icon = { origin: { x: -60, y: 868 }, size: { width: 20, height: 20 } };

  expect(positionPopover(icon, displays, size)).toEqual({ x: -280, y: 614 });
  expect(positionPopover(null, displays, size)).toEqual({ x: 1314, y: 614 });

  const sideTaskbar = {
    ...displays[0],
    visibleBounds: { origin: { x: 40, y: 0 }, size: { width: 1560, height: 900 } },
  };
  const sideIcon = { origin: { x: 8, y: 800 }, size: { width: 20, height: 20 } };
  expect(positionPopover(sideIcon, [sideTaskbar], size)).toEqual({ x: 46, y: 660 });
});

test("switches to gauge without fetching and restores it with missing data", async () => {
  const app = await openUsage(quotas(16, 92));
  await app.reopen();
  await app.waitFor("text:84%");
  const footer = app.layout(REFRESH);
  expect(app.layout("id:usage-content")?.height).toBe(116);
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 40);
  expect(app.layout("id:usage-style-gauge")?.clipped).toBe(false);
  await app.press("id:usage-style-gauge");
  await app.waitUntil(() => storedSettings(app.storage())?.usageStyle === "gauge");
  expect(app.shows("id:settings-page")).toBe(false);
  expect(app.requests()).toHaveLength(2);
  expect(app.count("id:usage-meter-gauge")).toBe(2);
  expect(app.layout(REFRESH)).toEqual(footer);
  expect(app.layout("id:usage-content")?.height).toBe(116);
  const first = app.layout("id:usage-window-5h >> id:usage-meter-gauge")!;
  const second = app.layout("id:usage-window-7d >> id:usage-meter-gauge")!;
  expect(first).toMatchObject({ width: 64, height: 64, clipped: false });
  expect(second).toMatchObject({ y: first.y, width: 64, height: 64, clipped: false });
  expect(second.x).toBeGreaterThan(first.x);
  expect(app.shows("id:usage-window-5h >> text:84%")).toBe(true);
  expect(app.shows("role:progressbar[每周额度，余量低]")).toBe(true);
  await app.setColorScheme("dark");
  expect(app.layout("id:usage-window-5h >> id:usage-meter-gauge")?.clipped).toBe(false);
  const saved = app.storage();
  app.dispose();
  const restarted = await openUsage(EMPTY_USAGE, undefined, saved);
  await restarted.reopen();
  await restarted.waitFor("id:usage-meter-gauge");
  expect(restarted.count("id:usage-meter-gauge")).toBe(2);
  expect(restarted.texts().filter((value) => value === "—")).toHaveLength(2);
  await restarted.press(SETTINGS);
  expect(restarted.accessibility("id:usage-style-gauge")?.selected).toBe(true);
});

test("persists appearance and follows system changes when selected", async () => {
  const app = await openUsage(quotas(16, 38), undefined, settingsStorage({ usageStyle: "gauge", accountBlurred: true }));
  await app.reopen();
  await app.waitFor("id:usage-meter-gauge");
  await app.setColorScheme("light");
  await app.press(SETTINGS);
  expect(app.accessibility("id:appearance-system")?.selected).toBe(true);
  for (const id of ["light", "dark", "system"]) expect(app.layout(`id:appearance-${id}`)?.clipped).toBe(false);
  await app.press("id:appearance-dark");
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#171717ff");
  expect(app.accessibility("id:appearance-dark")?.selected).toBe(true);
  await app.waitUntil(() => storedSettings(app.storage())?.appearance === "dark");
  expect(storedSettings(app.storage())).toMatchObject({ usageStyle: "gauge", accountBlurred: true });
  await app.setColorScheme("light");
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#171717ff");
  await app.press("id:appearance-light");
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#ffffffff");
  await app.setColorScheme("dark");
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#ffffffff");
  await app.press("id:appearance-system");
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#171717ff");
  await app.setColorScheme("light");
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#ffffffff");
  await app.press("id:appearance-dark");
  await app.waitUntil(() => storedSettings(app.storage())?.appearance === "dark");
  await app.press(BACK);
  expect(app.viewStyle("id:usage-popover")?.backgroundColor).toBe("#171717ff");
  expect(app.requests()).toHaveLength(2);
  const saved = app.storage();
  app.dispose();
  const restarted = await openUsage(quotas(16, 38), undefined, saved);
  await restarted.reopen();
  await restarted.waitFor("id:usage-meter-gauge");
  await restarted.waitUntil(() => restarted.viewStyle("id:usage-popover")?.backgroundColor === "#171717ff");
  await restarted.press(SETTINGS);
  expect(restarted.accessibility("id:appearance-dark")?.selected).toBe(true);
});

test("returns to usage when choosing the current style", async () => {
  const app = await openUsage(quotas(16, 38));
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  await app.press("id:usage-style-linear");
  expect(app.shows("id:settings-page")).toBe(false);
  expect(app.count("id:usage-meter-linear")).toBe(2);
  expect(app.requests()).toHaveLength(2);
});

test("scrolls settings beneath a fixed header and persists the update switch", async () => {
  const app = await openUsage(quotas(16, 38));
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  const title = app.layout("text:设置")!;
  const back = app.layout(BACK)!;
  await app.scroll("id:settings-scroll", 500);
  expect(app.layout("text:设置")).toEqual(title);
  expect(app.layout(BACK)).toEqual(back);
  expect(app.shows("text:Yuheng")).toBe(true);
  expect(app.shows(`text:v.${appConfig.version}`)).toBe(true);
  expect(app.shows("text:更新")).toBe(true);
  expect(app.layout("id:update-status")!.y).toBeGreaterThan(app.layout("text:Yuheng")!.y);
  expect(app.layout("text:相关链接")!.y).toBeGreaterThan(app.layout("id:update-status")!.y);
  expect(app.layout("id:update-status")!.y + app.layout("id:update-status")!.height / 2)
    .toBe(app.layout("id:update-check")!.y + app.layout("id:update-check")!.height / 2);
  expect(app.accessibility("id:settings-auto-update")?.checked).toBe("false");
  expect(app.accessibility("id:settings-launch-at-login")?.checked).toBe("false");
  await app.scroll("id:settings-scroll", -40);
  for (const scheme of ["light", "dark"] as const) {
    await app.setColorScheme(scheme);
    expect(app.layout("id:settings-auto-update")?.clipped).toBe(false);
    expect(app.layout("id:settings-launch-at-login")?.clipped).toBe(false);
    const scroll = app.layout("id:settings-scroll")!;
    const toggle = app.layout("id:settings-auto-update")!;
    expect(scroll.x + scroll.width - (toggle.x + toggle.width)).toBe(12);
  }
  await app.scroll("id:settings-scroll", 40);
  expect(app.layout("id:link-github")?.clipped).toBe(false);
  expect(app.shows("text:相关链接")).toBe(true);
  const linksLabel = app.layout("text:相关链接")!;
  const github = app.layout("id:link-github")!;
  expect(github.y + github.height / 2).toBe(linksLabel.y + linksLabel.height / 2);
  expect(app.shows("id:link-website")).toBe(false);
  expect(linksLabel.y).toBeGreaterThan(app.layout("text:Yuheng")!.y);
  await app.press("id:link-github");
  expect(app.openedUrls()).toEqual(["https://github.com/llds66/yu-heng"]);
  await app.scroll("id:settings-scroll", -40);
  await app.press("id:settings-auto-update");
  expect(app.enabled("id:settings-launch-at-login")).toBe(false);
  expect(app.accessibility("id:settings-auto-update")?.checked).toBe("true");
  expect(app.accessibility("id:settings-launch-at-login")?.checked).toBe("false");
  await app.waitUntil(() => storedSettings(app.storage())?.autoUpdate === true);
  expect(app.requests()).toHaveLength(2);
  await app.press(BACK);
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  expect(app.accessibility("id:settings-auto-update")?.checked).toBe("true");
  expect(app.accessibility("id:settings-launch-at-login")?.checked).toBe("false");
});

test("checks and downloads manually while auto update is disabled, then confirms installation", async () => {
  let checks = 0;
  let downloads = 0;
  let installs = 0;
  const app = await openUsage(quotas(16, 38), undefined, undefined, {
    nsh: { appInfo: { id: "com.lldsss.yuheng", name: "Yuheng", version: "0.1.0", build: 1, development: false } },
    "nsh/updater": {
      checkForUpdate: async () => { checks++; return { version: "0.2.0", url: "https://example.com/update.zip", canInstall: true, shell: false }; },
      downloadUpdate: async () => { downloads++; },
      installAndRestart: async () => { installs++; throw new Error("test install failure"); },
    },
  });
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  expect(app.accessibility("id:settings-auto-update")?.checked).toBe("false");
  expect(checks).toBe(0);
  await app.press("id:update-check");
  await app.waitFor("text:发现新版本 v0.2.0");
  expect(app.layout("id:update-download")!.y + app.layout("id:update-download")!.height / 2)
    .toBe(app.layout("id:update-status")!.y + app.layout("id:update-status")!.height / 2);
  expect(app.layout("id:update-download")!.clipped).toBe(false);
  expect(downloads).toBe(0);
  await app.press("id:update-download");
  await app.waitFor("text:v0.2.0 已下载");
  expect(downloads).toBe(1);
  expect(app.shows("id:update-check")).toBe(false);
  expect(app.layout("id:update-install")!.y + app.layout("id:update-install")!.height / 2)
    .toBe(app.layout("id:update-status")!.y + app.layout("id:update-status")!.height / 2);
  expect(app.layout("id:update-install")!.clipped).toBe(false);
  await app.keyboard.press("Escape");
  await app.reopen();
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  expect(app.shows("text:v0.2.0 已下载")).toBe(true);
  app.onDialog(() => "取消");
  await app.press("id:update-install");
  expect(installs).toBe(0);
  app.onDialog(() => "安装并重启");
  await app.press("id:update-install");
  await app.waitFor("text:安装失败");
  expect(installs).toBe(1);
  expect(app.shows("id:update-retry")).toBe(true);
  expect(app.shows("id:update-check")).toBe(false);
});

test("restores the automatic update switch when saving fails", async () => {
  const app = await openUsage(quotas(16, 38), undefined, undefined, {
    nsh: { "Storage.setItem": async () => { throw new Error("private detail"); } },
  });
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  await app.press("id:settings-auto-update");
  await app.waitFor("id:auto-update-save-error");
  expect(app.accessibility("id:settings-auto-update")?.checked).toBe("false");
  expect(app.enabled("id:settings-auto-update")).toBe(true);
});

test("shows update errors and allows a manual retry with auto update disabled", async () => {
  let checks = 0;
  const app = await openUsage(quotas(16, 38), undefined, undefined, {
    nsh: { appInfo: { id: "com.lldsss.yuheng", name: "Yuheng", version: "0.1.0", build: 1, development: false } },
    "nsh/updater": {
      checkForUpdate: async () => { checks++; if (checks === 1) throw new Error("offline"); return null; },
      downloadUpdate: async () => {},
      installAndRestart: async () => {},
    },
  });
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  await app.press("id:update-check");
  await app.waitFor("text:检查失败");
  await app.press("id:update-retry");
  await app.waitFor("text:已是最新版本");
  expect(checks).toBe(2);
});

test("offers a manual download when the update cannot install itself", async () => {
  const app = await openUsage(quotas(16, 38), undefined, undefined, {
    nsh: { appInfo: { id: "com.lldsss.yuheng", name: "Yuheng", version: "0.1.0", build: 1, development: false } },
    "nsh/updater": {
      checkForUpdate: async () => ({ version: "0.2.0", url: "https://example.com/update.zip", canInstall: false, shell: false }),
      downloadUpdate: async () => {},
      installAndRestart: async () => {},
    },
  });
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  await app.press("id:update-check");
  await app.waitFor("id:update-manual-download");
  expect(app.shows("id:update-download")).toBe(false);
  expect(app.shows("id:update-install")).toBe(false);
  await app.press("id:update-manual-download");
  expect(app.openedUrls()).toContain("https://example.com/update.zip");
});

test("restores the automatic update preference and checks only on enabled starts", async () => {
  let checks = 0;
  const modules = {
    nsh: { appInfo: { id: "com.lldsss.yuheng", name: "Yuheng", version: "0.1.0", build: 1, development: false } },
    "nsh/updater": {
      checkForUpdate: async () => { checks++; return null; },
      downloadUpdate: async () => {},
      installAndRestart: async () => {},
    },
  };
  const app = await openUsage(quotas(16, 38), undefined, settingsStorage({ autoUpdate: true }), modules);
  await app.waitUntil(() => checks === 1);
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  expect(app.accessibility("id:settings-auto-update")?.checked).toBe("true");
  await app.press("id:settings-auto-update");
  await app.waitUntil(() => storedSettings(app.storage())?.autoUpdate === false);
  const restarted = await openUsage(quotas(16, 38), undefined, app.storage(), modules);
  await restarted.reopen();
  await restarted.waitFor("text:84%");
  await restarted.press(SETTINGS);
  await restarted.scroll("id:settings-scroll", 500);
  expect(restarted.accessibility("id:settings-auto-update")?.checked).toBe("false");
  expect(checks).toBe(1);
  await restarted.press("id:update-check");
  await restarted.waitFor("text:已是最新版本");
  expect(checks).toBe(2);
});

test("shows an indeterminate download and disables checks while downloading", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const app = await openUsage(quotas(16, 38), undefined, undefined, {
    nsh: { appInfo: { id: "com.lldsss.yuheng", name: "Yuheng", version: "0.1.0", build: 1, development: false } },
    "nsh/updater": {
      checkForUpdate: async () => ({ version: "0.2.0", url: "https://example.com/update.zip", canInstall: true, shell: false }),
      downloadUpdate: async () => { await gate; },
      installAndRestart: async () => {},
    },
  });
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  await app.press("id:update-check");
  await app.waitFor("id:update-download");
  const pending = app.press("id:update-download");
  await new Promise<void>((resolve) => setTimeout(resolve, 100));
  expect(app.shows("text:正在下载…")).toBe(true);
  expect(app.enabled("id:update-check")).toBe(false);
  release();
  await pending;
  await app.waitFor("text:v0.2.0 已下载");
});

test("reads and changes Windows launch at login without using storage", async () => {
  let enabled = true;
  let fail = false;
  const writes: boolean[] = [];
  let reads = 0;
  const app = await openUsage(quotas(16, 38), undefined, undefined, {
    nsh: { appInfo: { id: "com.lldsss.yuheng", name: "Yuheng", version: "0.1.0", build: 1, development: false } },
    "nsh/desktop": {
      "Application.launchAtLogin": async () => { reads++; return enabled; },
      "Application.setLaunchAtLogin": async (value: boolean) => {
        writes.push(value);
        if (fail) throw new Error("mock write failure");
        enabled = value;
      },
    },
  });
  await app.reopen();
  await app.waitFor("text:84%");
  const storage = app.storage();
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  await app.waitUntil(() => app.enabled("id:settings-launch-at-login"));
  expect(app.accessibility("id:settings-launch-at-login")?.checked).toBe("true");
  await app.press("id:settings-launch-at-login");
  await app.waitUntil(() => app.accessibility("id:settings-launch-at-login")?.checked === "false");
  expect(writes).toEqual([false]);
  await app.press("id:settings-launch-at-login");
  await app.waitUntil(() => app.accessibility("id:settings-launch-at-login")?.checked === "true");
  expect(writes).toEqual([false, true]);
  expect(reads).toBe(3);
  fail = true;
  await app.press("id:settings-launch-at-login");
  await app.waitUntil(() => app.enabled("id:settings-launch-at-login"));
  expect(app.accessibility("id:settings-launch-at-login")?.checked).toBe("true");
  expect(app.storage()).toEqual(storage);
  await app.press(BACK);
  enabled = false;
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  await app.waitUntil(() => app.enabled("id:settings-launch-at-login"));
  expect(app.accessibility("id:settings-launch-at-login")?.checked).toBe("false");
  expect(reads).toBe(4);
});

test("blocks duplicate startup changes during a pending write", async () => {
  let enabled = false;
  let reads = 0;
  let writes = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const app = await openUsage(quotas(16, 38), undefined, undefined, {
    nsh: { appInfo: { id: "com.lldsss.yuheng", name: "Yuheng", version: "0.1.0", build: 1, development: false } },
    "nsh/desktop": {
      "Application.launchAtLogin": async () => { reads++; return enabled; },
      "Application.setLaunchAtLogin": async (value: boolean) => { writes++; await gate; enabled = value; },
    },
  });
  await app.reopen();
  await app.waitFor("text:84%");
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  await app.waitUntil(() => app.enabled("id:settings-launch-at-login"));
  expect(app.accessibility("id:settings-launch-at-login")?.checked).toBe("false");
  const changing = app.press("id:settings-launch-at-login");
  await new Promise<void>((resolve) => setTimeout(resolve, 100));
  expect(app.enabled("id:settings-launch-at-login")).toBe(false);
  expect(writes).toBe(1);
  expect(reads).toBe(1);
  release();
  await changing;
  await app.waitUntil(() => app.enabled("id:settings-launch-at-login"));
  await app.press(BACK);
  await app.press(SETTINGS);
  await app.scroll("id:settings-scroll", 500);
  await app.waitUntil(() => app.enabled("id:settings-launch-at-login"));
  expect(writes).toBe(1);
  expect(reads).toBe(3);
  expect(app.accessibility("id:settings-launch-at-login")?.checked).toBe("true");
});
