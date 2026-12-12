const mockOpenUrlInPlace = jest.fn();
jest.mock("@/utils/openUrlInPlace", () => ({
  openUrlInPlace: (...args: unknown[]) => mockOpenUrlInPlace(...args),
}));
const mockCloseSheet = jest.fn();
jest.mock("@/components/ui/sheet-screen/useSheetRouteNavigation", () => ({
  useSheetRouteNavigation: () => ({ closeSheet: mockCloseSheet }),
}));
const mockParams = jest.fn<Record<string, string>, []>();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams(),
}));

import { render, screen, userEvent } from "@testing-library/react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import { SharedFolderSavedSheet } from "./SharedFolderSavedSheet";

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderSheet = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SharedFolderSavedSheet />
    </SafeAreaProvider>,
  );

describe("SharedFolderSavedSheet", () => {
  beforeEach(() => {
    mockCloseSheet.mockClear();
    mockParams.mockReturnValue({ folderId: "123", variant: "member" });
  });

  test("회원이 저장했으면 앱 이용을 권한다", async () => {
    await renderSheet();

    expect(screen.getByText("링띵동을 앱에서 이용해 보세요")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "저장한 링크를 언제 어디서든\n쉽게 확인하고 관리해 보세요.",
      ),
    ).toBeOnTheScreen();
  });

  test("로그인하고 바로 저장했으면 저장 완료를 알린다", async () => {
    mockParams.mockReturnValue({ folderId: "123", variant: "afterLogin" });
    await renderSheet();

    expect(screen.getByText("폴더 저장을 완료했어요")).toBeOnTheScreen();
    expect(
      screen.getByText("저장한 폴더에서 링크를 확인하고 관리해 보세요."),
    ).toBeOnTheScreen();
  });

  test("[앱 열기]는 앱 스킴으로 복사된 폴더를 연다", async () => {
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "앱 열기" }));

    expect(mockOpenUrlInPlace).toHaveBeenLastCalledWith(
      "promise9web://archive/123",
    );
  });

  test("폴더 번호가 숫자가 아니면 [앱 열기]가 폴더 대신 앱만 연다", async () => {
    mockParams.mockReturnValue({ folderId: "../x", variant: "member" });
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "앱 열기" }));

    expect(mockOpenUrlInPlace).toHaveBeenLastCalledWith("promise9web://");
  });

  test("[브라우저에서 계속하기]는 시트만 닫는다", async () => {
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "브라우저에서 계속하기" }));

    expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  });
});
