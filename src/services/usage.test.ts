import { expect, test } from "nsh/test";
import type { UsageSnapshot } from "../core/types";
import { createUsageService } from "./usage";

test("shares the in-flight promise and aborts the request on stop", async () => {
  let calls = 0;
  let requestSignal: AbortSignal | undefined;
  let resolveResponse!: (snapshot: UsageSnapshot) => void;
  const response = new Promise<UsageSnapshot>((resolve) => { resolveResponse = resolve; });
  const usage = createUsageService({
    id: "codex",
    fetchUsage(signal) {
      calls++;
      requestSignal = signal;
      return response;
    },
  });

  const task = usage.refresh();
  expect(usage.refresh()).toBe(task);
  expect(usage.state().status).toBe("loading");
  await Promise.resolve();
  expect(calls).toBe(1);
  usage.stop();
  expect(requestSignal?.aborted).toBe(true);
  resolveResponse({ providerId: "codex", windows: [], updatedAt: Date.now() });
  await task;
  await usage.refresh();
  expect(calls).toBe(1);
  expect(usage.state().data).toBeNull();
});

test("cancels the scheduled timer when stopped after a successful refresh", async () => {
  const scheduled: number[] = [];
  const cleared: number[] = [];
  const schedule = globalThis.setTimeout;
  const clear = globalThis.clearTimeout;
  const usage = createUsageService({
    id: "codex",
    async fetchUsage() {
      return { providerId: "codex", windows: [], updatedAt: Date.now() };
    },
  });

  try {
    globalThis.setTimeout = (callback, delay) => {
      const timer = schedule(callback, delay);
      scheduled.push(timer);
      return timer;
    };
    globalThis.clearTimeout = (timer) => {
      if (timer !== undefined) cleared.push(timer);
      clear(timer);
    };
    await usage.refresh();
    expect(scheduled).toHaveLength(1);
    usage.stop();
    usage.stop();
    expect(cleared).toEqual(scheduled);
  } finally {
    usage.stop();
    globalThis.setTimeout = schedule;
    globalThis.clearTimeout = clear;
  }
});
