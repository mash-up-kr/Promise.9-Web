jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({
    canGoBack: () => true,
    back: jest.fn(),
    replace: jest.fn(),
  }),
}));

import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LegalScreen } from "./LegalScreen";

const renderScreen = (kind: "terms" | "privacy") =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 375, height: 812 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <LegalScreen kind={kind} />
    </SafeAreaProvider>,
  );

describe("LegalScreen", () => {
  test("약관 제목과 본문 조항을 렌더한다", async () => {
    await renderScreen("terms");
    expect(screen.getByText("서비스 이용약관")).toBeOnTheScreen();
    expect(screen.getByText("제1조 (목적)")).toBeOnTheScreen();
  });

  test("개인정보 제목과 본문 조항을 렌더한다", async () => {
    await renderScreen("privacy");
    expect(screen.getByText("개인정보처리방침")).toBeOnTheScreen();
    expect(
      screen.getByText("제1조 (수집하는 개인정보 항목)"),
    ).toBeOnTheScreen();
  });

  // 시안(1:2436 · 1:2469): 시행일 등 머리 단락과 첫 조항 사이에 구분선이 있다.
  test.each([
    "terms",
    "privacy",
  ] as const)("%s 머리 단락 아래에 구분선을 그린다", async (kind) => {
    await renderScreen(kind);
    expect(screen.getByTestId("legal-preamble-divider")).toBeOnTheScreen();
  });

  // 시안: 약관 머리 단락만 text-normal(#e9e9eb), 방침 머리 단락은 본문색 그대로다.
  test("약관 머리 단락은 text-normal 색으로 그린다", async () => {
    await renderScreen("terms");
    expect(screen.getByText("시행일: 2026년 12월 2일")).toHaveStyle({
      color: "#e9e9eb",
    });
    expect(screen.getByText(/^약관은 팀 Promise\.9/)).toHaveStyle({
      color: "#8a8a93",
    });
  });

  test("방침 머리 단락은 본문색을 유지한다", async () => {
    await renderScreen("privacy");
    expect(screen.getByText("시행일: 2026년 12월 2일")).toHaveStyle({
      color: "#8a8a93",
    });
  });
});
