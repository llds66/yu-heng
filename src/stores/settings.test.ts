import { expect, test } from "nsh/test";
import { createPersistence } from "./persistence";
import type { KeyValueStorage } from "./persistence";
import { createSettingsStore, DEFAULT_SETTINGS, normalizeSettings } from "./settings";

// 排空挂起的微任务，等待异步初始化完成。
async function flush() {
  for (let index = 0; index < 8; index += 1) await Promise.resolve();
}

// 构造可控的键值存储替身，便于注入读取/写入异常。
function fakeStorage(init: {
  getItem?: (key: string) => Promise<string | null>;
  setItem?: (key: string, value: string) => Promise<void>;
} = {}): KeyValueStorage {
  return {
    getItem: init.getItem ?? (async () => null),
    setItem: init.setItem ?? (async () => {}),
  };
}

test("normalizes invalid settings back to defaults", () => {
  expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  expect(normalizeSettings("nope")).toEqual(DEFAULT_SETTINGS);
  expect(normalizeSettings({ usageStyle: "obsolete", accountBlurred: 1 })).toEqual(DEFAULT_SETTINGS);
  expect(normalizeSettings({ usageStyle: "segmented", accountBlurred: true }))
    .toEqual({ usageStyle: "segmented", accountBlurred: true, appearance: "system", autoUpdate: false });
  expect(normalizeSettings({ appearance: "dark" }).appearance).toBe("dark");
  expect(normalizeSettings({ appearance: "invalid" }).appearance).toBe("system");
});

test("uses defaults when storage holds nothing", async () => {
  const store = createSettingsStore(createPersistence(fakeStorage()));
  await flush();
  expect(store.state()).toEqual(DEFAULT_SETTINGS);
});

test("tolerates a storage read failure", async () => {
  const store = createSettingsStore(createPersistence(fakeStorage({
    getItem: async () => { throw new Error("read failed"); },
  })));
  await flush();
  expect(store.state()).toEqual(DEFAULT_SETTINGS);
});

test("tolerates a storage write failure without crashing", async () => {
  const store = createSettingsStore(createPersistence(fakeStorage({
    setItem: async () => { throw new Error("write failed"); },
  })));
  await flush();

  store.setUsageStyle("segmented");
  await flush();
  expect(store.usageStyle()).toBe("segmented");
});

test("keeps a change made during initialization over the stored value", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const store = createSettingsStore(createPersistence(fakeStorage({
    getItem: async () => {
      await gate;
      return JSON.stringify({ version: 1, usageStyle: "linear", accountBlurred: true });
    },
  })));

  // 读取尚未完成时，用户先切换为分段样式。
  store.setUsageStyle("segmented");
  release();
  await flush();

  // 用户修改保留；未被用户修改的字段采用已存储值。
  expect(store.usageStyle()).toBe("segmented");
  expect(store.accountBlurred()).toBe(true);
});

test("persists changes immediately in the unified structure", async () => {
  const writes: Array<{ key: string; value: string }> = [];
  const store = createSettingsStore(createPersistence(fakeStorage({
    setItem: async (key, value) => { writes.push({ key, value }); },
  })));
  await flush();

  store.setAccountBlurred(true);
  await flush();

  expect(writes).toHaveLength(1);
  expect(writes[0].key).toBe("app.settings");
  expect(JSON.parse(writes[0].value)).toEqual({ version: 1, usageStyle: "linear", accountBlurred: true, appearance: "system", autoUpdate: false });
});

test("loads and persists the automatic update preference without overwriting an early change", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const writes: string[] = [];
  const store = createSettingsStore(createPersistence(fakeStorage({
    getItem: async () => { await gate; return JSON.stringify({ autoUpdate: true, appearance: "dark" }); },
    setItem: async (_, value) => { writes.push(value); },
  })));
  store.setAutoUpdate(false);
  release();
  await store.ready;
  await flush();
  expect(store.autoUpdate()).toBe(false);
  expect(store.appearance()).toBe("dark");
  expect(JSON.parse(writes[writes.length - 1]).autoUpdate).toBe(false);

  store.setAutoUpdate(true);
  await flush();
  expect(JSON.parse(writes[writes.length - 1]).autoUpdate).toBe(true);
});

test("rolls back a failed automatic update write without losing other settings", async () => {
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const waiting = new Promise<void>((resolve) => { started = resolve; });
  const writes: string[] = [];
  let first = true;
  const store = createSettingsStore(createPersistence(fakeStorage({
    setItem: async (_, value) => {
      writes.push(value);
      if (first) { first = false; started(); await gate; throw new Error("private detail"); }
    },
  })));
  await store.ready;
  const changing = store.setAutoUpdate(true);
  await waiting;
  expect(store.autoUpdateBusy()).toBe(true);
  store.setAppearance("dark");
  release();
  await changing;
  await flush();
  expect(store.autoUpdate()).toBe(false);
  expect(store.autoUpdateBusy()).toBe(false);
  expect(store.autoUpdateError()).toBe(true);
  expect(store.appearance()).toBe("dark");
  expect(JSON.parse(writes[writes.length - 1])).toMatchObject({ autoUpdate: false, appearance: "dark" });
});
