const mockPlatform = { isWeb: true };
jest.mock("@/constants/platform.constants", () => ({
  get isWeb() {
    return mockPlatform.isWeb;
  },
}));
const mockGetStoreUrl = jest.fn();
jest.mock("@shared/app-install/appInstall.utils", () => ({
  ...jest.requireActual("@shared/app-install/appInstall.utils"),
  getStoreUrl: (os: string) => mockGetStoreUrl(os),
}));
const mockTrackEvent = jest.fn((_input: unknown) => true);
jest.mock("@/components/analytics/AnalyticsContext", () => ({
  useAnalytics: () => ({ trackEvent: mockTrackEvent }),
  useAnalyticsContext: () => ({ screen: null, screenKey: "" }),
}));
const mockOpenExternalUrl = jest.fn();
jest.mock("@/utils/openExternalUrl", () => ({
  openExternalUrl: (url: string) => mockOpenExternalUrl(url),
}));
jest.mock("expo-router", () => ({ useIsFocused: () => true }));

import { PLAY_STORE_URL } from "@shared/app-install/appInstall.constants";
import { render, screen, userEvent } from "@testing-library/react-native";

import { AppInstallNotice } from "./AppInstallNotice";

const INSTALL = { name: "앱 설치" };
const DISMISS = { name: "닫기" };
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const originalUserAgent = globalThis.navigator.userAgent;
const setUserAgent = (userAgent: string) =>
  Object.defineProperty(globalThis.navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });

const entries = new Map<string, string>();

const clicked = (label: string) => ({
  event_name: "component_clicked",
  custom_data: expect.objectContaining({ label }),
});

beforeEach(() => {
  entries.clear();
  mockPlatform.isWeb = true;
  mockGetStoreUrl.mockReturnValue(PLAY_STORE_URL);
  mockTrackEvent.mockClear();
  mockOpenExternalUrl.mockClear();
  setUserAgent(ANDROID_CHROME);
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
    },
    configurable: true,
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
});

afterAll(() => setUserAgent(originalUserAgent));

describe("AppInstallNotice", () => {
  test("Android 웹에서 두 줄 안내 문구를 보여 준다", async () => {
    await render(<AppInstallNotice />);

    expect(screen.getByText("앱 설치하고 푸시 알림 받기")).toBeOnTheScreen();
    expect(
      // 기본 normalizer 는 줄바꿈 없는 공백을 일반 공백으로 바꿔 구분하지 못한다.
      screen.getByText(
        "앱에서는 리마인드를 푸시\u00A0알림으로도 받을 수 있어요",
        { normalizer: (text) => text },
      ),
    ).toBeOnTheScreen();
  });

  test.each([
    ["네이티브 앱", () => (mockPlatform.isWeb = false)],
    ["iPhone", () => setUserAgent(IPHONE_SAFARI)],
    ["데스크톱", () => setUserAgent(MAC_CHROME)],
    ["스토어 주소가 없는 경우", () => mockGetStoreUrl.mockReturnValue(null)],
  ])("%s 에서는 그리지 않는다", async (_name, arrange) => {
    arrange();
    await render(<AppInstallNotice />);

    expect(screen.queryByRole("button", INSTALL)).toBeNull();
  });

  test("[앱 설치]는 Google Play 를 바로 열고 클릭을 집계한다", async () => {
    await render(<AppInstallNotice />);

    await userEvent.setup().press(screen.getByRole("button", INSTALL));

    expect(mockOpenExternalUrl).toHaveBeenCalledWith(PLAY_STORE_URL);
    expect(mockTrackEvent).toHaveBeenCalledWith(
      clicked("app_install.open_store"),
    );
  });

  test("닫으면 별도 키로 기록하고 다시 열어도 나오지 않는다", async () => {
    const { unmount } = await render(<AppInstallNotice />);
    await userEvent.setup().press(screen.getByRole("button", DISMISS));

    expect(screen.queryByRole("button", INSTALL)).toBeNull();
    expect(mockTrackEvent).toHaveBeenCalledWith(clicked("app_install.dismiss"));
    expect([...entries]).toEqual([["promise9_app_install_dismissed", "true"]]);

    await unmount();
    await render(<AppInstallNotice />);
    expect(screen.queryByRole("button", INSTALL)).toBeNull();
  });

  test("확장 프로그램 안내를 닫은 기록과는 무관하다", async () => {
    entries.set("promise9_extension_install_dismissed", "true");
    await render(<AppInstallNotice />);

    expect(screen.getByRole("button", INSTALL)).toBeOnTheScreen();
  });
});
