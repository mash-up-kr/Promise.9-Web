const mockPlatform = { isWeb: false };
jest.mock("@/constants/platform.constants", () => ({
  get isWeb() {
    return mockPlatform.isWeb;
  },
}));

import { Linking } from "react-native";

import { openUrlInPlace } from "./openUrlInPlace";

describe("openUrlInPlace", () => {
  const originalLocation = globalThis.location;

  afterEach(() => {
    mockPlatform.isWeb = false;
    Object.defineProperty(globalThis, "location", {
      value: originalLocation,
      configurable: true,
    });
  });

  test("웹은 새 탭 없이 지금 창에서 연다", () => {
    mockPlatform.isWeb = true;
    const location = { href: "https://link-ding-dong.com/shared/abc" };
    Object.defineProperty(globalThis, "location", {
      value: location,
      configurable: true,
    });
    const openURL = jest.spyOn(Linking, "openURL");

    openUrlInPlace("promise9web://shared/abc");

    expect(location.href).toBe("promise9web://shared/abc");
    expect(openURL).not.toHaveBeenCalled();
  });

  test("앱은 OS 에 연다", () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);

    openUrlInPlace("promise9web://shared/abc");

    expect(openURL).toHaveBeenCalledWith("promise9web://shared/abc");
  });
});
