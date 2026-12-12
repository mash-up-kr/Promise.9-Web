import {
  claimNoticeSlot,
  getNoticeSlotOwner,
  releaseNoticeSlot,
  resetNoticeSlotForTest,
  returnNoticeSlot,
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

  it("반환된 슬롯은 비어 있어도 같은 실행에선 알림 권한 안내와 강제 업데이트만 받는다", () => {
    claimNoticeSlot("shareGuide");
    releaseNoticeSlot("shareGuide");
    expect(getNoticeSlotOwner()).toBeNull();
    expect(claimNoticeSlot("review")).toBe(false);
    expect(claimNoticeSlot("recommendedUpdate")).toBe(false);
    expect(claimNoticeSlot("tutorial")).toBe(false);
    expect(getNoticeSlotOwner()).toBeNull();
    expect(claimNoticeSlot("forceUpdate")).toBe(true);
  });

  it("주인이 아닌 종류가 놓으면 반환으로 치지 않는다", () => {
    releaseNoticeSlot("shareGuide");
    expect(claimNoticeSlot("review")).toBe(true);
  });

  it("리셋하면 반환 표시도 지워진다", () => {
    claimNoticeSlot("shareGuide");
    releaseNoticeSlot("shareGuide");
    resetNoticeSlotForTest();
    expect(claimNoticeSlot("review")).toBe(true);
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

  it("보여 주다 만 안내가 돌려준 슬롯은 같은 실행에서 다른 안내가 다시 차지할 수 있다", () => {
    claimNoticeSlot("tutorial");
    returnNoticeSlot("tutorial");
    expect(getNoticeSlotOwner()).toBeNull();
    expect(claimNoticeSlot("tutorial")).toBe(true);
  });

  it("튜토리얼이 잡아 둔 자리는 튜토리얼만 다시 차지할 수 있다", () => {
    claimNoticeSlot("tutorial");
    expect(claimNoticeSlot("tutorial")).toBe(true);
    expect(claimNoticeSlot("recommendedUpdate")).toBe(false);
  });

  it("튜토리얼이 아닌 안내는 이미 주인이어도 다시 차지하지 못한다", () => {
    claimNoticeSlot("reminderPrompt");
    expect(claimNoticeSlot("reminderPrompt")).toBe(false);
  });

  it("주인이 아닌 종류가 돌려주려 해도 주인은 바뀌지 않는다", () => {
    claimNoticeSlot("reminderPrompt");
    returnNoticeSlot("tutorial");
    expect(getNoticeSlotOwner()).toBe("reminderPrompt");
  });
});
