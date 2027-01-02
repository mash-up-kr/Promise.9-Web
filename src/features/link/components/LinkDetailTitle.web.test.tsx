/** @jest-environment jsdom */
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TextInput } from "react-native";

// jest-expo 는 nativewind 의 네이티브 런타임을 고르는데, 그쪽이 부르는 PlatformColor 가 react-native-web 에는 없다.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  PlatformColor: () => null,
}));
// 아이콘은 이 테스트가 보는 동작과 무관하고, jsdom 에서는 lucide 의 ESM 빌드가 해석돼 변환되지 않는다.
jest.mock("@promise9/ui/icon/Icon", () => ({ Icon: () => null }));
jest.mock("lucide-react-native", () => ({}));

import { LinkDetailTitle } from "./LinkDetailTitle";

const TITLE = "신입 디자이너가 알아야 할 실험 설계 팁";
const onCancel = jest.fn();

// 화면이 하는 것처럼 끝내면 읽기 상태로 돌아간다.
function Title() {
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);
  return (
    <LinkDetailTitle
      title={TITLE}
      draft={draft}
      placeholder={TITLE}
      inputRef={inputRef}
      onStart={() => setDraft(TITLE)}
      onChangeDraft={setDraft}
      onFinish={() => setDraft(null)}
      onCancel={() => {
        onCancel();
        setDraft(null);
      }}
    />
  );
}

let host: HTMLDivElement;
let root: Root;

const heading = () => host.querySelector<HTMLElement>('[role="heading"], h1');
const editButton = () =>
  host.querySelector<HTMLElement>('[aria-label="제목 수정"]');
const textarea = () => host.querySelector("textarea");
const pressKey = async (key: string) => {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
  });
  await act(async () => textarea()?.dispatchEvent(event));
  return event;
};

beforeEach(async () => {
  onCancel.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<Title />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});

test("제목은 1단계 heading 이고 Tab 으로 멈추지 않는다", () => {
  expect(heading()?.textContent).toBe(TITLE);
  expect(heading()?.getAttribute("aria-level") ?? heading()?.tagName).toMatch(
    /^(1|H1)$/,
  );
  expect(heading()?.closest('[tabindex="0"]')).toBeNull();
  expect(heading()?.closest('[role="button"]')).toBeNull();
});

test("제목 옆 '제목 수정' 버튼은 heading 밖에 있고 Tab 으로 닿는다", () => {
  expect(editButton()?.getAttribute("role")).toBe("button");
  expect(editButton()?.tabIndex).toBe(0);
  expect(heading()?.contains(editButton())).toBe(false);
});

test("제목을 누르면 수정에 들어가 입력칸으로 포커스가 간다", async () => {
  await act(async () => heading()?.click());

  expect(textarea()?.value).toBe(TITLE);
  expect(document.activeElement).toBe(textarea());
});

// textarea 는 기본 2줄이라 한 줄 제목 아래가 비어 보인다 — 높이는 내용에 맞춰 늘린다(useWebTextareaAutoHeight).
test("입력칸은 한 줄 높이에서 시작한다", async () => {
  await act(async () => heading()?.click());
  expect(textarea()?.rows).toBe(1);
});

// 브라우저는 포커스를 받은 textarea 의 커서를 맨 앞에 둔다(jsdom 은 값의 끝에 둬서, 앞에 있던 상황을 만들어 본다).
test("수정에 들어가면 커서를 제목 맨 끝에 둔다", async () => {
  const setSelectionRange = jest.spyOn(
    HTMLTextAreaElement.prototype,
    "setSelectionRange",
  );
  await act(async () => heading()?.click());

  expect(setSelectionRange).toHaveBeenCalledWith(TITLE.length, TITLE.length);
});

test("글자를 선택하는 중에는 제목을 눌러도 수정에 들어가지 않는다", async () => {
  jest
    .spyOn(window, "getSelection")
    .mockReturnValue({ isCollapsed: false } as Selection);
  await act(async () => heading()?.click());

  expect(textarea()).toBeNull();
});

// react-native-web 은 submitBehavior 를 읽지 않아 여러 줄 입력의 Enter 가 줄바꿈이 된다.
test("Enter 를 누르면 줄바꿈 대신 수정을 끝내고 포커스를 '제목 수정' 버튼으로 돌려보낸다", async () => {
  await act(async () => editButton()?.click());
  const enter = await pressKey("Enter");

  expect(enter.defaultPrevented).toBe(true);
  expect(textarea()).toBeNull();
  expect(document.activeElement).toBe(editButton());
});

test("Esc 를 누르면 취소를 알리고 포커스를 '제목 수정' 버튼으로 돌려보낸다", async () => {
  await act(async () => editButton()?.click());
  await pressKey("Escape");

  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(editButton());
});

test("다른 곳으로 포커스를 옮겨 끝내면 그 포커스를 뺏지 않는다", async () => {
  const other = document.createElement("button");
  document.body.append(other);
  await act(async () => editButton()?.click());
  await act(async () => other.focus());

  expect(textarea()).toBeNull();
  expect(document.activeElement).toBe(other);
  other.remove();
});
