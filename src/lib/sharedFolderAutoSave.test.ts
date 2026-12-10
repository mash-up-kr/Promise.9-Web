import {
  consumeSharedFolderAutoSave,
  markSharedFolderAutoSave,
} from "./sharedFolderAutoSave";

describe("sharedFolderAutoSave", () => {
  test("표시한 토큰은 한 번만 소비된다", () => {
    markSharedFolderAutoSave("abc");

    expect(consumeSharedFolderAutoSave("abc")).toBe(true);
    expect(consumeSharedFolderAutoSave("abc")).toBe(false);
  });

  test("다른 토큰으로 소비하면 저장하지 않고 표시도 지운다", () => {
    markSharedFolderAutoSave("abc");

    expect(consumeSharedFolderAutoSave("other")).toBe(false);
    expect(consumeSharedFolderAutoSave("abc")).toBe(false);
  });

  test("표시가 없으면 저장하지 않는다", () => {
    expect(consumeSharedFolderAutoSave("abc")).toBe(false);
  });
});
