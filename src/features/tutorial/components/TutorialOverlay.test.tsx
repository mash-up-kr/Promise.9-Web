import {
  act,
  render,
  renderHook,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { BackHandler } from "react-native";

import { consumeTitleEditHelpDeferral } from "@/features/link/titleEditHelpStorage";

import { finishAppTutorial } from "../tutorial.api";
import {
  advanceTutorial,
  getTutorialState,
  markTutorialRolled,
  resetTutorial,
  startTutorial,
} from "../tutorialStore";
import { TutorialOverlay, useIsRootSpotlightVisible } from "./TutorialOverlay";

let mockSegments: string[] = ["(tabs)"];
jest.mock("expo-router", () => ({ useSegments: () => mockSegments }));
jest.mock("../tutorial.api", () => ({ finishAppTutorial: jest.fn() }));
jest.mock("../tutorialStorage", () => ({ writeTutorialStage: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/features/share-guide/shareGuideStorage", () => ({
  markShareGuidePending: jest.fn(),
}));
jest.mock("@/features/reminder-prompt/useReminderPromptGate", () => ({
  showPendingReminderPrompt: jest.fn(),
}));
const mockTrackEvent = jest.fn();
jest.mock("@/components/analytics/AnalyticsContext", () => ({
  useAnalytics: () => ({ trackEvent: mockTrackEvent }),
}));

const URL = "https://www.instagram.com/p/abc/";

beforeEach(() => {
  jest.clearAllMocks();
  resetTutorial();
  mockSegments = ["(tabs)"];
  (finishAppTutorial as jest.Mock).mockResolvedValue(undefined);
});

it("홈 단계(1)는 루트에서만 말풍선을 그린다", async () => {
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });

  await render(<TutorialOverlay scope="sheet" />);
  expect(screen.queryByText("1/5")).not.toBeOnTheScreen();

  await render(<TutorialOverlay scope="root" />);
  expect(screen.getByText("1/5")).toBeOnTheScreen();
  expect(screen.getByText("+를 눌러 링크를 저장해 보세요")).toBeOnTheScreen();
});

it("저장 시트 단계(2~4)는 시트에서만 그린다", async () => {
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });
  advanceTutorial(1, 2);

  await render(<TutorialOverlay scope="root" />);
  expect(screen.queryByText("2/5")).not.toBeOnTheScreen();

  await render(<TutorialOverlay scope="sheet" />);
  expect(screen.getByText("리마인드를 켜 보세요")).toBeOnTheScreen();
});

it("진행 중이 아니면 아무것도 그리지 않는다", async () => {
  await render(<TutorialOverlay scope="root" />);

  expect(screen.queryByText("건너뛰기")).not.toBeOnTheScreen();
});

it("건너뛰면 튜토리얼을 끝내고 단계를 기록하고 시트 닫기를 부른다", async () => {
  const onSkip = jest.fn();
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });
  advanceTutorial(1, 2);
  const user = userEvent.setup();

  await render(<TutorialOverlay scope="sheet" onSkip={onSkip} />);
  await user.press(screen.getByText("건너뛰기"));

  expect(getTutorialState().step).toBe(0);
  expect(finishAppTutorial).toHaveBeenCalledTimes(1);
  expect(onSkip).toHaveBeenCalledTimes(1);
  expect(mockTrackEvent).toHaveBeenCalledWith(
    expect.objectContaining({
      custom_data: expect.objectContaining({ label: "tutorial.skip", step: 2 }),
    }),
  );
});

it("3단계는 주사위를 굴린 뒤에만 [다음]이 생기고, 누르면 4단계로 간다", async () => {
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });
  advanceTutorial(1, 2);
  advanceTutorial(2, 3);
  const user = userEvent.setup();

  await render(<TutorialOverlay scope="sheet" />);
  expect(screen.getByText("주사위는 랜덤 날짜예요")).toBeOnTheScreen();
  expect(screen.queryByText("다음")).not.toBeOnTheScreen();

  await act(() => markTutorialRolled());
  await user.press(await screen.findByText("다음"));

  expect(getTutorialState().step).toBe(4);
});

it("5단계에서 링크 상세로 가면 튜토리얼을 끝낸다", async () => {
  startTutorial({ userId: 1, linkUrl: URL, step: 5 });
  const { rerender } = await render(<TutorialOverlay scope="root" />);
  expect(screen.getByText("저장한 링크는 여기 모여요")).toBeOnTheScreen();

  mockSegments = ["link", "[id]"];
  await rerender(<TutorialOverlay scope="root" />);

  await waitFor(() => expect(getTutorialState().step).toBe(0));
  expect(finishAppTutorial).toHaveBeenCalledTimes(1);
  // 카드로 연 상세에는 제목 수정 도움말을 띄우지 않는다.
  expect(consumeTitleEditHelpDeferral()).toBe(true);
});

it("떠 있는 동안 안드로이드 뒤로 가기를 막는다", async () => {
  const addListener = jest.spyOn(BackHandler, "addEventListener");
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });

  await render(<TutorialOverlay scope="root" />);

  const handler = addListener.mock.calls[0][1];
  expect(handler()).toBe(true);
});

it("홈 단계라도 탭 밖 화면이 열려 있으면 루트 스포트라이트는 보이지 않는 것으로 본다", async () => {
  startTutorial({ userId: 1, linkUrl: URL, step: 1 });

  const { result, rerender } = await renderHook(() =>
    useIsRootSpotlightVisible(),
  );
  expect(result.current).toBe(true);

  mockSegments = ["link", "1"];
  await rerender({});
  expect(result.current).toBe(false);
});
