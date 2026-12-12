import type { TutorialStage } from "./tutorialStorage";

// 웹은 튜토리얼 대상이 아니다 — 로그아웃 정리만 불리므로 전부 no-op.
export type { TutorialStage } from "./tutorialStorage";

export async function readTutorialStage(
  _userId: number,
): Promise<TutorialStage | null> {
  return null;
}

export async function writeTutorialStage(
  _userId: number,
  _stage: TutorialStage,
): Promise<void> {}

export async function clearTutorialStage(): Promise<void> {}
