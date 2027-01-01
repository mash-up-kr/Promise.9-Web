/** @jest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

// jest-expo 는 nativewind 의 네이티브 런타임을 고르는데, 그쪽이 부르는 PlatformColor 가 react-native-web 에는 없다.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  PlatformColor: () => null,
}));

import { UrlInput } from "./UrlInput.web";

let host: HTMLDivElement;
let root: Root;

// jsdom 은 레이아웃을 계산하지 않아 넘침을 직접 정한다.
function mockWidths(scrollWidth: number, clientWidth: number) {
  jest
    .spyOn(HTMLElement.prototype, "scrollWidth", "get")
    .mockReturnValue(scrollWidth);
  jest
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockReturnValue(clientWidth);
}

async function renderUrlInput() {
  await act(async () => {
    root.render(<UrlInput value="https://www.bucketplace.com/post/2025-11" />);
  });
  const input = host.querySelector("input");
  if (!input) throw new Error("입력칸이 렌더되지 않았다");
  return input;
}

const isFaded = (input: HTMLInputElement) =>
  input.style.maskImage?.includes("48px") ?? false;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});

test("주소가 칸보다 길 때만 오른쪽 끝을 흐린다", async () => {
  mockWidths(300, 200);
  expect(isFaded(await renderUrlInput())).toBe(true);
});

test("주소가 칸에 다 들어가면 흐리지 않는다", async () => {
  mockWidths(200, 200);
  expect(isFaded(await renderUrlInput())).toBe(false);
});

test("포커스 중에는 흐림을 끄고, 벗어나면 다시 켠다", async () => {
  mockWidths(300, 200);
  const input = await renderUrlInput();

  await act(async () => input.focus());
  expect(isFaded(input)).toBe(false);

  await act(async () => input.blur());
  expect(isFaded(input)).toBe(true);
});
