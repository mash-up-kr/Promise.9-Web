// 웹은 공유 시트 안내 대상이 아니다 — 전부 no-op.
export async function markShareGuidePending(): Promise<void> {}

export async function isShareGuidePending(): Promise<boolean> {
  return false;
}

export function hasMarkedShareGuidePendingThisRuntime(): boolean {
  return false;
}

export async function markShareGuideShown(): Promise<void> {}

export async function hasShownShareGuide(): Promise<boolean> {
  return true;
}
