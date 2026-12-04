import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

let mockIsIOS = true;
jest.mock("@/constants/platform.constants", () => ({
  get isIOS() {
    return mockIsIOS;
  },
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

import {
  hasMarkedShareGuidePendingThisRuntime,
  hasShownShareGuide,
  isShareGuidePending,
  markShareGuidePending,
  markShareGuideShown,
} from "./shareGuideStorage";

const PENDING_KEY = "promise9_share_guide_pending";
const SHOWN_KEY = "promise9_share_guide_shown";
const ISO_DATE = expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/);

const store = new Map<string, string>();

describe("shareGuideStorage", () => {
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
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  it("대기를 남기면 이번 런타임에 남겼다고 기억한다", async () => {
    expect(hasMarkedShareGuidePendingThisRuntime()).toBe(false);

    await markShareGuidePending();

    expect(hasMarkedShareGuidePendingThisRuntime()).toBe(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it("iOS 는 대기·표시 기록을 AsyncStorage 에 남긴다", async () => {
    await expect(isShareGuidePending()).resolves.toBe(false);
    await expect(hasShownShareGuide()).resolves.toBe(false);

    await markShareGuidePending();
    await markShareGuideShown();

    await expect(isShareGuidePending()).resolves.toBe(true);
    await expect(hasShownShareGuide()).resolves.toBe(true);
    await expect(AsyncStorage.getItem(PENDING_KEY)).resolves.toEqual(ISO_DATE);
    await expect(AsyncStorage.getItem(SHOWN_KEY)).resolves.toEqual(ISO_DATE);
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it("안드로이드는 SecureStore 에 남긴다", async () => {
    mockIsIOS = false;
    await expect(isShareGuidePending()).resolves.toBe(false);
    await expect(hasShownShareGuide()).resolves.toBe(false);

    await markShareGuidePending();
    await markShareGuideShown();

    await expect(isShareGuidePending()).resolves.toBe(true);
    await expect(hasShownShareGuide()).resolves.toBe(true);
    expect(store.get(PENDING_KEY)).toEqual(ISO_DATE);
    expect(store.get(SHOWN_KEY)).toEqual(ISO_DATE);
    await expect(AsyncStorage.getItem(SHOWN_KEY)).resolves.toBeNull();
  });

  it.each([
    ["iOS", true],
    ["안드로이드", false],
  ])("%s 에서 읽기 실패 시 pending=false, shown=true(안 띄움)", async (_, isIOS) => {
    mockIsIOS = isIOS;
    jest.spyOn(AsyncStorage, "getItem").mockRejectedValue(new Error("x"));
    (SecureStore.getItemAsync as jest.Mock).mockRejectedValue(new Error("x"));

    await expect(isShareGuidePending()).resolves.toBe(false);
    await expect(hasShownShareGuide()).resolves.toBe(true);
    expect(console.error).toHaveBeenCalled();
  });

  it("쓰기 실패는 삼키고 로그만 남긴다", async () => {
    jest.spyOn(AsyncStorage, "setItem").mockRejectedValue(new Error("x"));
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValue(new Error("x"));

    await expect(markShareGuidePending()).resolves.toBeUndefined();
    await expect(markShareGuideShown()).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
