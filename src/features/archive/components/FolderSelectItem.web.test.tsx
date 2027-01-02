/** @jest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

// jest-expo 는 nativewind 의 네이티브 런타임을 고르는데, 그쪽이 부르는 PlatformColor 가 react-native-web 에는 없다.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  PlatformColor: () => null,
}));
jest.mock("./FolderToneIcon", () => ({
  FolderToneIcon: () => null,
}));

import { FolderSelectItem } from "./FolderSelectItem";

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(async () => root.unmount()));

// react-native-web 은 accessibilityState 를 내보내지 않는다(#317).
test.each([
  true,
  false,
])("선택 여부(%s)를 aria-checked 로 알린다", async (isSelected) => {
  await act(async () =>
    root.render(
      <FolderSelectItem
        name="디자인"
        isSelected={isSelected}
        onPress={jest.fn()}
      />,
    ),
  );

  expect(
    host.querySelector('[role="radio"]')?.getAttribute("aria-checked"),
  ).toBe(String(isSelected));
});
