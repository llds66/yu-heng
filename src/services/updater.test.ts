import { expect, test } from "nsh/test";
import type { AppUpdate, UpdateProgress } from "nsh/updater";
import type { Persistence } from "../stores/persistence";
import { createUpdaterService } from "./updater";
import type { UpdaterApi } from "./updater";

const update: AppUpdate = { version: "0.2.0", url: "https://example.com/update.zip", canInstall: true, shell: false };

// 使用内存存储验证跨服务实例的自动检查间隔。
function memoryPersistence(): Persistence {
  const values = new Map<string, unknown>();
  return {
    async read<T>(key: string) { return values.get(key) as T | undefined; },
    async readResult<T>(key: string) { return { ok: true, value: values.get(key) as T | undefined }; },
    async write(key, value) { values.set(key, value); return true; },
  };
}

// 只替换测试所需的 NSH 更新 API。
function fakeApi(overrides: Partial<UpdaterApi> = {}): UpdaterApi {
  return {
    checkForUpdate: async () => update,
    downloadUpdate: async () => {},
    installAndRestart: async () => {},
    ...overrides,
  };
}

test("limits automatic checks across launches but allows manual checks", async () => {
  let enabled = false;
  let time = 1_000_000_000;
  let checks = 0;
  const api = fakeApi({ checkForUpdate: async () => { checks++; return null; } });
  const persistence = memoryPersistence();
  const create = () => createUpdaterService({ api, persistence, now: () => time, isAutoUpdateEnabled: () => enabled });
  const first = create();
  await first.check(true);
  expect(checks).toBe(0);
  enabled = true;
  await first.check(true);
  expect(checks).toBe(1);
  const second = create();
  await second.check(true);
  expect(checks).toBe(1);
  await second.check();
  expect(checks).toBe(2);
  time += 24 * 60 * 60_000;
  await second.check(true);
  expect(checks).toBe(3);
});

test("uses a 30 minute failure backoff and a 24 hour success interval", async () => {
  let time = 1_000_000_000;
  let checks = 0;
  let fail = true;
  const persistence = memoryPersistence();
  const create = () => createUpdaterService({
    persistence, now: () => time, isAutoUpdateEnabled: () => true,
    api: fakeApi({ checkForUpdate: async () => { checks++; if (fail) throw new Error("offline"); return null; } }),
  });
  await create().check(true);
  time += 29 * 60_000;
  await create().check(true);
  expect(checks).toBe(1);
  time += 60_000;
  fail = false;
  await create().check(true);
  expect(checks).toBe(2);
  time += 23 * 60 * 60_000;
  await create().check(true);
  expect(checks).toBe(2);
  await create().check();
  expect(checks).toBe(3);
});

test("skips automatic checks on storage failure while allowing manual checks", async () => {
  let checks = 0;
  const persistence: Persistence = {
    async read<T>() { return undefined as T | undefined; },
    async readResult<T>() { return { ok: false, value: undefined as T | undefined }; },
    async write() { return false; },
  };
  const service = createUpdaterService({ persistence, isAutoUpdateEnabled: () => true, api: fakeApi({ checkForUpdate: async () => { checks++; return null; } }) });
  await service.check(true);
  expect(checks).toBe(0);
  await service.check();
  expect(checks).toBe(1);
});

test("keeps the in-memory backoff when recording an outcome fails", async () => {
  let checks = 0;
  const persistence: Persistence = {
    async read<T>() { return undefined as T | undefined; },
    async readResult<T>() { return { ok: true, value: undefined as T | undefined }; },
    async write() { return false; },
  };
  const service = createUpdaterService({
    persistence, now: () => 1_000_000_000, isAutoUpdateEnabled: () => true,
    api: fakeApi({ checkForUpdate: async () => { checks++; throw new Error("offline"); } }),
  });
  await service.check(true);
  await service.check(true);
  expect(checks).toBe(1);
});

test("does not write a check record when stopped before the request", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let checks = 0;
  let writes = 0;
  const persistence: Persistence = {
    async read<T>() { return undefined as T | undefined; },
    async readResult<T>() { await gate; return { ok: true, value: undefined as T | undefined }; },
    async write() { writes++; return true; },
  };
  const service = createUpdaterService({ persistence, isAutoUpdateEnabled: () => true, api: fakeApi({ checkForUpdate: async () => { checks++; return null; } }) });
  const task = service.check(true);
  await Promise.resolve();
  service.stop();
  release();
  await task;
  expect(checks).toBe(0);
  expect(writes).toBe(0);
});

test("does not start an automatic check when disabled during storage initialization", async () => {
  let enabled = true;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let checks = 0;
  let writes = 0;
  const persistence: Persistence = {
    async read<T>() { await gate; return undefined as T | undefined; },
    async readResult<T>() { await gate; return { ok: true, value: undefined as T | undefined }; },
    async write() { writes++; return true; },
  };
  const service = createUpdaterService({ persistence, isAutoUpdateEnabled: () => enabled, api: fakeApi({ checkForUpdate: async () => { checks++; return null; } }) });
  const task = service.check(true);
  await Promise.resolve();
  enabled = false;
  release();
  await task;
  expect(checks).toBe(0);
  expect(writes).toBe(0);
});

test("runs a manual check after an automatic check is skipped during initialization", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let checks = 0;
  const persistence: Persistence = {
    async read<T>() { await gate; return 100 as T; },
    async readResult<T>() { await gate; return { ok: true, value: 100 as T }; },
    async write() { return true; },
  };
  const service = createUpdaterService({
    persistence,
    now: () => 101,
    isAutoUpdateEnabled: () => true,
    api: fakeApi({ checkForUpdate: async () => { checks++; return null; } }),
  });
  const automatic = service.check(true);
  const manual = service.check();
  release();
  await automatic;
  await manual;
  expect(checks).toBe(1);
});

test("serializes update operations and retains the download after an installation error", async () => {
  let release!: () => void;
  const gate = new Promise<AppUpdate>((resolve) => { release = () => resolve(update); });
  let checks = 0;
  let downloads = 0;
  let progress!: (value: UpdateProgress) => void;
  const service = createUpdaterService({
    isAutoUpdateEnabled: () => true,
    api: fakeApi({
      checkForUpdate: async () => { checks++; return gate; },
      downloadUpdate: async (onProgress) => { downloads++; progress = onProgress!; progress({ received: 5, total: 10 }); },
      installAndRestart: async () => { throw new Error("install failed"); },
    }),
  });
  const pending = service.check();
  expect(service.check()).toBe(pending);
  await service.download();
  expect(downloads).toBe(0);
  release();
  await pending;
  expect(checks).toBe(1);
  expect(service.state().status).toBe("available");
  await service.download();
  expect(service.state().progress).toEqual({ received: 5, total: 10 });
  expect(service.state().downloaded).toBe(true);
  await service.install();
  expect(service.state().error).toBe("install");
  expect(service.state().downloaded).toBe(true);
  await service.check(true);
  expect(checks).toBe(1);
  await service.check();
  expect(checks).toBe(1);
  expect(service.state().downloaded).toBe(true);
});

test("preserves an available update after a failed check and prevents an unavailable download", async () => {
  let fail = false;
  let downloads = 0;
  const service = createUpdaterService({
    isAutoUpdateEnabled: () => false,
    api: fakeApi({
      checkForUpdate: async () => { if (fail) throw new Error("offline"); return { ...update, canInstall: false }; },
      downloadUpdate: async () => { downloads++; },
    }),
  });
  await service.check();
  fail = true;
  await service.check();
  expect(service.state().error).toBe("check");
  expect(service.state().update?.version).toBe("0.2.0");
  await service.download();
  expect(downloads).toBe(0);
});

test("ignores a pending result after the app stops", async () => {
  let release!: (value: AppUpdate) => void;
  const response = new Promise<AppUpdate>((resolve) => { release = resolve; });
  const service = createUpdaterService({ isAutoUpdateEnabled: () => false, api: fakeApi({ checkForUpdate: async () => response }) });
  const pending = service.check();
  await Promise.resolve();
  service.stop();
  release(update);
  await pending;
  expect(service.state().update).toBe(null);
});
