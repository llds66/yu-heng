import { expect, test } from "nsh/test";
import { createPopoverVisibility } from "./popover-visibility";

test("a tray click following blur closes the popover without reopening it", () => {
  let time = 1_000;
  const visibility = createPopoverVisibility(() => time);
  expect(visibility.toggle()).toBe(true);
  expect(visibility.blur()).toBe(true);
  time += 50;
  expect(visibility.toggle()).toBe(false);
  expect(visibility.toggle()).toBe(true);
  expect(visibility.toggle()).toBe(false);
});

test("an unrelated blur or explicit hide does not block a later tray click", () => {
  let time = 1_000;
  const visibility = createPopoverVisibility(() => time);
  visibility.show();
  expect(visibility.blur()).toBe(true);
  time += 300;
  expect(visibility.toggle()).toBe(true);
  visibility.hide();
  expect(visibility.toggle()).toBe(true);
});
