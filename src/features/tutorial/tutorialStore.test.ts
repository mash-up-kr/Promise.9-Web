import {
  claimNoticeSlot,
  getNoticeSlotOwner,
  resetNoticeSlotForTest,
} from "@/features/app-notice/noticeSlot";
import { showPendingReminderPrompt } from "@/features/reminder-prompt/useReminderPromptGate";
import { markShareGuidePending } from "@/features/share-guide/shareGuideStorage";

import { finishAppTutorial } from "./tutorial.api";
import { writeTutorialStage } from "./tutorialStorage";
import {
  advanceTutorial,
  finishTutorial,
  getTutorialState,
  markTutorialRolled,
  markTutorialSaved,
  resetTutorial,
  startTutorial,
} from "./tutorialStore";
import { isTutorialCard } from "./tutorialTargets";

jest.mock("./tutorial.api", () => ({ finishAppTutorial: jest.fn() }));
jest.mock("./tutorialStorage", () => ({ writeTutorialStage: jest.fn() }));
jest.mock("@/features/share-guide/shareGuideStorage", () => ({
  markShareGuidePending: jest.fn(),
}));
jest.mock("@/features/reminder-prompt/useReminderPromptGate", () => ({
  showPendingReminderPrompt: jest.fn(),
}));

const URL = "https://www.instagram.com/p/abc/";

beforeEach(() => {
  jest.clearAllMocks();
  resetTutorial();
  resetNoticeSlotForTest();
  (finishAppTutorial as jest.Mock).mockResolvedValue(undefined);
});

it("시작하면 지정한 단계·링크로 진행한다", () => {
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });

  expect(getTutorialState()).toMatchObject({ step: 1, linkUrl: URL });
});

it("지금 단계일 때만 다음 단계로 넘어간다", () => {
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });

  advanceTutorial(2, 3);
  expect(getTutorialState().step).toBe(1);

  advanceTutorial(1, 2);
  expect(getTutorialState().step).toBe(2);
});

it("주사위를 굴리면 기억한다", () => {
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });
  markTutorialRolled();

  expect(getTutorialState().hasRolled).toBe(true);
});

it("저장하면 5단계로 가고 기기에 저장 후로 남기며 그 링크 카드를 대상으로 삼는다", () => {
  startTutorial({ userId: 7, linkUrl: URL, step: 1 });
  advanceTutorial(1, 2);
  advanceTutorial(2, 3);
  advanceTutorial(3, 4);

  markTutorialSaved(31);

  expect(getTutorialState().step).toBe(5);
  expect(isTutorialCard(31, false)).toBe(true);
  expect(isTutorialCard(1, true)).toBe(false);
  expect(writeTutorialStage).toHaveBeenCalledWith(7, "saved");
});

it("끝나면 완료를 남기고 슬롯을 돌려준 뒤 알림 안내를 판정한다", () => {
  claimNoticeSlot("tutorial");
  startTutorial({ userId: 7, linkUrl: URL, step: 5 });

  finishTutorial();

  expect(getTutorialState().step).toBe(0);
  expect(writeTutorialStage).toHaveBeenCalledWith(7, "done");
  expect(finishAppTutorial).toHaveBeenCalledTimes(1);
  expect(markShareGuidePending).toHaveBeenCalledTimes(1);
  expect(getNoticeSlotOwner()).toBeNull();
  expect(claimNoticeSlot("recommendedUpdate")).toBe(false);
  expect(showPendingReminderPrompt).toHaveBeenCalledTimes(1);
});

it("링크를 모르면 맨 앞 카드를 대상으로 삼는다", () => {
  startTutorial({ userId: 7, linkUrl: URL, step: 1 });
  markTutorialSaved(null);

  expect(isTutorialCard(1, true)).toBe(true);
  expect(isTutorialCard(2, false)).toBe(false);
});

it("진행 중이 아니면 끝내기는 아무것도 하지 않는다", () => {
  finishTutorial();

  expect(finishAppTutorial).not.toHaveBeenCalled();
});

it("완료 기록 전송 실패는 삼킨다", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  (finishAppTutorial as jest.Mock).mockRejectedValue(new Error("offline"));
  startTutorial({ userId: 7, linkUrl: URL, step: 1 });

  finishTutorial();
  await Promise.resolve();

  expect(getTutorialState().step).toBe(0);
});

it("로그아웃으로 되돌려도 튜토리얼 자리는 남겨 두어, 다른 안내가 끼어들지 않고 새 계정 튜토리얼이 다시 차지한다", () => {
  claimNoticeSlot("tutorial");
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });
  advanceTutorial(1, 2);

  resetTutorial();

  expect(getTutorialState().step).toBe(0);
  expect(claimNoticeSlot("recommendedUpdate")).toBe(false);
  expect(claimNoticeSlot("tutorial")).toBe(true);
});
