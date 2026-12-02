import { Buffer } from "buffer";
import { readFile } from "fs/promises";
import { homedir } from "os";
import { join, resolve } from "path";
import process from "process";
import { asRecord } from "../../utils/json";

// Codex 认证凭证：访问令牌、账号 ID 及用于界面展示的邮箱。
export interface CodexCredentials {
  accessToken: string;
  accountId: string;
  email?: string;
}

// Codex 认证错误：reason 标识具体原因（缺失、非法、不可读、无权限或过期）。
export class CodexAuthError extends Error {
  constructor(readonly reason: "missing" | "invalid" | "unreadable" | "permission" | "expired", message: string) {
    super(message);
    this.name = "CodexAuthError";
  }
}

// 读取并解析 Codex 本地 auth.json，失败时抛出对应的 CodexAuthError。
export async function readCodexCredentials(): Promise<CodexCredentials> {
  const configuredHome = process.env.CODEX_HOME;
  let contents: string;
  try {
    const codexHome = configuredHome ? resolve(configuredHome) : join(homedir(), ".codex");
    contents = await readFile(join(codexHome, "auth.json"), "utf8");
  } catch (error) {
    const code = asRecord(error)?.code;
    if (code === "ENOENT") {
      throw new CodexAuthError("missing", "Codex auth.json is missing. Sign in to Codex with ChatGPT using file-based credential storage.");
    }
    if (code === "ERR_ACCESS_DENIED" && configuredHome) {
      throw new CodexAuthError("permission", "The configured CODEX_HOME needs a read grant in nsh.json.");
    }
    throw new CodexAuthError("unreadable", "Unable to read Codex auth.json.");
  }
  return parseCodexCredentials(contents);
}

// 解析 auth.json 内容，校验并提取 ChatGPT OAuth 凭证。
export function parseCodexCredentials(contents: string): CodexCredentials {
  let document: unknown;
  try {
    document = JSON.parse(contents);
  } catch {
    throw new CodexAuthError("invalid", "Codex auth.json contains invalid JSON.");
  }

  const tokens = asRecord(asRecord(document)?.tokens);
  const accessToken = tokens?.access_token;
  const accountId = tokens?.account_id;
  if (!isHeaderValue(accessToken) || !isHeaderValue(accountId)) {
    throw new CodexAuthError("invalid", "Codex auth.json does not contain valid ChatGPT OAuth credentials.");
  }
  const email = readDisplayEmail(tokens?.id_token);
  return { accessToken, accountId, ...(email ? { email } : {}) };
}

// 判断字符串能否作为 HTTP 头值：非空且仅含可见 ASCII 字符。
function isHeaderValue(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && !/[^\x21-\x7e]/.test(value);
}

// ID Token 中的邮箱只用于界面展示，缺失或无法解析时仍可请求额度。
function readDisplayEmail(idToken: unknown): string | undefined {
  if (typeof idToken !== "string") return;
  const parts = idToken.split(".");
  if (parts.length !== 3 || !parts.every(Boolean)) return;

  try {
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const base64 = payload.padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const claim = asRecord(JSON.parse(Buffer.from(base64, "base64").toString("utf8")))?.email;
    const email = typeof claim === "string" ? claim.trim() : "";
    if (/^[^\s@]+@[^\s@]+$/.test(email)) return email;
  } catch {
    return;
  }
}
