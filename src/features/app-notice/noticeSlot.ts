export type NoticeKind =
  | "forceUpdate"
  | "tutorial"
  | "reminderPrompt"
  | "recommendedUpdate"
  | "shareGuide"
  | "review";

let owner: NoticeKind | null = null;
let isReleased = false;

/**
 * 한 번 실행에 안내를 하나만 띄우려고 먼저 차지한 쪽만 true. 강제 업데이트는 막을 수 없어 항상 true.
 * 반환된 슬롯은 같은 실행에서 알림 권한 안내만 다시 받는다 — 리마인드를 막 저장한 순간에만 물을 수 있어서.
 * 튜토리얼은 로그아웃으로 끊긴 자리를 새 계정이 다시 차지한다.
 */
export function claimNoticeSlot(kind: NoticeKind): boolean {
  const isTutorialReclaim = kind === "tutorial" && owner === "tutorial";
  if (kind !== "forceUpdate" && !isTutorialReclaim) {
    if (owner !== null) return false;
    if (isReleased && kind !== "reminderPrompt") return false;
  }
  owner = kind;
  return true;
}

/** 주인이 자기 종류일 때만 비운다. 다른 종류가 주인인 슬롯을 건드리면 그 안내가 막히기 때문. */
export function releaseNoticeSlot(kind: NoticeKind): void {
  if (owner !== kind) return;
  owner = null;
  isReleased = true;
}

/** 보여 주지 않은 안내가 잡아 둔 자리를 비운다 — 다 본 것이 아니라 같은 실행의 다른 안내를 막지 않는다. */
export function returnNoticeSlot(kind: NoticeKind): void {
  if (owner === kind) owner = null;
}

export function getNoticeSlotOwner(): NoticeKind | null {
  return owner;
}

export function resetNoticeSlotForTest(): void {
  owner = null;
  isReleased = false;
}
