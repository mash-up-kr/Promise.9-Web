import {
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";

import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import {
  SnackbarProvider,
  SnackbarScreen,
  useSnackbar,
} from "@/components/ui/snackbar/SnackbarProvider";

import { BottomSheet } from "./BottomSheet";
import { useSheetDismiss } from "./useSheetDismiss";

function DismissButton() {
  const dismiss = useSheetDismiss();
  return (
    <Pressable accessibilityRole="button" onPress={dismiss}>
      <Text>닫기</Text>
    </Pressable>
  );
}

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe("useSheetDismiss", () => {
  test("dismiss 를 호출하면 시트가 닫히고 onClose 가 불린다", async () => {
    const onClose = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <BottomSheet onClose={onClose}>
          <DismissButton />
        </BottomSheet>
      </SafeAreaProvider>,
    );

    const user = userEvent.setup();
    await user.press(screen.getByText("닫기"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // 저장 직후의 스낵바처럼 시트가 내려가는 동안 뜨는 것은 아래 화면에 그려야 위치가 튀지 않는다.
  test("dismiss 한 뒤에 띄운 스낵바는 닫히는 시트가 아니라 아래 화면에 그린다", async () => {
    function ShowButton() {
      const { show } = useSnackbar();
      return (
        <Pressable
          accessibilityRole="button"
          onPress={() => show({ message: "링크를 저장했어요" })}
        >
          <Text>저장</Text>
        </Pressable>
      );
    }
    // 닫힘 애니메이션이 끝나기 전 — 라우트가 아직 남아 있다.
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <SnackbarProvider>
          <View testID="sheet-route">
            <SnackbarScreen isModal>
              <BottomSheet onClose={jest.fn()}>
                <DismissButton />
                <ShowButton />
              </BottomSheet>
            </SnackbarScreen>
          </View>
        </SnackbarProvider>
      </SafeAreaProvider>,
    );

    const user = userEvent.setup();
    await user.press(screen.getByText("닫기"));
    await user.press(screen.getByText("저장"));

    expect(screen.getByText("링크를 저장했어요")).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("sheet-route")).queryByText(
        "링크를 저장했어요",
      ),
    ).toBeNull();
  });

  // 닫히는 시트를 다시 잡아 올리거나 키보드가 내려가며 시트가 제자리로 돌아오는 경우.
  test("dismiss 한 시트가 다시 열리면 그 뒤의 스낵바를 다시 시트 안에 그린다", async () => {
    function ShowButton() {
      const { show } = useSnackbar();
      return (
        <Pressable
          accessibilityRole="button"
          onPress={() => show({ message: "저장하지 못했어요" })}
        >
          <Text>저장</Text>
        </Pressable>
      );
    }
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <SnackbarProvider>
          <View testID="sheet-route">
            <SnackbarScreen isModal>
              <BottomSheet onClose={jest.fn()}>
                <DismissButton />
                <ShowButton />
              </BottomSheet>
            </SnackbarScreen>
          </View>
        </SnackbarProvider>
      </SafeAreaProvider>,
    );

    const user = userEvent.setup();
    await user.press(screen.getByText("닫기"));
    await user.press(screen.getByLabelText("sheet-reopen"));
    await user.press(screen.getByText("저장"));

    expect(
      within(screen.getByTestId("sheet-route")).getByText("저장하지 못했어요"),
    ).toBeOnTheScreen();
  });
});
