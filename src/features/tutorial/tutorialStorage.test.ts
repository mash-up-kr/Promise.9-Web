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
  deleteItemAsync: jest.fn(),
}));

import {
  clearTutorialStage,
  readTutorialStage,
  writeTutorialStage,
} from "./tutorialStorage";

const store = new Map<string, string>();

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
});

describe.each([true, false])("tutorialStorage (iOS %s)", (isIOS) => {
  beforeEach(() => {
    mockIsIOS = isIOS;
  });

  it("처음엔 기록이 없다", async () => {
    expect(await readTutorialStage(1)).toBeNull();
  });

  it("남긴 단계를 같은 계정으로 읽는다", async () => {
    await writeTutorialStage(1, "saved");

    expect(await readTutorialStage(1)).toBe("saved");
  });

  it("다른 계정의 기록은 없는 것으로 본다", async () => {
    await writeTutorialStage(1, "done");

    expect(await readTutorialStage(2)).toBeNull();
  });

  it("지우면 기록이 없다", async () => {
    await writeTutorialStage(1, "started");
    await clearTutorialStage();

    expect(await readTutorialStage(1)).toBeNull();
  });
});

it("깨진 값은 없는 것으로 본다", async () => {
  await AsyncStorage.setItem("promise9_app_tutorial", "{broken");

  expect(await readTutorialStage(1)).toBeNull();
});

it("쓰기 실패는 던지지 않는다", async () => {
  jest
    .spyOn(AsyncStorage, "setItem")
    .mockRejectedValueOnce(new Error("disk full"));

  await expect(writeTutorialStage(1, "done")).resolves.toBeUndefined();
});
