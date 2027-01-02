jest.mock("@/utils/openExternalUrl", () => ({ openExternalUrl: jest.fn() }));

import {
  APP_STORE_URL,
  PLAY_STORE_URL,
} from "@shared/app-install/appInstall.constants";
import { render, screen, userEvent } from "@testing-library/react-native";

import { openExternalUrl } from "@/utils/openExternalUrl";

import { AppInstallContent } from "./AppInstallContent";

const APP_STORE = "App Store에서 다운로드하기";
const GOOGLE_PLAY = "Google Play에서 다운로드";
const originalUserAgent = globalThis.navigator.userAgent;
const setUserAgent = (userAgent: string) =>
  Object.defineProperty(globalThis.navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });

afterEach(() => setUserAgent(originalUserAgent));

describe("AppInstallContent", () => {
  test.each([
    [
      "iPhone 은 App Store 배지만",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      [APP_STORE],
    ],
    [
      "Android 는 Google Play 배지만",
      "Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
      [GOOGLE_PLAY],
    ],
    [
      "판별할 수 없는 기기는 두 배지 모두",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
      [APP_STORE, GOOGLE_PLAY],
    ],
  ])("mobile: %s 보여준다", async (_name, userAgent, expected) => {
    setUserAgent(userAgent);
    await render(<AppInstallContent variant="mobile" />);

    const shown = screen
      .getAllByRole("link")
      .map((badge) => badge.props.accessibilityLabel);
    expect(shown).toEqual(expected);
    expect(screen.queryByLabelText("앱 설치 QR 코드")).toBeNull();
  });

  test("Google Play 배지를 누르면 Google Play 를 연다", async () => {
    await render(<AppInstallContent variant="mobile" />);

    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: GOOGLE_PLAY }));

    expect(openExternalUrl).toHaveBeenCalledWith(PLAY_STORE_URL);
  });

  test("App Store 배지를 누르면 App Store 를 연다", async () => {
    await render(<AppInstallContent variant="mobile" />);

    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: APP_STORE }));

    expect(openExternalUrl).toHaveBeenCalledWith(APP_STORE_URL);
  });

  test("desktop 은 QR 과 안내를 보여주고 배지는 없다", async () => {
    await render(<AppInstallContent variant="desktop" />);

    expect(screen.getByLabelText("앱 설치 QR 코드")).toBeOnTheScreen();
    expect(screen.getByText("휴대폰 카메라로 스캔해 주세요")).toBeOnTheScreen();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
