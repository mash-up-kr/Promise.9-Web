import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokenPersistence,
  setTokens,
  subscribeTokens,
  type TokenPersistence,
} from "@shared/api/token";

import { keepRejectedRefreshToken } from "./extensionTokenPersistence";

function keychain(initial: string | null): TokenPersistence & {
  stored: () => string | null;
} {
  let value = initial;
  return {
    stored: () => value,
    getRefreshToken: jest.fn(async () => value),
    setRefreshToken: jest.fn(async (token: string | null) => {
      value = token;
    }),
  };
}

afterEach(() => setTokenPersistence(null));

test("로그아웃돼도 키체인의 리프레시 토큰은 남기고 이번 실행에서만 없는 것으로 본다", async () => {
  const base = keychain("rtk-dead");
  setTokenPersistence(keepRejectedRefreshToken(base));
  await setTokens("atk", "rtk-dead");
  const listener = jest.fn();
  subscribeTokens(listener);

  await clearTokens();

  expect(base.stored()).toBe("rtk-dead");
  await expect(getRefreshToken()).resolves.toBeNull();
  await expect(getAccessToken()).resolves.toBeNull();
  expect(listener).toHaveBeenCalled();
});

test("로그아웃 뒤 다시 로그인하면 키체인을 새 토큰으로 덮고 다시 읽는다", async () => {
  const base = keychain("rtk-dead");
  setTokenPersistence(keepRejectedRefreshToken(base));
  await clearTokens();

  await setTokens("atk-new", "rtk-new");

  expect(base.stored()).toBe("rtk-new");
  await expect(getRefreshToken()).resolves.toBe("rtk-new");
});

test("로그아웃 전에는 키체인 값을 그대로 읽고, 다른 멤버도 넘긴다", async () => {
  const runExclusive = <T>(run: () => Promise<T>) => run();
  const wrapped = keepRejectedRefreshToken({
    ...keychain("rtk"),
    runExclusive,
  });

  await expect(wrapped.getRefreshToken()).resolves.toBe("rtk");
  expect(wrapped.runExclusive).toBe(runExclusive);
});
