import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ArchiveMoreMenu } from "./ArchiveMoreMenu";

// 어떤 글리프를 그리는지 보려고 해당 아이콘만 testID 스텁으로 바꾼다.
jest.mock("lucide-react-native", () => {
  const { createElement } = require("react");
  const { View } = require("react-native");
  return {
    ...jest.requireActual("lucide-react-native"),
    ArrowDownUp: (props: object) =>
      createElement(View, { ...props, testID: "icon-arrow-down-up" }),
  };
});

const renderMenu = (props?: Partial<Parameters<typeof ArchiveMoreMenu>[0]>) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 375, height: 812 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <ArchiveMoreMenu
        onCreateFolder={jest.fn()}
        onEditOrder={jest.fn()}
        {...props}
      />
    </SafeAreaProvider>,
  );

describe("ArchiveMoreMenu", () => {
  test("처음에는 메뉴가 닫혀 있다", async () => {
    await renderMenu();
    expect(screen.queryByText("새 폴더 만들기")).toBeNull();
  });

  test("더보기를 누르면 메뉴 항목이 나타난다", async () => {
    await renderMenu();
    await fireEvent.press(screen.getByLabelText("더보기"));
    expect(screen.getByText("새 폴더 만들기")).toBeOnTheScreen();
    expect(screen.getByText("폴더 정렬 편집")).toBeOnTheScreen();
  });

  // Figma 보관함 메뉴는 arrow-down-up(왼쪽 ↓ · 오른쪽 ↑)이다(#236).
  test("폴더 정렬 편집 아이콘은 시안의 arrow-down-up 이다", async () => {
    await renderMenu();
    await fireEvent.press(screen.getByLabelText("더보기"));
    expect(screen.getByTestId("icon-arrow-down-up")).toBeOnTheScreen();
  });

  test("새 폴더 만들기를 누르면 onCreateFolder 를 호출한다", async () => {
    const onCreateFolder = jest.fn();
    await renderMenu({ onCreateFolder });
    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("새 폴더 만들기"));
    expect(onCreateFolder).toHaveBeenCalledTimes(1);
  });

  test("폴더 정렬 편집을 누르면 onEditOrder 를 호출한다", async () => {
    const onEditOrder = jest.fn();
    await renderMenu({ onEditOrder });
    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("폴더 정렬 편집"));
    expect(onEditOrder).toHaveBeenCalledTimes(1);
  });
});
