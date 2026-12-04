// 웹은 공유 확장 대상이 아니다 — 안 띄우는 쪽으로 no-op.
export async function markShareExtensionUsed(): Promise<void> {}

export async function hasUsedShareExtension(): Promise<boolean> {
  return true;
}
