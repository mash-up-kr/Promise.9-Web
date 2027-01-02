import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

import {
  consumeTitleEditHelpDeferral,
  deferTitleEditHelp,
  hasDoneTitleEditHelp,
  markTitleEditHelpDone,
} from "./titleEditHelpStorage";

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.restoreAllMocks();
});

test("기록이 없으면 아직 띄우지 않은 것이다", async () => {
  await expect(hasDoneTitleEditHelp()).resolves.toBe(false);
});

// 띄운 뒤에도, 저장 시트 · 상세에서 제목을 고친 뒤에도 같은 기록을 남긴다.
test("기록을 남기면 다시 띄우지 않는다", async () => {
  await markTitleEditHelpDone();
  await expect(hasDoneTitleEditHelp()).resolves.toBe(true);
});

// 읽지 못하면 안 띄우는 쪽이 안전하다.
test("기록을 읽지 못하면 띄운 것으로 본다", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(AsyncStorage, "getItem").mockRejectedValueOnce(new Error("io"));
  await expect(hasDoneTitleEditHelp()).resolves.toBe(true);
});

test("튜토리얼로 연 상세는 한 번만 건너뛴다", () => {
  expect(consumeTitleEditHelpDeferral()).toBe(false);
  deferTitleEditHelp();
  expect(consumeTitleEditHelpDeferral()).toBe(true);
  expect(consumeTitleEditHelpDeferral()).toBe(false);
});
