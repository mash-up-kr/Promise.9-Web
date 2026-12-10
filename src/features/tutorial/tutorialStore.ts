import { useSyncExternalStore } from "react";

import { releaseNoticeSlot } from "@/features/app-notice/noticeSlot";
import { showPendingReminderPrompt } from "@/features/reminder-prompt/useReminderPromptGate";
import { markShareGuidePending } from "@/features/share-guide/shareGuideStorage";
import { finishAppTutorial } from "./tutorial.api";
import { writeTutorialStage } from "./tutorialStorage";

/** 0 은 진행 중이 아님. 1 홈 + → 2~4 저장 시트 → 5 홈 카드. */
export type TutorialStep = 0 | 1 | 2 | 3 | 4 | 5;

export interface TutorialState {
  step: TutorialStep;
  hasRolled: boolean;
  linkUrl: string;
  userId: number | null;
}

const INITIAL: TutorialState = {
  step: 0,
  hasRolled: false,
  linkUrl: "",
  userId: null,
};

let state = INITIAL;
const listeners = new Set<() => void>();

function setState(next: Partial<TutorialState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTutorialState(): TutorialState {
  return state;
}

export function useTutorialState(): TutorialState {
  return useSyncExternalStore(subscribe, getTutorialState);
}

export function startTutorial(input: {
  userId: number;
  linkUrl: string;
  step: 1 | 5;
}) {
  setState({ ...INITIAL, ...input });
}

/** 지금 단계가 from 일 때만 to 로 — 늦게 온 콜백이 단계를 되돌리지 않게. */
export function advanceTutorial(from: TutorialStep, to: TutorialStep) {
  if (state.step === from) setState({ step: to });
}

export function markTutorialRolled() {
  if (!state.hasRolled) setState({ hasRolled: true });
}

export function markTutorialSaved() {
  if (state.userId === null) return;
  writeTutorialStage(state.userId, "saved");
  setState({ step: 5 });
}

/** 완료·건너뜀 모두 같은 기록을 남긴다. 슬롯을 돌려주면 이번 실행엔 알림 안내만 뒤따를 수 있다. */
export function finishTutorial() {
  const { step, userId } = state;
  if (step === 0 || userId === null) return;
  setState(INITIAL);
  writeTutorialStage(userId, "done");
  finishAppTutorial().catch((error) => {
    console.error("[tutorial] 완료 기록 전송 실패", error);
  });
  markShareGuidePending();
  releaseNoticeSlot("tutorial");
  showPendingReminderPrompt();
}

export function resetTutorial() {
  releaseNoticeSlot("tutorial");
  setState(INITIAL);
}
