import { expect, open, test } from "nsh/test";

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
