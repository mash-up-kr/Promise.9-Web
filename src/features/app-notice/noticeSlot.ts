export type NoticeKind =
  | "forceUpdate"
  | "tutorial"
  | "reminderPrompt"
  | "recommendedUpdate"
  | "shareGuide"
  | "review";

let owner: NoticeKind | null = null;

/** 한 번 실행에 안내를 하나만 띄우려고 먼저 차지한 쪽만 true. 강제 업데이트는 막을 수 없어 항상 true. */
export function claimNoticeSlot(kind: NoticeKind): boolean {
  if (kind !== "forceUpdate" && owner !== null) return false;
  owner = kind;
  return true;
}

export function getNoticeSlotOwner(): NoticeKind | null {
  return owner;
}

export function resetNoticeSlotForTest(): void {
  owner = null;
}
