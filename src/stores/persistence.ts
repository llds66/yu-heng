import { Storage } from "nsh";

// 键值存储的最小接口，便于测试时注入替身。
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

// 持久化封装接口：以 JSON 形式读写值，内部消化异常。
export interface Persistence {
  read<T>(key: string): Promise<T | undefined>;
  write(key: string, value: unknown): Promise<void>;
}

// 创建持久化封装；默认使用 NSH Storage，可注入替身以便测试。
export function createPersistence(storage: KeyValueStorage = Storage): Persistence {
  return {
    // 读取并解析 JSON；键不存在或解析失败时返回 undefined，不抛出。
    async read<T>(key: string): Promise<T | undefined> {
      try {
        const raw = await storage.getItem(key);
        if (raw == null) return undefined;
        return JSON.parse(raw) as T;
      } catch (error) {
        console.warn(`读取本地设置失败：${key}`, error);
        return undefined;
      }
    },

    // 将值序列化为 JSON 后写入；写入失败仅告警，不抛出。
    async write(key: string, value: unknown): Promise<void> {
      try {
        await storage.setItem(key, JSON.stringify(value));
      } catch (error) {
        console.warn(`保存本地设置失败：${key}`, error);
      }
    },
  };
}
