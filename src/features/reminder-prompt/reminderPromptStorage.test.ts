import * as SecureStore from "expo-secure-store";

jest.mock("@/constants/platform.constants", () => ({
  isIOS: true,
  isShareExtension: jest.requireActual("@/constants/platform.constants")
    .isShareExtension,
}));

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

const store = new Map<string, string>();

describe("reminderPromptStorage", () => {
  beforeEach(() => {
    store.clear();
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

  it("대기 표시 뒤 isReminderPromptPending 은 true", async () => {
    await expect(isReminderPromptPending()).resolves.toBe(false);
    await markReminderPromptPending();

    await expect(isReminderPromptPending()).resolves.toBe(true);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      PENDING_KEY,
      "1",
      KEYCHAIN_OPTIONS,
    );
  });

  it("안내 표시 기록 뒤 shown=true, 대기는 지워진다", async () => {
    await expect(hasShownReminderPrompt()).resolves.toBe(false);
    await markReminderPromptPending();
    await markReminderPromptShown();

    await expect(hasShownReminderPrompt()).resolves.toBe(true);
    await expect(isReminderPromptPending()).resolves.toBe(false);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      SHOWN_KEY,
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      KEYCHAIN_OPTIONS,
    );
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      PENDING_KEY,
      KEYCHAIN_OPTIONS,
    );
  });

  it("읽기 실패 시 shown=true(안 띄움), pending=false", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockRejectedValue(new Error("x"));

    await expect(hasShownReminderPrompt()).resolves.toBe(true);
    await expect(isReminderPromptPending()).resolves.toBe(false);
    expect(console.error).toHaveBeenCalled();
  });

  it("쓰기 실패는 삼키고 로그만 남긴다", async () => {
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValue(new Error("x"));
    (SecureStore.deleteItemAsync as jest.Mock).mockRejectedValue(
      new Error("x"),
    );

    await expect(markReminderPromptPending()).resolves.toBeUndefined();
    await expect(markReminderPromptShown()).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
