import {
  claimNoticeSlot,
  getNoticeSlotOwner,
  releaseNoticeSlot,
  resetNoticeSlotForTest,
} from "./noticeSlot";

beforeEach(resetNoticeSlotForTest);

describe("noticeSlot", () => {
  it("먼저 차지한 안내만 true 를 받고 그 종류가 주인이 된다", () => {
    expect(getNoticeSlotOwner()).toBeNull();
    expect(claimNoticeSlot("reminderPrompt")).toBe(true);
    expect(getNoticeSlotOwner()).toBe("reminderPrompt");
    expect(claimNoticeSlot("review")).toBe(false);
    expect(getNoticeSlotOwner()).toBe("reminderPrompt");
  });

  it("강제 업데이트는 슬롯이 차 있어도 항상 true 이고 주인이 된다", () => {
    claimNoticeSlot("tutorial");
    expect(claimNoticeSlot("forceUpdate")).toBe(true);
    expect(getNoticeSlotOwner()).toBe("forceUpdate");
  });

  it("주인이 자기 종류를 놓으면 슬롯이 비어 다른 안내가 차지할 수 있다", () => {
    claimNoticeSlot("shareGuide");
    releaseNoticeSlot("shareGuide");
    expect(claimNoticeSlot("reminderPrompt")).toBe(true);
  });

  it("주인이 아닌 종류가 놓으려 해도 주인은 바뀌지 않는다", () => {
    claimNoticeSlot("reminderPrompt");
    releaseNoticeSlot("shareGuide");
    expect(getNoticeSlotOwner()).toBe("reminderPrompt");
  });

  it("리셋하면 다시 차지할 수 있다", () => {
    claimNoticeSlot("review");
    resetNoticeSlotForTest();
    expect(getNoticeSlotOwner()).toBeNull();
    expect(claimNoticeSlot("review")).toBe(true);
  });
});
