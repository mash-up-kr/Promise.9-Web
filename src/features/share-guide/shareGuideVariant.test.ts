let mockIsIOS = true;
let mockManufacturer: string | null = null;
jest.mock("@/constants/platform.constants", () => ({
  get isIOS() {
    return mockIsIOS;
  },
}));
jest.mock("expo-device", () => ({
  get manufacturer() {
    return mockManufacturer;
  },
}));

import { getShareGuideVariant } from "./shareGuideVariant";

test("iOS 는 제조사와 무관하게 ios", () => {
  mockIsIOS = true;
  mockManufacturer = "Apple";

  expect(getShareGuideVariant()).toBe("ios");
});

test.each([
  ["samsung", "samsung"],
  ["Samsung", "samsung"],
  ["Google", "android"],
  [null, "android"],
] as const)("Android 제조사 %s → %s", (manufacturer, expected) => {
  mockIsIOS = false;
  mockManufacturer = manufacturer;

  expect(getShareGuideVariant()).toBe(expected);
});
