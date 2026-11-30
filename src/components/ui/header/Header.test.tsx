import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import { Header, headerContainerStyles } from "./Header";

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderWithSafeArea = (ui: React.ReactElement) =>
  render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

describe("Header", () => {
  test("left·title·right 슬롯을 렌더한다", async () => {
    await renderWithSafeArea(
      <Header
        left={<Text>왼쪽</Text>}
        title="제목"
        right={<Text>오른쪽</Text>}
      />,
    );
    expect(screen.getByText("왼쪽")).toBeOnTheScreen();
    expect(screen.getByText("제목")).toBeOnTheScreen();
    expect(screen.getByText("오른쪽")).toBeOnTheScreen();
  });

  // 긴 폴더명이 오른쪽 버튼을 밀어내지 않게 한 줄로 말줄임한다(공유 폴더 시안 ②).
  test("문자열 타이틀은 한 줄로 말줄임한다", async () => {
    await renderWithSafeArea(<Header title="아주 긴 폴더 이름" />);
    expect(screen.getByText("아주 긴 폴더 이름")).toHaveProp(
      "numberOfLines",
      1,
    );
  });

  test("슬롯 없이도 정상 렌더된다", async () => {
    const { toJSON } = await renderWithSafeArea(<Header />);
    expect(toJSON()).toBeTruthy();
  });

  // jest 는 className 을 해석하지 않으므로 tv 매핑을 직접 단언한다(expo-pitfalls).
  describe("headerContainerStyles", () => {
    test("기본은 base 솔리드 배경을 칠한다", () => {
      expect(headerContainerStyles({ background: true })).toContain(
        "bg-background-base",
      );
    });

    test("background=false 면 배경을 칠하지 않는다(링크 상세)", () => {
      expect(headerContainerStyles({ background: false }) ?? "").not.toContain(
        "bg-background-base",
      );
    });
  });
});
