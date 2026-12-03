export type NoticeKind =
  | "forceUpdate"
  | "tutorial"
  | "reminderPrompt"
  | "recommendedUpdate"
  | "shareGuide"
  | "review";

let hasShown = false;

/** 한 번 실행에 안내를 하나만 띄우려고 먼저 차지한 쪽만 true. 강제 업데이트는 막을 수 없어 항상 true. */
export function claimNoticeSlot(kind: NoticeKind): boolean {
  if (kind === "forceUpdate") {
    hasShown = true;
    return true;
  }
  if (hasShown) return false;
  hasShown = true;
  return true;
}

export function hasShownNoticeThisRun(): boolean {
  return hasShown;
}

export function resetNoticeSlotForTest(): void {
  hasShown = false;
}
