import { act, render, screen, userEvent } from "@testing-library/react-native";

import type { ReminderValue } from "@/features/link/reminder.utils";
import { getTomorrowDate } from "@/utils/datetime";

import {
  advanceTutorial,
  getTutorialState,
  resetTutorial,
  startTutorial,
} from "../tutorialStore";
import { runTutorialTargetAction } from "../tutorialTargets";
import { TutorialReminderSection } from "./TutorialReminderSection";

jest.mock("../tutorial.api", () => ({ finishAppTutorial: jest.fn() }));
jest.mock("../tutorialStorage", () => ({ writeTutorialStage: jest.fn() }));
jest.mock("@/features/share-guide/shareGuideStorage", () => ({
  markShareGuidePending: jest.fn(),
}));
jest.mock("@/features/reminder-prompt/useReminderPromptGate", () => ({
  showPendingReminderPrompt: jest.fn(),
}));

beforeEach(() => {
  resetTutorial();
  startTutorial({ userId: 1, linkUrl: "https://a.b/", step: 1 });
  advanceTutorial(1, 2);
});

it("리마인드를 켜면 내일 오전 9시로 정하고 3단계로 간다", async () => {
  const onChange = jest.fn();
  const user = userEvent.setup();

  await render(<TutorialReminderSection value={null} onChange={onChange} />);
  await user.press(screen.getByRole("switch", { name: "리마인드" }));

  expect(onChange).toHaveBeenCalledWith({
    date: getTomorrowDate(),
    hour: 9,
    minute: 0,
  });
  expect(getTutorialState().step).toBe(3);
});

it("주사위를 누르면 날짜를 바꾸고 굴렸다고 기억한다", async () => {
  advanceTutorial(2, 3);
  const value: ReminderValue = { date: getTomorrowDate(), hour: 9, minute: 0 };
  const onChange = jest.fn();
  const user = userEvent.setup();

  await render(<TutorialReminderSection value={value} onChange={onChange} />);
  await user.press(screen.getByRole("button", { name: "랜덤 날짜" }));

  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ hour: 9, minute: 0 }),
  );
  expect(getTutorialState().hasRolled).toBe(true);
});

it("화면 읽기 대리 버튼으로도 리마인드를 켜고 주사위를 굴린다", async () => {
  const onChange = jest.fn();
  const { rerender } = await render(
    <TutorialReminderSection value={null} onChange={onChange} />,
  );

  await act(() => runTutorialTargetAction("reminderToggle"));
  expect(getTutorialState().step).toBe(3);

  const value: ReminderValue = { date: getTomorrowDate(), hour: 9, minute: 0 };
  await rerender(<TutorialReminderSection value={value} onChange={onChange} />);
  await act(() => runTutorialTargetAction("dice"));
  expect(getTutorialState().hasRolled).toBe(true);
});
