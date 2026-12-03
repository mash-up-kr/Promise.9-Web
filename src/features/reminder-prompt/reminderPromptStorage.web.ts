// 웹은 OS 권한 사전 안내 대상이 아니다 — 전부 no-op.
export async function markReminderPromptPending(): Promise<void> {}

export async function isReminderPromptPending(): Promise<boolean> {
  return false;
}

export async function markReminderPromptShown(): Promise<void> {}

export async function hasShownReminderPrompt(): Promise<boolean> {
  return true;
}
