const mockCanInstall = jest.fn(() => true);
jest.mock("./extensionInstall", () => ({
  ...jest.requireActual("./extensionInstall"),
  canInstallExtension: () => mockCanInstall(),
}));
jest.mock("@/features/auth/extensionHandoff", () => ({
  canConnectExtension: () => false,
}));
const mockOpenExternalUrl = jest.fn();
jest.mock("@/utils/openExternalUrl", () => ({
  openExternalUrl: (url: string) => mockOpenExternalUrl(url),
}));
const mockTrackEvent = jest.fn((_input: unknown) => true);
jest.mock("@/components/analytics/AnalyticsContext", () => ({
  useAnalytics: () => ({ trackEvent: mockTrackEvent }),
  useAnalyticsContext: () => ({ screen: null, screenKey: "" }),
}));
jest.mock("expo-router", () => ({ useIsFocused: () => true }));

import { focusManager } from "@tanstack/react-query";
import { act, render, screen, userEvent } from "@testing-library/react-native";

import { ExtensionInstallCard } from "./ExtensionInstallCard";
import { EXTENSION_STORE_URL } from "./extensionInstall";

const INSTALL = { name: "확장 프로그램 설치" };
const DISMISS = { name: "확장 프로그램 안내 닫기" };

const storage = new Map<string, string>();
const mockLocalStorage = {
  getItem: jest.fn((key: string) => storage.get(key) ?? null),
  setItem: jest.fn((key: string, value: string) => {
    storage.set(key, value);
  }),
};

const clicked = (label: string) => ({
  event_name: "component_clicked",
  custom_data: expect.objectContaining({ label }),
});

beforeEach(() => {
  storage.clear();
  mockCanInstall.mockReturnValue(true);
  mockOpenExternalUrl.mockClear();
  mockTrackEvent.mockClear();
  Object.defineProperty(globalThis, "localStorage", {
    value: mockLocalStorage,
    configurable: true,
  });
});

afterEach(() => {
  focusManager.setFocused(undefined);
  Reflect.deleteProperty(globalThis, "localStorage");
});

describe("ExtensionInstallCard", () => {
  test("설치 버튼은 웹 스토어를 열고 클릭을 집계한다", async () => {
    await render(<ExtensionInstallCard />);

    await userEvent.setup().press(screen.getByRole("link", INSTALL));

    expect(mockOpenExternalUrl).toHaveBeenCalledWith(EXTENSION_STORE_URL);
    expect(mockTrackEvent).toHaveBeenCalledWith(
      clicked("extension_install.open_store"),
    );
  });

  test("설치할 수 없는 환경이면 그리지 않는다", async () => {
    mockCanInstall.mockReturnValue(false);
    await render(<ExtensionInstallCard />);

    expect(screen.queryByRole("link", INSTALL)).toBeNull();
  });

  test("닫으면 사라지고 다시 열어도 나오지 않는다", async () => {
    const { unmount } = await render(<ExtensionInstallCard />);
    await userEvent.setup().press(screen.getByRole("button", DISMISS));

    expect(screen.queryByRole("link", INSTALL)).toBeNull();
    expect(mockTrackEvent).toHaveBeenCalledWith(
      clicked("extension_install.dismiss"),
    );

    await unmount();
    await render(<ExtensionInstallCard />);
    expect(screen.queryByRole("link", INSTALL)).toBeNull();
  });

  test("저장하지 못해도 지금 화면에서는 닫힌다", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockLocalStorage.setItem.mockImplementationOnce(() => {
      throw new Error("QuotaExceededError");
    });
    await render(<ExtensionInstallCard />);

    await userEvent.setup().press(screen.getByRole("button", DISMISS));

    expect(screen.queryByRole("link", INSTALL)).toBeNull();
  });

  test("스토어에서 설치하고 돌아오면 사라진다", async () => {
    await render(<ExtensionInstallCard />);
    expect(screen.getByRole("link", INSTALL)).toBeOnTheScreen();

    mockCanInstall.mockReturnValue(false);
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    expect(screen.queryByRole("link", INSTALL)).toBeNull();
  });
});
