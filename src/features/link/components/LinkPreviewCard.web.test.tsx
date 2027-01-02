/** @jest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";

// jest-expo 는 nativewind 의 네이티브 런타임을 고르는데, 그쪽이 부르는 PlatformColor 가 react-native-web 에는 없다.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  PlatformColor: () => null,
}));
jest.mock("@shared/api", () => ({ apiClient: { get: jest.fn() } }));
// 아이콘은 이 테스트가 보는 동작과 무관하고, jsdom 에서는 lucide 의 ESM 빌드가 해석돼 변환되지 않는다.
jest.mock("@promise9/ui/icon/Icon", () => ({ Icon: () => null }));
jest.mock("lucide-react-native", () => ({}));

import { LinkPreviewCard } from "./LinkPreviewCard";

// jsdom 에서는 Expo 네이티브 fetch 의 지연 초기화를 쓰지 않는다(withTracking.web.test 와 같다).
Object.defineProperty(globalThis, "fetch", {
  value: jest.fn(),
  configurable: true,
  writable: true,
});

// 앱 전용 링크는 미리보기를 요청하지 않아 네트워크 없이 수정 상태로 들어갈 수 있다.
const URL = "nmap://place?id=1";

function EditableCard() {
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  return (
    <LinkPreviewCard
      url={URL}
      customTitle={customTitle}
      onChangeCustomTitle={setCustomTitle}
    />
  );
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

// react-native-web 은 submitBehavior 를 읽지 않아 여러 줄 입력의 Enter 가 줄바꿈이 된다.
test("웹에서 Enter 를 누르면 줄바꿈 대신 제목 수정을 끝낸다", async () => {
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <EditableCard />
      </QueryClientProvider>,
    );
  });
  const pencil = host.querySelector<HTMLElement>('[aria-label="제목 수정"]');
  await act(async () => pencil?.click());
  const textarea = host.querySelector("textarea");
  expect(textarea).not.toBeNull();

  const enter = new KeyboardEvent("keydown", {
    key: "Enter",
    bubbles: true,
    cancelable: true,
  });
  await act(async () => textarea?.dispatchEvent(enter));

  expect(enter.defaultPrevented).toBe(true);
  expect(host.querySelector("textarea")).toBeNull();
});
