import {
  claimNoticeSlot,
  hasShownNoticeThisRun,
  resetNoticeSlotForTest,
} from "./noticeSlot";

beforeEach(resetNoticeSlotForTest);

describe("noticeSlot", () => {
  it("먼저 차지한 안내만 true 를 받는다", () => {
    expect(hasShownNoticeThisRun()).toBe(false);
    expect(claimNoticeSlot("reminderPrompt")).toBe(true);
    expect(hasShownNoticeThisRun()).toBe(true);
    expect(claimNoticeSlot("review")).toBe(false);
  });

  it("강제 업데이트는 슬롯이 차 있어도 항상 true", () => {
    claimNoticeSlot("tutorial");
    expect(claimNoticeSlot("forceUpdate")).toBe(true);
  });

  it("리셋하면 다시 차지할 수 있다", () => {
    claimNoticeSlot("review");
    resetNoticeSlotForTest();
    expect(claimNoticeSlot("review")).toBe(true);
  });
});
