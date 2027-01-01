/** @jest-environment jsdom */
import type { ClientOptions } from "@shared/analytics/analytics.client";
import { AnalyticsClient } from "@shared/analytics/analytics.client";
import type { ScreenTracking } from "@shared/analytics/analytics.screen";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { AnalyticsContext } from "@/components/analytics/AnalyticsContext";
import { useScreenTracking } from "@/hooks/useScreenTracking";

import { ExtensionInstallCard } from "./ExtensionInstallCard";

jest.mock("expo-router", () => ({ useIsFocused: () => true }));
jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@/hooks/useTrackImpression", () =>
  jest.requireActual("@/hooks/useTrackImpression.web"),
);
// 아이콘은 nativewind 네이티브 빌드를 끌어와 웹 해석에서 깨진다 — 노출 측정과 무관해 비운다.
jest.mock("lucide-react-native", () => ({}));
jest.mock("@promise9/ui/icon/Icon", () => ({ Icon: () => null }));
jest.mock("@/constants/platform.constants", () => ({ isWeb: true }));
jest.mock("./extensionInstall", () => ({
  ...jest.requireActual("./extensionInstall"),
  canInstallExtension: () => true,
}));
jest.mock("@/features/auth/extensionHandoff", () => ({
  canConnectExtension: () => false,
}));
jest.mock("@/components/ui/snackbar/SnackbarProvider", () => ({
  useSnackbar: () => ({ show: jest.fn() }),
}));

globalThis.TextEncoder =
  jest.requireActual<Pick<typeof globalThis, "TextEncoder">>(
    "node:util",
  ).TextEncoder;
Object.defineProperty(globalThis, "fetch", {
  value: jest.fn(),
  configurable: true,
  writable: true,
});

test("웹에서 설치·닫기 두 라벨의 노출을 각각 기록한다", async () => {
  jest.useFakeTimers();
  const visibility = jest
    .spyOn(document, "visibilityState", "get")
    .mockReturnValue("visible");
  const observed = new Set<Element>();
  let notify: IntersectionObserverCallback = () => {};
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    value: class {
      constructor(callback: IntersectionObserverCallback) {
        notify = callback;
      }
      observe(element: Element) {
        observed.add(element);
      }
      unobserve(element: Element) {
        observed.delete(element);
      }
      disconnect() {
        observed.clear();
      }
    },
  });
  const analyticsOptions: ClientOptions = {
    source: "web",
    environment: "development",
    newId: () => "id",
    send: async () => {},
  };
  const client = new AnalyticsClient(analyticsOptions);
  client.initialize("anon", analyticsOptions.newId());
  const hook = await mountScreen(client, analyticsOptions.newId);
  await act(() => hook.screen.view("home", "/"));
  const trackEvent = jest.spyOn(client, "trackEvent");
  const runtime = {
    client,
    ready: Promise.resolve(),
    identify: () => false,
    suspendIdentity: () => {},
    setUtm: () => {},
    capture: () => {},
    pendingTouch: null,
    acknowledgeTouch: () => {},
    subscribeTouch: () => () => {},
    setCollecting: () => {},
    subscribeCollecting: () => () => {},
  };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <AnalyticsContext
          value={{
            runtime,
            screen: hook.screen,
            screenKey: hook.screen.screenViewId ?? "",
          }}
        >
          <ExtensionInstallCard />
        </AnalyticsContext>,
      ),
    );
    await act(async () => {
      notify(
        [...observed].map(
          (element) =>
            ({
              target: element,
              intersectionRatio: 1,
              isIntersecting: true,
              time: performance.now(),
            }) as IntersectionObserverEntry,
        ),
        {} as IntersectionObserver,
      );
      jest.advanceTimersByTime(1000);
    });

    const labels = trackEvent.mock.calls
      .map(([event]) => event)
      .filter((event) => event.event_name === "component_impression")
      .map((event) => event.custom_data?.label);
    expect(labels.sort()).toEqual([
      "extension_install.dismiss",
      "extension_install.open_store",
    ]);
  } finally {
    await act(async () => root.unmount());
    await hook.unmount();
    client.dispose();
    host.remove();
    visibility.mockRestore();
    Reflect.deleteProperty(globalThis, "IntersectionObserver");
    jest.useRealTimers();
  }
});

async function mountScreen(client: AnalyticsClient, newId: () => string) {
  const root = createRoot(document.createElement("div"));
  let screen: ScreenTracking | null = null;
  function Harness() {
    screen = useScreenTracking(client, newId);
    return null;
  }
  await act(async () => root.render(<Harness />));
  if (!screen) throw new Error("screen hook not mounted");
  return {
    screen: screen as ScreenTracking,
    unmount: () => act(async () => root.unmount()),
  };
}
