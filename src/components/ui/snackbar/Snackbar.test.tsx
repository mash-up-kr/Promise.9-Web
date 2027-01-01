// iOS 만 투명 모달 라우트를 네이티브 모달로 띄운다 — 테스트별로 플랫폼을 바꿔 본다.
const mockPlatform = { isIOS: true };
jest.mock("@/constants/platform.constants", () => ({
  isShareExtension: jest.requireActual("@/constants/platform.constants")
    .isShareExtension,
  get isIOS() {
    return mockPlatform.isIOS;
  },
  get isAndroid() {
    return !mockPlatform.isIOS;
  },
  isWeb: false,
  isServer: false,
}));

afterEach(() => {
  mockPlatform.isIOS = true;
});

import {
  act,
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native";
import type { ReactNode } from "react";
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  SnackbarProvider,
  SnackbarScreen,
  useLeaveSnackbarScreen,
  useRejoinSnackbarScreen,
  useSnackbar,
  useSnackbarBottomInset,
} from "./SnackbarProvider";

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function Harness({
  message = "링크를 저장했어요.",
  action,
  icon,
}: {
  message?: string;
  action?: { label: string; onPress: () => void };
  icon?: ReactNode;
}) {
  const { show } = useSnackbar();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="show"
      onPress={() => show({ message, action, icon })}
    >
      <Text>trigger</Text>
    </Pressable>
  );
}

function renderWithProvider(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <SnackbarProvider>{ui}</SnackbarProvider>
    </SafeAreaProvider>,
  );
}

describe("Snackbar", () => {
  test("처음엔 스낵바가 없다", async () => {
    await renderWithProvider(<Harness />);
    expect(screen.queryByText("링크를 저장했어요.")).toBeNull();
  });

  test("show 하면 메시지와 액션이 뜬다", async () => {
    const user = userEvent.setup();
    await renderWithProvider(
      <Harness action={{ label: "실행 취소", onPress: jest.fn() }} />,
    );
    await user.press(screen.getByLabelText("show"));
    expect(screen.getByText("링크를 저장했어요.")).toBeOnTheScreen();
    expect(screen.getByText("실행 취소")).toBeOnTheScreen();
  });

  test("액션을 누르면 onPress 호출 후 스낵바가 사라진다", async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await renderWithProvider(
      <Harness action={{ label: "실행 취소", onPress }} />,
    );
    await user.press(screen.getByLabelText("show"));
    await user.press(screen.getByText("실행 취소"));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("링크를 저장했어요.")).toBeNull();
  });

  test("액션이 없으면(오프라인) 액션 버튼이 없다", async () => {
    const user = userEvent.setup();
    await renderWithProvider(
      <Harness message="오프라인 상태예요. 연결되면 저장할게요." />,
    );
    await user.press(screen.getByLabelText("show"));
    expect(
      screen.getByText("오프라인 상태예요. 연결되면 저장할게요."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("실행 취소")).toBeNull();
  });

  test("4초가 지나면 자동으로 사라진다", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    try {
      await renderWithProvider(<Harness />);
      await user.press(screen.getByLabelText("show"));
      expect(screen.getByText("링크를 저장했어요.")).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(3900);
      });
      expect(screen.getByText("링크를 저장했어요.")).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(100);
      });
      expect(screen.queryByText("링크를 저장했어요.")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test("icon 을 넘기면 아이콘이 함께 뜬다", async () => {
    const user = userEvent.setup();
    await renderWithProvider(<Harness icon={<View testID="stub-icon" />} />);
    await user.press(screen.getByLabelText("show"));
    expect(screen.getByTestId("stub-icon")).toBeOnTheScreen();
  });

  test("icon 을 넘기지 않으면 아이콘 자리가 없다", async () => {
    const user = userEvent.setup();
    await renderWithProvider(<Harness />);
    await user.press(screen.getByLabelText("show"));
    expect(screen.queryByTestId("stub-icon")).toBeNull();
  });

  test("긴 메시지가 한 줄로 잘리지 않고 여러 줄로 보인다", async () => {
    const user = userEvent.setup();
    const longMessage = "오프라인 상태예요. 연결되면 저장할게요.";
    await renderWithProvider(<Harness message={longMessage} />);
    await user.press(screen.getByLabelText("show"));
    const messageText = screen.getByText(longMessage);
    expect(messageText.props.numberOfLines).toBeUndefined();
  });

  // 시트 라우트(투명 모달)는 루트 위에 따로 뜨는 화면이라, 루트에 그린 스낵바는 그 아래에 깔린다.
  describe("시트 라우트 위의 스낵바", () => {
    function App({
      isSheetOpen,
      isFolderSheetOpen = false,
    }: {
      isSheetOpen: boolean;
      isFolderSheetOpen?: boolean;
    }) {
      return (
        <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
          <SnackbarProvider>
            <Harness />
            {isSheetOpen && (
              <View testID="sheet-route">
                <SnackbarScreen isModal />
              </View>
            )}
            {/* 시트 위에 연 시트(링크 저장 → 폴더 추가) */}
            {isFolderSheetOpen && (
              <View testID="folder-sheet-route">
                <SnackbarScreen isModal />
              </View>
            )}
          </SnackbarProvider>
        </SafeAreaProvider>
      );
    }

    test("시트 라우트가 열려 있으면 스낵바를 그 화면 안에 그린다", async () => {
      const user = userEvent.setup();
      await render(<App isSheetOpen />);

      await user.press(screen.getByLabelText("show"));

      expect(
        within(screen.getByTestId("sheet-route")).getByText(
          "링크를 저장했어요.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getAllByText("링크를 저장했어요.")).toHaveLength(1);
    });

    // Android·웹은 루트 스낵바가 시트 위에 그대로 보인다.
    test("iOS 가 아니면 시트 라우트가 열려 있어도 루트에 그린다", async () => {
      mockPlatform.isIOS = false;
      const user = userEvent.setup();
      await render(<App isSheetOpen />);

      await user.press(screen.getByLabelText("show"));

      expect(
        within(screen.getByTestId("sheet-route")).queryByText(
          "링크를 저장했어요.",
        ),
      ).toBeNull();
      expect(screen.getByText("링크를 저장했어요.")).toBeOnTheScreen();
    });

    // 저장 성공처럼 스낵바를 띄우고 바로 시트를 닫아도 아래 화면에서 이어서 보인다.
    test("시트 라우트가 닫히면 떠 있던 스낵바를 아래 화면에 이어서 그린다", async () => {
      const user = userEvent.setup();
      await render(<App isSheetOpen />);
      await user.press(screen.getByLabelText("show"));

      await screen.rerender(<App isSheetOpen={false} />);

      expect(screen.queryByTestId("sheet-route")).toBeNull();
      expect(screen.getByText("링크를 저장했어요.")).toBeOnTheScreen();
    });

    test("위에 연 시트가 닫히면 그 시트의 스낵바를 아래 시트에 이어서 그린다", async () => {
      const user = userEvent.setup();
      await render(<App isSheetOpen isFolderSheetOpen />);
      await user.press(screen.getByLabelText("show"));
      expect(
        within(screen.getByTestId("folder-sheet-route")).getByText(
          "링크를 저장했어요.",
        ),
      ).toBeOnTheScreen();

      await screen.rerender(<App isSheetOpen />);

      expect(
        within(screen.getByTestId("sheet-route")).getByText(
          "링크를 저장했어요.",
        ),
      ).toBeOnTheScreen();
    });

    test("루트에 뜬 스낵바는 시트가 열려도 루트에 남는다", async () => {
      const user = userEvent.setup();
      await render(<App isSheetOpen={false} />);
      await user.press(screen.getByLabelText("show"));

      await screen.rerender(<App isSheetOpen />);

      expect(
        within(screen.getByTestId("sheet-route")).queryByText(
          "링크를 저장했어요.",
        ),
      ).toBeNull();
      expect(screen.getByText("링크를 저장했어요.")).toBeOnTheScreen();
    });

    test("시트에 뜬 스낵바는 그 위에 시트가 열려도 그 시트에 남는다", async () => {
      const user = userEvent.setup();
      await render(<App isSheetOpen />);
      await user.press(screen.getByLabelText("show"));

      await screen.rerender(<App isSheetOpen isFolderSheetOpen />);

      expect(
        within(screen.getByTestId("sheet-route")).getByText(
          "링크를 저장했어요.",
        ),
      ).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("folder-sheet-route")).queryByText(
          "링크를 저장했어요.",
        ),
      ).toBeNull();
    });

    test("띄운 시트가 닫힌 뒤 새로 열린 시트로는 옮기지 않는다", async () => {
      const user = userEvent.setup();
      await render(<App isSheetOpen />);
      await user.press(screen.getByLabelText("show"));
      await screen.rerender(<App isSheetOpen={false} />);

      await screen.rerender(<App isSheetOpen={false} isFolderSheetOpen />);

      expect(
        within(screen.getByTestId("folder-sheet-route")).queryByText(
          "링크를 저장했어요.",
        ),
      ).toBeNull();
      expect(screen.getByText("링크를 저장했어요.")).toBeOnTheScreen();
    });

    test("아래 화면으로 옮겨 그려도 자동으로 사라지는 시각은 그대로다", async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      try {
        await render(<App isSheetOpen />);
        await user.press(screen.getByLabelText("show"));
        await act(async () => {
          jest.advanceTimersByTime(3500);
        });

        await screen.rerender(<App isSheetOpen={false} />);
        expect(screen.getByText("링크를 저장했어요.")).toBeOnTheScreen();
        await act(async () => {
          jest.advanceTimersByTime(500);
        });

        expect(screen.queryByText("링크를 저장했어요.")).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });
  });
  describe("위치", () => {
    // getTabBarBottom(34) + 탭 바 높이 60
    const TAB_BAR_INSET = 94;

    function BottomBar({ inset }: { inset: number }) {
      useSnackbarBottomInset(inset);
      return null;
    }

    function DismissButton() {
      const leave = useLeaveSnackbarScreen();
      const rejoin = useRejoinSnackbarScreen();
      return (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="dismiss"
            onPress={leave}
          >
            <Text>dismiss</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="reopen"
            onPress={rejoin}
          >
            <Text>reopen</Text>
          </Pressable>
        </>
      );
    }

    function Screens({
      hasTabBar = true,
      isDetailOpen = false,
      isSheetOpen = false,
    }: {
      hasTabBar?: boolean;
      isDetailOpen?: boolean;
      isSheetOpen?: boolean;
    }) {
      return (
        <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
          <SnackbarProvider>
            <SnackbarScreen isModal={false}>
              {hasTabBar && <BottomBar inset={TAB_BAR_INSET} />}
              <Harness />
            </SnackbarScreen>
            {isDetailOpen && <SnackbarScreen isModal={false} />}
            {isSheetOpen && (
              <View testID="sheet-route">
                <SnackbarScreen isModal>
                  <DismissButton />
                </SnackbarScreen>
              </View>
            )}
          </SnackbarProvider>
        </SafeAreaProvider>
      );
    }

    const getSnackbarBottom = () =>
      StyleSheet.flatten(screen.getByTestId("snackbar-host").props.style)
        .bottom;

    test("하단 고정 요소가 없는 화면에서는 바닥(safe area + 16)에 뜬다", async () => {
      const user = userEvent.setup();
      await render(<Screens hasTabBar={false} />);

      await user.press(screen.getByLabelText("show"));

      expect(getSnackbarBottom()).toBe(34 + 16);
    });

    test("탭 바처럼 하단에 고정된 요소가 있으면 그 위 16px 에 뜬다", async () => {
      const user = userEvent.setup();
      await render(<Screens />);

      await user.press(screen.getByLabelText("show"));

      expect(getSnackbarBottom()).toBe(TAB_BAR_INSET + 16);
    });

    test("하단 고정 요소가 사라지면 바닥으로 돌아온다", async () => {
      const user = userEvent.setup();
      await render(<Screens />);
      await user.press(screen.getByLabelText("show"));

      await screen.rerender(<Screens hasTabBar={false} />);

      expect(getSnackbarBottom()).toBe(34 + 16);
    });

    test("탭 바가 없는 화면이 위에 쌓이면 아래 화면의 탭 바를 따르지 않는다", async () => {
      const user = userEvent.setup();
      await render(<Screens isDetailOpen />);

      await user.press(screen.getByLabelText("show"));

      expect(getSnackbarBottom()).toBe(34 + 16);
    });

    test("iOS 는 시트가 열린 동안 띄우면 시트 안 바닥에 뜬다", async () => {
      const user = userEvent.setup();
      await render(<Screens isSheetOpen />);

      await user.press(screen.getByLabelText("show"));

      expect(
        within(screen.getByTestId("sheet-route")).getByText(
          "링크를 저장했어요.",
        ),
      ).toBeOnTheScreen();
      expect(getSnackbarBottom()).toBe(34 + 16);
    });

    // Android·웹은 루트 자리가 시트 위에 그려진다 — 탭 바 높이로 올리면 시트 한가운데를 가린다.
    test("iOS 가 아니어도 시트가 열린 동안 띄우면 탭 바 위로 올리지 않는다", async () => {
      mockPlatform.isIOS = false;
      const user = userEvent.setup();
      await render(<Screens isSheetOpen />);

      await user.press(screen.getByLabelText("show"));

      expect(getSnackbarBottom()).toBe(34 + 16);
    });

    // 루트 자리는 Android·웹에서 시트 위에 그려진다 — 탭 바 높이에 두면 나중에 열린 시트 한가운데를 가린다.
    test.each([
      ["iOS", true],
      ["Android·웹", false],
    ])("%s: 탭 바 위에 떠 있는 동안 시트가 열리면 바닥으로 내린다", async (_, isIOS) => {
      mockPlatform.isIOS = isIOS;
      const user = userEvent.setup();
      await render(<Screens />);
      await user.press(screen.getByLabelText("show"));
      expect(getSnackbarBottom()).toBe(TAB_BAR_INSET + 16);

      await screen.rerender(<Screens isSheetOpen />);

      expect(getSnackbarBottom()).toBe(34 + 16);
    });

    // 닫히던 시트를 다시 잡아 올리면 시트는 열린 채 남는다 — 그 뒤의 스낵바는 다시 시트의 것이다.
    test.each([
      ["iOS", true],
      ["Android·웹", false],
    ])("%s: 닫히다 만 시트가 다시 열리면 이후의 스낵바를 다시 시트 안 바닥에 띄운다", async (_, isIOS) => {
      mockPlatform.isIOS = isIOS;
      const user = userEvent.setup();
      await render(<Screens isSheetOpen />);
      await user.press(screen.getByLabelText("dismiss"));
      await user.press(screen.getByLabelText("reopen"));

      await user.press(screen.getByLabelText("show"));

      expect(getSnackbarBottom()).toBe(34 + 16);
      expect(
        within(screen.getByTestId("sheet-route")).queryAllByText(
          "링크를 저장했어요.",
        ),
      ).toHaveLength(isIOS ? 1 : 0);
    });

    // 저장 직후 — 시트가 내려가는 동안 뜨는 스낵바는 아래 화면의 것이다.
    test.each([
      ["iOS", true],
      ["Android·웹", false],
    ])("%s: 시트가 닫히기 시작한 뒤 띄우면 처음부터 탭 바 위에 뜨고 움직이지 않는다", async (_, isIOS) => {
      mockPlatform.isIOS = isIOS;
      const user = userEvent.setup();
      await render(<Screens isSheetOpen />);
      await user.press(screen.getByLabelText("dismiss"));

      await user.press(screen.getByLabelText("show"));

      expect(
        within(screen.getByTestId("sheet-route")).queryByText(
          "링크를 저장했어요.",
        ),
      ).toBeNull();
      expect(getSnackbarBottom()).toBe(TAB_BAR_INSET + 16);

      await screen.rerender(<Screens />);

      expect(getSnackbarBottom()).toBe(TAB_BAR_INSET + 16);
    });
  });

  describe("스크린 리더 알림", () => {
    // jest 환경의 AccessibilityInfo 는 이미 mock 이라 앞선 테스트의 호출이 쌓여 있다.
    const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);

    beforeEach(() => {
      announce.mockClear();
    });

    // 웹 aria-live · Android accessibilityLiveRegion — 영역이 먼저 있어야 나중에 들어온 문구를 읽는다.
    test("스낵바가 없을 때부터 있는 polite 알림 영역 안에 그린다", async () => {
      mockPlatform.isIOS = false;
      const user = userEvent.setup();
      await renderWithProvider(<Harness />);
      const region = screen.getByTestId("snackbar-live-region");
      expect(region.props.role).toBe("status");
      expect(region.props["aria-live"]).toBe("polite");

      await user.press(screen.getByLabelText("show"));

      expect(within(region).getByText("링크를 저장했어요.")).toBeOnTheScreen();
      expect(announce).not.toHaveBeenCalled();
    });

    test("iOS 는 띄울 때마다 문구를 읽어 준다 — 같은 문구가 연달아 와도", async () => {
      const user = userEvent.setup();
      await renderWithProvider(<Harness />);

      await user.press(screen.getByLabelText("show"));
      await user.press(screen.getByLabelText("show"));

      expect(announce).toHaveBeenCalledTimes(2);
      expect(announce).toHaveBeenLastCalledWith("링크를 저장했어요.");
    });
  });
});
