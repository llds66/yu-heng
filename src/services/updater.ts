import { signal } from "nsh";
import { checkForUpdate, downloadUpdate, installAndRestart } from "nsh/updater";
import type { AppUpdate, UpdateProgress } from "nsh/updater";
import { createPersistence } from "../stores/persistence";
import type { Persistence } from "../stores/persistence";

const LAST_AUTO_CHECK_KEY = "updater.lastAutoCheck";
const AUTO_CHECK_INTERVAL = 24 * 60 * 60_000;
const FAILED_CHECK_INTERVAL = 30 * 60_000;

// 自动检查记录；兼容旧版本保存的数字时间戳。
type CheckRecord = number | { time: number; outcome: "success" | "failure" };

// 仅记录已知错误码，避免把网络响应或路径等敏感内容写入日志。
function logFailure(stage: string, error: unknown) {
  const code = error !== null && typeof error === "object" && "code" in error ? error.code : undefined;
  const known = code === "ERR_FEATURE_UNAVAILABLE_ON_PLATFORM" || code === "ETIMEDOUT" || code === "ERR_ACCESS_DENIED";
  console.warn(known ? `${stage}失败（${code}）` : `${stage}失败`);
}

// 更新服务对外提供的状态；已下载标记只描述当前进程。
export interface UpdaterState {
  status: "idle" | "current" | "unavailable" | "checking" | "available" | "downloading" | "downloaded" | "installing" | "error";
  update: AppUpdate | null;
  downloaded: boolean;
  progress: UpdateProgress | null;
  error: "check" | "download" | "install" | null;
}

// NSH 更新 API 的最小接口，便于在无网络的测试中替换。
export interface UpdaterApi {
  checkForUpdate: typeof checkForUpdate;
  downloadUpdate: typeof downloadUpdate;
  installAndRestart: typeof installAndRestart;
}

// 创建应用级更新服务；所有更新操作共享同一个互斥任务。
export function createUpdaterService(options: {
  isAutoUpdateEnabled: () => boolean;
  isSupported?: () => boolean;
  api?: UpdaterApi;
  persistence?: Persistence;
  now?: () => number;
}) {
  const api = options.api ?? { checkForUpdate, downloadUpdate, installAndRestart };
  const persistence = options.persistence ?? createPersistence();
  const now = options.now ?? Date.now;
  const state = signal<UpdaterState>({ status: "idle", update: null, downloaded: false, progress: null, error: null });
  let inFlight: Promise<void> | undefined;
  let operation: "check" | "download" | "install" | undefined;
  let automaticCheck = false;
  let stopped = false;
  let recentRecord: { time: number; outcome: "success" | "failure" } | undefined;

  // 同类操作复用 Promise，其他操作在进行中被忽略，避免覆盖 NSH 最近一次检查结果。
  function run(kind: "check" | "download" | "install", work: () => Promise<void>): Promise<void> {
    if (stopped) return Promise.resolve();
    if (inFlight) return operation === kind ? inFlight : Promise.resolve();
    operation = kind;
    const task = Promise.resolve().then(work).finally(() => {
      inFlight = undefined;
      operation = undefined;
    });
    inFlight = task;
    return task;
  }

  // 检查新版本；自动检查跨启动限频，手动检查不受该间隔限制。
  function check(automatic = false): Promise<void> {
    // 自动检查正在读取节流记录时，手动请求应在其结束后重新执行。
    if (!automatic && inFlight && operation === "check" && automaticCheck && state().status !== "checking") {
      return inFlight.then(() => check(false));
    }
    if (!inFlight) automaticCheck = automatic;
    return run("check", async () => {
      // 已下载后保留 NSH 内部待安装结果，不再发起任何检查。
      if (state().downloaded) return;
      if (options.isSupported && !options.isSupported()) {
        if (!automatic) state.update((previous) => ({ ...previous, status: "unavailable", error: null }));
        return;
      }
      if (automatic) {
        if (!options.isAutoUpdateEnabled()) return;
        const stored = await persistence.readResult<CheckRecord>(LAST_AUTO_CHECK_KEY);
        if (stopped || !options.isAutoUpdateEnabled()) return;
        // 不能确认限频记录时跳过自动请求；手动检查仍可使用。
        if (!stored.ok) return;
        const time = now();
        const record = recentRecord ?? stored.value;
        const last = typeof record === "number" ? record : record?.time;
        const interval = typeof record === "object" && record?.outcome === "failure" ? FAILED_CHECK_INTERVAL : AUTO_CHECK_INTERVAL;
        if (typeof last === "number" && Number.isFinite(last) && last >= 0 && last <= time) {
          if (time - last < interval) return;
        }
      }
      if (stopped) return;
      state.update((previous) => ({ ...previous, status: "checking", error: null }));
      try {
        const update = await api.checkForUpdate({ locale: "zh-CN" });
        if (stopped) return;
        state.set({ status: update ? "available" : "current", update, downloaded: false, progress: null, error: null });
        recentRecord = { time: now(), outcome: "success" };
        await persistence.write(LAST_AUTO_CHECK_KEY, recentRecord);
      } catch (error) {
        if (!stopped) {
          logFailure("检查更新", error);
          state.update((previous) => ({ ...previous, status: "error", error: "check" }));
          recentRecord = { time: now(), outcome: "failure" };
          await persistence.write(LAST_AUTO_CHECK_KEY, recentRecord);
        }
      }
    });
  }

  // 下载最近一次检查的更新；进度未知时保留 total 的原始状态。
  function download(): Promise<void> {
    return run("download", async () => {
      if (!state().update?.canInstall || state().downloaded) return;
      state.update((previous) => ({ ...previous, status: "downloading", progress: null, error: null }));
      try {
        await api.downloadUpdate((progress) => {
          if (!stopped) state.update((previous) => ({ ...previous, progress }));
        });
        if (!stopped) state.update((previous) => ({ ...previous, status: "downloaded", downloaded: true, error: null }));
      } catch (error) {
        if (!stopped) {
          logFailure("下载更新", error);
          state.update((previous) => ({ ...previous, status: "error", progress: null, error: "download" }));
        }
      }
    });
  }

  // 安装已下载的更新；成功时 NSH 会退出进程，失败则保留重试条件。
  function install(): Promise<void> {
    return run("install", async () => {
      if (!state().downloaded || !state().update?.canInstall) return;
      state.update((previous) => ({ ...previous, status: "installing", error: null }));
      try {
        await api.installAndRestart();
      } catch (error) {
        if (!stopped) {
          logFailure("安装更新", error);
          state.update((previous) => ({ ...previous, status: "error", error: "install" }));
        }
      }
    });
  }

  // 应用退出后不再更新状态；NSH 未提供公开的下载取消接口。
  function stop() { stopped = true; }

  return { state: () => state(), check, download, install, stop };
}
