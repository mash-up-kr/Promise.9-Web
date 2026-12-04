import * as SecureStore from "expo-secure-store";

jest.mock("@/lib/tokenStorage", () => ({
  APP_GROUP_KEYCHAIN_OPTIONS: { accessGroup: "group.com.mashup.promise9" },
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

import {
  hasUsedShareExtension,
  markShareExtensionUsed,
} from "./shareExtensionUsage";

const USED_KEY = "promise9_share_extension_used";
const KEYCHAIN_OPTIONS = { accessGroup: "group.com.mashup.promise9" };

describe("shareExtensionUsage", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it("사용 기록을 App Group 키체인에 ISO 시각으로 남긴다", async () => {
    await markShareExtensionUsed();

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      USED_KEY,
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      KEYCHAIN_OPTIONS,
    );
  });

  it("기록이 없으면 false, 있으면 true", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(null);
    await expect(hasUsedShareExtension()).resolves.toBe(false);

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(
      "2026-12-04T00:00:00.000Z",
    );
    await expect(hasUsedShareExtension()).resolves.toBe(true);
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith(
      USED_KEY,
      KEYCHAIN_OPTIONS,
    );
  });

  it("읽기 실패 시 true(안 띄움)", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockRejectedValue(new Error("x"));

    await expect(hasUsedShareExtension()).resolves.toBe(true);
    expect(console.error).toHaveBeenCalled();
  });

  it("쓰기 실패는 삼키고 로그만 남긴다", async () => {
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValue(new Error("x"));

    await expect(markShareExtensionUsed()).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
