import { Storage } from "nsh";

// 键值存储的最小接口，便于测试时注入替身。
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

// 持久化封装接口：以 JSON 形式读写值，内部消化异常。
export interface Persistence {
  read<T>(key: string): Promise<T | undefined>;
  readResult<T>(key: string): Promise<{ ok: boolean; value?: T }>;
  write(key: string, value: unknown): Promise<boolean>;
}

// 创建持久化封装；默认使用 NSH Storage，可注入替身以便测试。
export function createPersistence(storage: KeyValueStorage = Storage): Persistence {
  // 区分键不存在与读取失败，供需要保守处理的任务使用。
  async function readResult<T>(key: string): Promise<{ ok: boolean; value?: T }> {
    try {
      const raw = await storage.getItem(key);
      return raw == null ? { ok: true } : { ok: true, value: JSON.parse(raw) as T };
    } catch {
      console.warn(`读取本地设置失败：${key}`);
      return { ok: false };
    }
  }
  return {
    // 读取并解析 JSON；键不存在或解析失败时返回 undefined，不抛出。
    async read<T>(key: string): Promise<T | undefined> {
      return (await readResult<T>(key)).value;
    },
    readResult,

    // 将值序列化后写入，返回保存是否成功。
    async write(key: string, value: unknown): Promise<boolean> {
      try {
        await storage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        console.warn(`保存本地设置失败：${key}`);
        return false;
      }
    },
  };
}
