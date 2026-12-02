import { expect, test } from "nsh/test";
import { gaugeTickCount } from "./GaugeMeter";

test("maps quota percentages to bounded whole gauge ticks", () => {
  expect([undefined, 0, 1, 25, 84, 100, 120, -1].map(gaugeTickCount))
    .toEqual([0, 0, 0, 10, 34, 40, 40, 0]);
});
