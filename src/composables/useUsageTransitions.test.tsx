import { expect, open, test } from "nsh/test";

test("prepares zero before showing and uses the latest hidden refresh", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 } });
  app.clock!.pause();
  await app.press("set-85");
  await app.clock!.runFor(500);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await app.press("hide");
    await app.press("prepare");
    expect(app.texts()).toContain("0.00");
    await app.press("set-72");
    expect(app.texts()).toContain("0.00");
    await app.press("show");
    expect(app.texts()).toContain("0.00");
    await app.clock!.runFor(250);
    expect(app.texts()).toContain("63.00");
    await app.clock!.runFor(250);
    expect(app.texts()).toContain("72.00");
  }
});

test("interpolates time-based updates and retargets from the current value", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 } });
  app.clock!.pause();
  expect(app.texts()).toContain("0.00");
  await app.press("set-85");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("74.38");
  expect(app.texts()).toContain("74%");
  await app.press("set-85");
  expect(app.texts()).toContain("74.38");
  await app.press("reverse");
  await app.setColorScheme("dark");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("85.00");
  expect(app.texts()).toContain("30.00");
  for (const style of ["segmented", "circular", "gauge", "linear"]) {
    await app.press(style);
    expect(app.texts()).toContain("0.00");
    await app.clock!.runFor(250);
    expect(app.texts()).toContain("74.38");
    expect(app.texts()).toContain("74%");
    await app.clock!.runFor(250);
    expect(app.texts()).toContain("85.00");
  }
  await app.press("set-72");
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("72.00");
  await app.press("set-90");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("87.75");
  await app.press("set-55");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("59.09");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("55.00");
  expect(app.texts()).toContain("30.00");
  await app.press("hide");
  await app.press("show");
  expect(app.texts()).toContain("0.00");
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("55.00");
  await app.setColorScheme("dark");
  expect(app.texts()).toContain("55.00");
  await app.press("clear");
  expect(app.texts()).toContain("—");
  await app.press("set-55");
  expect(app.texts()).toContain("55.00");
});

test("retargets an entrance and cancels an older transition on re-entry", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 } });
  app.clock!.pause();
  await app.press("hide");
  await app.press("set-85");
  expect(app.texts()).toContain("85.00");
  await app.press("show");
  expect(app.texts()).toContain("0.00");
  await app.clock!.runFor(150);
  expect(app.texts()).toContain("55.84");
  await app.press("set-72");
  expect(app.texts()).toContain("55.84");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("69.98");
  await app.press("hide");
  await app.press("show");
  expect(app.texts()).toContain("0.00");
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("72.00");
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("72.00");
});

test("repeatedly cancels 100ms entrances and runs only the latest entrance", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 } });
  app.clock!.pause();
  await app.press("set-85");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await app.clock!.runFor(100);
    expect(app.texts()).toContain("41.48");
    await app.press("hide");
    await app.press("show");
    expect(app.texts()).toContain("0.00");
  }
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("74.38");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("85.00");
  expect(app.texts()).toContain("30.00");
  await app.clock!.runFor(500);
  expect(app.texts()).toContain("85.00");
});

test("updates immediately when reduced motion is enabled", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 }, reducedMotion: true });
  app.clock!.pause();
  await app.press("set-85");
  expect(app.texts()).toContain("85.00");
  await app.press("hide");
  await app.press("show");
  expect(app.texts()).toContain("85.00");
  expect(app.shows("id:linear-trail")).toBe(false);
  await app.press("set-55");
  expect(app.texts()).toContain("55.00");
});

test("rounds only displayed percentages for every chart style", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 }, reducedMotion: true });
  app.clock!.pause();
  for (const style of ["linear", "segmented", "circular", "gauge"]) {
    await app.press(style);
    for (const [value, label] of [[85.32, "85%"], [74.68, "75%"], [99.5, "100%"], [0.45, "0%"]] as const) {
      await app.press(`set-${value}`);
      expect(app.texts()).toContain(value.toFixed(2));
      expect(app.texts()).toContain(label);
    }
  }
});

test("linear glow follows the animated fill and stays absent at zero or without data", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 } });
  app.clock!.pause();
  expect(app.shows("id:linear-glow")).toBe(false);
  await app.press("set-85");
  await app.clock!.runFor(250);
  const bar = app.layout("id:usage-meter-linear")!;
  const glow = app.layout("id:linear-glow")!;
  expect(glow.height).toBe(7);
  expect(glow.x).toBe(bar.x);
  expect(Math.abs(glow.width / bar.width - 0.74375)).toBeLessThanOrEqual(0.01);
  const lightColor = app.viewStyle("id:linear-glow")?.backgroundColor;
  await app.setColorScheme("dark");
  const darkColor = app.viewStyle("id:linear-glow")?.backgroundColor;
  expect(darkColor).not.toBe(lightColor);
  await app.clock!.runFor(250);
  await app.press("set-0");
  await app.clock!.runFor(500);
  expect(app.shows("id:linear-glow")).toBe(false);
  await app.press("set-0.45");
  await app.clock!.runFor(500);
  expect(app.shows("id:linear-glow")).toBe(true);
  expect(app.viewStyle("id:linear-glow")?.backgroundColor).not.toBe(darkColor);
  await app.press("clear");
  expect(app.shows("id:linear-glow")).toBe(false);
});

test("linear trail tracks value changes in either direction and fades without overlapping", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 } });
  app.clock!.pause();
  await app.setColorScheme("dark");
  await app.press("set-51");
  expect(app.shows("id:linear-trail")).toBe(false);
  await app.clock!.runFor(100);
  expect(app.shows("id:linear-trail-increase")).toBe(true);
  await app.clock!.runFor(400);
  expect(app.shows("id:linear-trail")).toBe(false);
  await app.press("set-75");
  expect(app.count("id:linear-trail")).toBe(1);
  expect(app.shows("id:linear-trail-increase")).toBe(true);
  const initialOpacity = app.viewStyle("id:linear-trail")!.opacity;
  await app.setColorScheme("light");
  expect(app.viewStyle("id:linear-trail")!.opacity).toBeLessThan(initialOpacity);
  await app.setColorScheme("dark");
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("72.00");
  const bar = app.layout("id:usage-meter-linear")!;
  const trail = app.layout("id:linear-trail")!;
  const risingTail = app.layout("id:linear-trail-increase")!;
  const tip = app.layout("id:linear-trail-tip")!;
  const halo = app.layout("id:linear-trail-halo")!;
  expect(Math.abs((trail.x - bar.x) / bar.width - 0.72)).toBeLessThanOrEqual(0.01);
  expect(risingTail.width).toBe(32);
  expect(Math.abs(risingTail.x + risingTail.width - trail.x)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(tip.x + tip.width / 2 - trail.x)).toBeLessThanOrEqual(0.5);
  expect(halo).toMatchObject({ width: 32, height: 13, clipped: false });
  expect(app.viewStyle("id:linear-trail")!.opacity).toBeLessThan(initialOpacity);
  await app.clock!.runFor(250);
  expect(app.shows("id:linear-trail")).toBe(false);
  expect(app.shows("id:linear-glow")).toBe(true);

  await app.press("set-92");
  await app.clock!.runFor(500);
  await app.press("set-60");
  expect(app.shows("id:linear-trail-decrease")).toBe(true);
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("64.00");
  const falling = app.layout("id:linear-trail")!;
  const fallingTail = app.layout("id:linear-trail-decrease")!;
  expect(Math.abs((falling.x - bar.x) / bar.width - 0.64)).toBeLessThanOrEqual(0.01);
  expect(fallingTail.width).toBe(32);
  expect(Math.abs(fallingTail.x - falling.x)).toBeLessThanOrEqual(0.5);
  await app.press("set-75");
  expect(app.count("id:linear-trail")).toBe(1);
  expect(app.shows("id:linear-trail-increase")).toBe(true);
  await app.press("hide");
  expect(app.shows("id:linear-trail")).toBe(false);
  await app.press("show");
  expect(app.shows("id:linear-trail")).toBe(false);
  await app.clock!.runFor(100);
  expect(app.shows("id:linear-trail-increase")).toBe(true);
  await app.clock!.runFor(400);
  expect(app.shows("id:linear-trail")).toBe(false);
});

test("entrance trail changes direction on retarget and is cleared on cancellation", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 } });
  app.clock!.pause();
  await app.press("set-85");
  await app.clock!.runFor(100);
  expect(app.texts()).toContain("41.48");
  expect(app.shows("id:linear-trail-increase")).toBe(true);
  await app.press("set-0");
  expect(app.texts()).toContain("41.48");
  expect(app.count("id:linear-trail")).toBe(1);
  expect(app.shows("id:linear-trail-decrease")).toBe(true);
  await app.clock!.runFor(250);
  expect(app.texts()).toContain("5.19");
  await app.press("hide");
  expect(app.shows("id:linear-trail")).toBe(false);
  await app.press("show");
  await app.clock!.runFor(500);
  expect(app.shows("id:linear-trail")).toBe(false);
});

test("linear trail is omitted with reduced motion", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 }, reducedMotion: true });
  app.clock!.pause();
  await app.press("set-51");
  await app.press("set-75");
  expect(app.texts()).toContain("75.00");
  expect(app.shows("id:linear-trail")).toBe(false);
});

test("breathing glow runs only while the visible linear meter is at rest", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 } });
  app.clock!.pause();
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.press("set-85");
  await app.clock!.runFor(250);
  expect(app.shows("id:linear-trail")).toBe(true);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.clock!.runFor(250);
  expect(app.shows("id:linear-trail")).toBe(false);
  expect(app.count("id:linear-breath-glow")).toBe(1);
  const bar = app.layout("id:usage-meter-linear")!;
  const breathing = app.layout("id:linear-breath-glow")!;
  expect(breathing).toMatchObject({ width: 6, height: 7, clipped: false });
  expect(Math.abs((breathing.x + breathing.width / 2 - bar.x) / bar.width - 0.85)).toBeLessThanOrEqual(0.01);
  await app.clock!.runFor(3_200);
  expect(app.count("id:linear-breath-glow")).toBe(1);
  await app.press("set-72");
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  expect(app.shows("id:linear-trail-decrease")).toBe(true);
  await app.clock!.runFor(500);
  expect(app.count("id:linear-breath-glow")).toBe(1);
  await app.press("hide");
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.clock!.runFor(3_000);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.press("show");
  await app.clock!.runFor(100);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.clock!.runFor(400);
  expect(app.count("id:linear-breath-glow")).toBe(1);
  await app.press("circular");
  await app.clock!.runFor(500);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.press("linear");
  await app.clock!.runFor(500);
  expect(app.count("id:linear-breath-glow")).toBe(1);
  await app.press("set-100");
  await app.clock!.runFor(500);
  const atFull = app.layout("id:linear-breath-glow")!;
  expect(atFull.clipped).toBe(false);
  // 布局坐标不包含向左平移 3px 的视觉变换。
  expect(Math.abs(atFull.x - (bar.x + bar.width))).toBeLessThanOrEqual(1);
  await app.press("set-0");
  await app.clock!.runFor(500);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.press("clear");
  expect(app.shows("id:linear-breath-glow")).toBe(false);
});

test("reduced motion never starts breathing glow", async () => {
  const app = await open("./usageTransitionFixture.tsx", { clock: { time: 0 }, reducedMotion: true });
  app.clock!.pause();
  await app.press("set-85");
  expect(app.shows("id:linear-glow")).toBe(true);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
  await app.press("hide");
  await app.press("show");
  await app.clock!.runFor(3_000);
  expect(app.shows("id:linear-breath-glow")).toBe(false);
});
