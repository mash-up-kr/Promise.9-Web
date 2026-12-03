import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

let mockIsIOS = true;
jest.mock("@/constants/platform.constants", () => ({
  get isIOS() {
    return mockIsIOS;
  },
  isShareExtension: jest.requireActual("@/constants/platform.constants")
    .isShareExtension,
}));
jest.mock("@/lib/tokenStorage", () => ({
  APP_GROUP_KEYCHAIN_OPTIONS: { accessGroup: "group.com.mashup.promise9" },
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

import {
  hasShownReminderPrompt,
  isReminderPromptPending,
  markReminderPromptPending,
  markReminderPromptShown,
} from "./reminderPromptStorage";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const PENDING_KEY = "promise9_reminder_prompt_pending";
const SHOWN_KEY = "promise9_reminder_prompt_shown";
const KEYCHAIN_OPTIONS = { accessGroup: "group.com.mashup.promise9" };
const ISO_DATE = expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/);

const store = new Map<string, string>();

describe("reminderPromptStorage", () => {
  beforeEach(async () => {
    mockIsIOS = true;
    store.clear();
    await AsyncStorage.clear();
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(
      async (key: string) => store.get(key) ?? null,
    );
    (SecureStore.setItemAsync as jest.Mock).mockImplementation(
      async (key: string, value: string) => {
        store.set(key, value);
      },
    );
    (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(
      async (key: string) => {
        store.delete(key);
      },
    );
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it("대기는 공유 확장과 같이 보는 App Group 키체인에 남긴다", async () => {
    await expect(isReminderPromptPending()).resolves.toBe(false);
    await markReminderPromptPending();

    await expect(isReminderPromptPending()).resolves.toBe(true);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      PENDING_KEY,
      "1",
      KEYCHAIN_OPTIONS,
    );
  });

  // 키체인은 앱을 지워도 남는다 — 재설치하면 다시 보여 주려고 앱 저장소에 둔다.
  it("iOS 는 안내 표시 기록을 AsyncStorage 에 남기고 대기는 지운다", async () => {
    await expect(hasShownReminderPrompt()).resolves.toBe(false);
    await markReminderPromptPending();
    await markReminderPromptShown();

    await expect(hasShownReminderPrompt()).resolves.toBe(true);
    await expect(isReminderPromptPending()).resolves.toBe(false);
    await expect(AsyncStorage.getItem(SHOWN_KEY)).resolves.toEqual(ISO_DATE);
    expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith(
      SHOWN_KEY,
      expect.anything(),
      expect.anything(),
    );
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      PENDING_KEY,
      KEYCHAIN_OPTIONS,
    );
  });

  it("안드로이드는 백업에서 빠지는 SecureStore 에 남긴다", async () => {
    mockIsIOS = false;
    await expect(hasShownReminderPrompt()).resolves.toBe(false);
    await markReminderPromptShown();

    await expect(hasShownReminderPrompt()).resolves.toBe(true);
    expect(store.get(SHOWN_KEY)).toEqual(ISO_DATE);
    await expect(AsyncStorage.getItem(SHOWN_KEY)).resolves.toBeNull();
  });

  it.each([
    ["iOS", true],
    ["안드로이드", false],
  ])("%s 에서 읽기 실패 시 shown=true(안 띄움), pending=false", async (_, isIOS) => {
    mockIsIOS = isIOS;
    jest.spyOn(AsyncStorage, "getItem").mockRejectedValue(new Error("x"));
    (SecureStore.getItemAsync as jest.Mock).mockRejectedValue(new Error("x"));

    await expect(hasShownReminderPrompt()).resolves.toBe(true);
    await expect(isReminderPromptPending()).resolves.toBe(false);
    expect(console.error).toHaveBeenCalled();
  });

  it("쓰기 실패는 삼키고 로그만 남긴다", async () => {
    jest.spyOn(AsyncStorage, "setItem").mockRejectedValue(new Error("x"));
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValue(new Error("x"));
    (SecureStore.deleteItemAsync as jest.Mock).mockRejectedValue(
      new Error("x"),
    );

    await expect(markReminderPromptPending()).resolves.toBeUndefined();
    await expect(markReminderPromptShown()).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
