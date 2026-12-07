import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { releaseNoticeSlot } from "@/features/app-notice/noticeSlot";
import { shareUrl } from "@/utils/share";

import { ShareGuideSheet } from "./ShareGuideSheet";
import {
  SHARE_GUIDE_COPY,
  SHARE_GUIDE_SHARE_URL,
  SHARE_GUIDE_STEPS,
} from "./shareGuide.constants";
import { markShareGuideShown } from "./shareGuideStorage";

let mockIsIOS = true;
let mockManufacturer: string | null = null;
jest.mock("@/constants/platform.constants", () => ({
  get isIOS() {
    return mockIsIOS;
  },
  isWeb: false,
  isAndroid: false,
  isShareExtension: () => false,
}));
jest.mock("expo-device", () => ({
  get manufacturer() {
    return mockManufacturer;
  },
}));
const mockCloseSheet = jest.fn();
jest.mock("@/components/ui/sheet-screen/useSheetRouteNavigation", () => ({
  useSheetRouteNavigation: () => ({ closeSheet: mockCloseSheet }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock("@/utils/share", () => ({ shareUrl: jest.fn() }));
jest.mock("@/features/app-notice/noticeSlot", () => ({
  releaseNoticeSlot: jest.fn(),
}));
jest.mock("./shareGuideStorage", () => ({
  markShareGuideShown: jest.fn().mockResolvedValue(undefined),
}));

const mockShareUrl = jest.mocked(shareUrl);

async function renderSheet() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 800 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ShareGuideSheet />
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIsIOS = true;
  mockManufacturer = null;
  mockShareUrl.mockResolvedValue("shared");
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
});

const ALL_STEPS = [
  ...SHARE_GUIDE_STEPS.ios,
  ...SHARE_GUIDE_STEPS.android,
  ...SHARE_GUIDE_STEPS.samsung,
];

test.each([
  ["ios", true, null],
  ["android", false, "Google"],
  ["samsung", false, "samsung"],
] as const)("%s 문구만 보여 준다", async (variant, isIOS, manufacturer) => {
  mockIsIOS = isIOS;
  mockManufacturer = manufacturer;
  await renderSheet();

  expect(screen.getByText(SHARE_GUIDE_COPY.title)).toBeOnTheScreen();
  const steps: readonly string[] = SHARE_GUIDE_STEPS[variant];
  for (const step of steps) {
    expect(screen.getByText(step)).toBeOnTheScreen();
  }
  for (const other of ALL_STEPS.filter((s) => !steps.includes(s))) {
    expect(screen.queryByText(other)).toBeNull();
  }
  expect(
    screen.getByLabelText("공유 시트 예시, 링띵동 위치"),
  ).toBeOnTheScreen();
});

test("열리면 표시 기록을 한 번 남긴다", async () => {
  await renderSheet();

  expect(markShareGuideShown).toHaveBeenCalledTimes(1);
});

test("공유 메뉴 열기 — 스토어 주소로 공유 시트를 띄우고 끝나면 닫는다", async () => {
  let resolveShare: (v: "shared") => void = () => {};
  mockShareUrl.mockReturnValue(
    new Promise((resolve) => {
      resolveShare = resolve;
    }),
  );
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: SHARE_GUIDE_COPY.primary }));

  expect(mockShareUrl).toHaveBeenCalledWith(SHARE_GUIDE_SHARE_URL);
  expect(mockCloseSheet).not.toHaveBeenCalled();

  await act(async () => resolveShare("shared"));

  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
});

test("나중에 할게요 — 공유 없이 닫는다", async () => {
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: SHARE_GUIDE_COPY.secondary }));

  expect(mockShareUrl).not.toHaveBeenCalled();
  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
});

test("버튼으로 닫은 뒤 시트 닫힘 콜백이 다시 와도 한 번만 닫는다", async () => {
  await renderSheet();
  const user = userEvent.setup();

  await user.press(
    screen.getByRole("button", { name: SHARE_GUIDE_COPY.secondary }),
  );
  await user.press(screen.getByLabelText("sheet-dismiss"));

  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
});

test("내려가면 안내 슬롯을 돌려준다", async () => {
  await renderSheet();
  expect(releaseNoticeSlot).not.toHaveBeenCalled();

  await screen.unmount();

  expect(releaseNoticeSlot).toHaveBeenCalledWith("shareGuide");
});

test("동작 줄이기가 켜져 있어도 같은 내용을 그린다", async () => {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(true);
  await renderSheet();

  expect(screen.getByText(SHARE_GUIDE_COPY.title)).toBeOnTheScreen();
  for (const step of SHARE_GUIDE_STEPS.ios) {
    expect(screen.getByText(step)).toBeOnTheScreen();
  }
});

test("링띵동 칸은 크기를 바꾸지 않고 등장 애니메이션으로만 나타난다", async () => {
  await renderSheet();

  let cell = screen.getByText("링띵동", { includeHiddenElements: true }).parent;
  while (cell && !cell.props.entering) cell = cell.parent;

  expect(cell?.props.entering).toBeDefined();
  expect(JSON.stringify(cell?.props.style ?? {})).not.toContain("scale");
});
