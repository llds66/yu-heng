import { expect, test } from "nsh/test";
import { CodexUsageRequestError } from "./api";
import { parseCodexCredentials } from "./auth";
import { createCodexProvider } from "./index";
import { mapCodexUsage } from "./mapper";

test("reads the required Codex OAuth fields and rejects unsafe header values", () => {
  expect(parseCodexCredentials(JSON.stringify({
    OPENAI_API_KEY: "ignored-key",
    tokens: { access_token: "test-token", account_id: "test-account", refresh_token: "ignored-token" },
  }))).toEqual({ accessToken: "test-token", accountId: "test-account" });
  expect(() => parseCodexCredentials('{"OPENAI_API_KEY":"api-key-only"}')).toThrow("OAuth credentials");
  expect(() => parseCodexCredentials(JSON.stringify({
    tokens: { access_token: "test-token\r\n", account_id: "test-account" },
  }))).toThrow("OAuth credentials");
  expect(() => parseCodexCredentials("invalid-json")).toThrow("invalid JSON");
});

test("reads a display email from the ID token without requiring the token", () => {
  const parse = (id_token: string) => parseCodexCredentials(JSON.stringify({
    tokens: { access_token: "test-token", account_id: "test-account", id_token },
  }));

  expect(parse("e30.eyJlbWFpbCI6IuS4reWbvUBleGFtcGxlLmNvbSJ9.c2ln").email).toBe("中国@example.com");
  expect(parse("e30.bm90LWpzb24.c2ln").email).toBeUndefined();
  expect(parse("e30.eyJzdWIiOiJ0ZXN0In0.c2ln").email).toBeUndefined();
});

test("maps windows by duration and converts reset seconds to milliseconds", () => {
  const snapshot = mapCodexUsage({
    plan_type: "plus",
    rate_limit: {
      primary_window: { limit_window_seconds: 604_800, used_percent: 37.5, reset_at: 1_800_000_000 },
      secondary_window: { limit_window_seconds: 18_000, used_percent: 16, reset_at: 1_799_900_000 },
    },
  }, 1_799_800_000_000);

  expect(snapshot).toEqual({
    providerId: "codex",
    plan: "plus",
    updatedAt: 1_799_800_000_000,
    windows: [
      { id: "five-hour", label: "5h Session", usedPercent: 16, remainingPercent: 84, resetsAt: 1_799_900_000_000 },
      { id: "weekly", label: "Weekly", usedPercent: 37.5, remainingPercent: 62.5, resetsAt: 1_800_000_000_000 },
    ],
  });
});

test("keeps missing windows absent and bounds percentages without inventing reset times", () => {
  const snapshot = mapCodexUsage({
    rate_limit: {
      primary_window: { limit_window_seconds: 604_800, used_percent: 110, reset_at: -1 },
      secondary_window: { used_percent: 40, reset_at: 1_800_000_000 },
    },
  });
  expect(snapshot.windows).toEqual([
    { id: "weekly", label: "Weekly", usedPercent: 100, remainingPercent: 0, resetsAt: null },
  ]);
  expect(mapCodexUsage({ rate_limit: null }).windows).toEqual([]);
  expect(() => mapCodexUsage({ rate_limit: [], plan_type: "plus" })).toThrow("unexpected format");
});

test("maps a free account's 30-day window in either response slot", () => {
  const window = { limit_window_seconds: 2_592_000, used_percent: 25, reset_at: 1_800_000_000 };
  for (const rate_limit of [{ primary_window: window }, { secondary_window: window }]) {
    const snapshot = mapCodexUsage({ plan_type: "free", rate_limit });
    expect(snapshot.windows).toEqual([
      { id: "thirty-day", label: "30 Days", usedPercent: 25, remainingPercent: 75, resetsAt: 1_800_000_000_000 },
    ]);
  }
});

test("rereads credentials once on 401 and uses the new token", async () => {
  let reads = 0;
  const provider = createCodexProvider(
    async () => ({
      accessToken: `test-token-${++reads}`,
      accountId: "test-account",
      email: `account-${reads}@example.com`,
    }),
    async ({ accessToken }) => {
      if (accessToken === "test-token-1") throw new CodexUsageRequestError("Unauthorized", "http", 401);
      expect(accessToken).toBe("test-token-2");
      return { rate_limit: null };
    },
  );

  await expect(provider.fetchUsage()).resolves.toMatchObject({ providerId: "codex", email: "account-2@example.com" });
  expect(reads).toBe(2);
});

test("reports a second 401 as expired and leaves rate limiting to the caller", async () => {
  const credentials = async () => ({ accessToken: "test-token", accountId: "test-account" });
  let attempts = 0;
  const expired = createCodexProvider(credentials, async () => {
    attempts++;
    throw new CodexUsageRequestError("Unauthorized", "http", 401);
  });
  await expect(expired.fetchUsage()).rejects.toMatchObject({ reason: "expired" });
  expect(attempts).toBe(2);

  attempts = 0;
  const limited = createCodexProvider(credentials, async () => {
    attempts++;
    throw new CodexUsageRequestError("Rate limited", "http", 429, 30_000);
  });
  await expect(limited.fetchUsage()).rejects.toMatchObject({ status: 429, retryAfterMs: 30_000 });
  expect(attempts).toBe(1);
});
