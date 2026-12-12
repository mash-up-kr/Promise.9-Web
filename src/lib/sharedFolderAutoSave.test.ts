import {
  consumeSharedFolderAutoSave,
  markSharedFolderAutoSave,
  requestSharedFolderAutoSave,
  resetSharedFolderAutoSaveForTest,
} from "./sharedFolderAutoSave";

describe("sharedFolderAutoSave", () => {
  beforeEach(resetSharedFolderAutoSaveForTest);

  test("저장을 누르고 로그인한 토큰은 한 번만 소비된다", () => {
    requestSharedFolderAutoSave("abc");
    markSharedFolderAutoSave("abc");

    expect(consumeSharedFolderAutoSave("abc")).toBe(true);
    expect(consumeSharedFolderAutoSave("abc")).toBe(false);
  });

  test("저장을 누르지 않고 로그인 주소로만 들어오면 저장하지 않는다", () => {
    markSharedFolderAutoSave("abc");

    expect(consumeSharedFolderAutoSave("abc")).toBe(false);
  });

  test("저장을 누른 폴더와 로그인 주소의 토큰이 다르면 저장하지 않는다", () => {
    requestSharedFolderAutoSave("abc");
    markSharedFolderAutoSave("other");

    expect(consumeSharedFolderAutoSave("other")).toBe(false);
  });

  test("다른 토큰으로 소비하면 저장하지 않고 표시도 지운다", () => {
    requestSharedFolderAutoSave("abc");
    markSharedFolderAutoSave("abc");

    expect(consumeSharedFolderAutoSave("other")).toBe(false);
    expect(consumeSharedFolderAutoSave("abc")).toBe(false);
  });

  test("표시가 없으면 저장하지 않는다", () => {
    expect(consumeSharedFolderAutoSave("abc")).toBe(false);
  });
});
