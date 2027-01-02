/** @jest-environment jsdom */
import type { Link } from "@shared/types/link.types";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

// jest-expo 는 nativewind 의 네이티브 런타임을 고르는데, 그쪽이 부르는 PlatformColor 가 react-native-web 에는 없다.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  PlatformColor: () => null,
}));
jest.mock("@/components/ui/image/Image", () => ({ Image: () => null }));
jest.mock("lucide-react-native", () => ({ Check: () => null }));

import { LinkTile } from "./LinkTile";

const link: Link = {
  linkId: 1,
  title: "옵시디언 스킬",
  source: "example.com",
  representativeTag: null,
  thumbnailUrl: null,
  savedAt: "2027-01-01T00:00:00.000Z",
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(async () => root.unmount()));

// ARIA 는 button 역할에 aria-selected 를 허용하지 않는다(#312).
test.each([
  [true, "true"],
  [false, "false"],
  [undefined, null],
])("isSelected=%s 면 버튼의 aria-pressed 는 %s 다", async (isSelected, pressed) => {
  await act(async () =>
    root.render(<LinkTile link={link} isSelected={isSelected} />),
  );
  const button = host.querySelector('[role="button"]');

  expect(button?.getAttribute("aria-pressed")).toBe(pressed);
  expect(button?.hasAttribute("aria-selected")).toBe(false);
});
