const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({
    canGoBack: () => false,
    back: jest.fn(),
    replace: mockReplace,
  }),
}));

import { render, screen, userEvent } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SUPPORT_EMAIL } from "@/constants/app.constants";
import { SupportScreen } from "./SupportScreen";

const renderScreen = (isSignedIn = true) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 375, height: 812 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <SupportScreen isSignedIn={isSignedIn} />
    </SafeAreaProvider>,
  );

describe("SupportScreen", () => {
  beforeEach(() => mockReplace.mockClear());

  // 홈은 보호 라우트라 로그인 안 된 방문자에게는 이동이 무시된다.
  test.each([
    [true, "/"],
    [false, "/login"],
  ])("로그인 %s 이면 돌아갈 화면이 없을 때 뒤로 가기는 %s 로 보낸다", async (isSignedIn, href) => {
    await renderScreen(isSignedIn);

    await userEvent.setup().press(screen.getByLabelText("뒤로 가기"));

    expect(mockReplace).toHaveBeenCalledWith(href);
  });

  test("제목과 문의 이메일을 보여준다", async () => {
    await renderScreen();
    expect(screen.getByText("고객지원")).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(SUPPORT_EMAIL))).toBeOnTheScreen();
  });

  // 스토어 심사가 지원 URL 에서 기대하는 항목 — 문의 창구와 계정 삭제 경로.
  test("계정 삭제 안내와 약관·방침 링크를 담는다", async () => {
    await renderScreen();
    expect(screen.getByText(/회원 탈퇴/)).toBeOnTheScreen();
    expect(screen.getByText(/개인정보처리방침/)).toBeOnTheScreen();
  });

  test("리마인드가 이메일과 앱 기기 알림으로 간다고 밝힌다", async () => {
    await renderScreen();
    expect(screen.getByText(/이메일로 보내드리고/)).toBeOnTheScreen();
    expect(screen.getByText(/기기 알림으로도 보내드립니다/)).toBeOnTheScreen();
    expect(
      screen.getByText(/앱의 설정 > 알림 > 앱 푸시 알림이 켜져 있는지/),
    ).toBeOnTheScreen();
  });

  test("이메일이 오지 않을 때 이메일 알림 설정과 둘 다 끈 경우를 안내한다", async () => {
    await renderScreen();
    expect(
      screen.getByText(/설정 > 알림 > 이메일 알림이 켜져 있는지/),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        /이메일 알림과 앱 푸시 알림을 모두 끄면 리마인드를 보내지 않습니다/,
      ),
    ).toBeOnTheScreen();
  });
});
