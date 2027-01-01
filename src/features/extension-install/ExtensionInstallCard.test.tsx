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
jest.mock("@/constants/platform.constants", () => ({ isWeb: true }));
const mockShowSnackbar = jest.fn();
jest.mock("@/components/ui/snackbar/SnackbarProvider", () => ({
  useSnackbar: () => ({ show: mockShowSnackbar }),
}));

import { focusManager } from "@tanstack/react-query";
import { act, render, screen, userEvent } from "@testing-library/react-native";

import { ExtensionInstallCard } from "./ExtensionInstallCard";
import { EXTENSION_STORE_URL } from "./extensionInstall";

const INSTALL = { name: "확장 프로그램 설치" };
const DISMISS = { name: "닫기" };
const INSTALLED_MESSAGE =
  "확장 프로그램을 설치했어요. 툴바의 퍼즐 아이콘을 눌러 링띵동을 열어 보세요.";

const createStorage = () => {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: jest.fn((key: string) => entries.get(key) ?? null),
    setItem: jest.fn((key: string, value: string) => {
      entries.set(key, value);
    }),
    removeItem: jest.fn((key: string) => {
      entries.delete(key);
    }),
  };
};
const mockLocalStorage = createStorage();
const mockSessionStorage = createStorage();

const returnFromStore = async (canInstall: boolean) => {
  mockCanInstall.mockReturnValue(canInstall);
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
};

const clicked = (label: string) => ({
  event_name: "component_clicked",
  custom_data: expect.objectContaining({ label }),
});

beforeEach(() => {
  mockLocalStorage.entries.clear();
  mockSessionStorage.entries.clear();
  mockCanInstall.mockReturnValue(true);
  mockOpenExternalUrl.mockClear();
  mockTrackEvent.mockClear();
  mockShowSnackbar.mockClear();
  Object.defineProperty(globalThis, "localStorage", {
    value: mockLocalStorage,
    configurable: true,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    value: mockSessionStorage,
    configurable: true,
  });
});

afterEach(() => {
  focusManager.setFocused(undefined);
  Reflect.deleteProperty(globalThis, "localStorage");
  Reflect.deleteProperty(globalThis, "sessionStorage");
});

describe("ExtensionInstallCard", () => {
  test("두 줄 안내 문구를 보여 준다", async () => {
    await render(<ExtensionInstallCard />);

    expect(
      screen.getByText("보고 있는 페이지를 바로 저장해 보세요"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Chrome 확장 프로그램으로 링크 복사 없이 쉽게 저장할 수 있어요",
      ),
    ).toBeOnTheScreen();
  });

  test("설치 버튼은 웹 스토어를 열고 클릭을 집계한다", async () => {
    await render(<ExtensionInstallCard />);

    await userEvent.setup().press(screen.getByRole("button", INSTALL));

    expect(mockOpenExternalUrl).toHaveBeenCalledWith(EXTENSION_STORE_URL);
    expect(mockTrackEvent).toHaveBeenCalledWith(
      clicked("extension_install.open_store"),
    );
  });

  test("설치할 수 없는 환경이면 그리지 않는다", async () => {
    mockCanInstall.mockReturnValue(false);
    await render(<ExtensionInstallCard />);

    expect(screen.queryByRole("button", INSTALL)).toBeNull();
  });

  test("닫으면 사라지고 다시 열어도 나오지 않는다", async () => {
    const { unmount } = await render(<ExtensionInstallCard />);
    await userEvent.setup().press(screen.getByRole("button", DISMISS));

    expect(screen.queryByRole("button", INSTALL)).toBeNull();
    expect(mockTrackEvent).toHaveBeenCalledWith(
      clicked("extension_install.dismiss"),
    );

    await unmount();
    await render(<ExtensionInstallCard />);
    expect(screen.queryByRole("button", INSTALL)).toBeNull();
  });

  test("저장하지 못해도 지금 화면에서는 닫힌다", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockLocalStorage.setItem.mockImplementationOnce(() => {
      throw new Error("QuotaExceededError");
    });
    await render(<ExtensionInstallCard />);

    await userEvent.setup().press(screen.getByRole("button", DISMISS));

    expect(screen.queryByRole("button", INSTALL)).toBeNull();
  });

  test("설치 버튼으로 설치하고 돌아오면 안내가 사라지고 여는 방법을 한 번 알린다", async () => {
    await render(<ExtensionInstallCard />);
    await userEvent.setup().press(screen.getByRole("button", INSTALL));

    await returnFromStore(true);
    expect(mockShowSnackbar).not.toHaveBeenCalled();

    await returnFromStore(false);
    expect(screen.queryByRole("button", INSTALL)).toBeNull();
    expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ message: INSTALLED_MESSAGE, duration: 4000 }),
    );

    await returnFromStore(false);
    expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
  });

  test("설치 버튼을 거치지 않고 설치했으면 알리지 않는다", async () => {
    await render(<ExtensionInstallCard />);

    await returnFromStore(false);

    expect(screen.queryByRole("button", INSTALL)).toBeNull();
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });
});
