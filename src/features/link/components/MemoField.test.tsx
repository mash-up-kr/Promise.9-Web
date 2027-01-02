// 웹에서는 시트 안에서도 일반 입력을 쓰므로 플랫폼 판별을 갈아끼운다.
const mockPlatform = { isWeb: false };
jest.mock("@/constants/platform.constants", () => ({
  isShareExtension: jest.requireActual("@/constants/platform.constants")
    .isShareExtension,
  get isWeb() {
    return mockPlatform.isWeb;
  },
  isIOS: true,
  isAndroid: false,
  isServer: false,
}));

import BottomSheet from "@gorhom/bottom-sheet";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { createRef } from "react";
import type { TextInput } from "react-native";

import { MemoField, SheetTextInput } from "./MemoField";

const PLACEHOLDER = "저장한 이유나 기억하고 싶은 점을 적어보세요";

describe("MemoField", () => {
  test("'메모' 섹션 타이틀을 렌더한다", async () => {
    await render(<MemoField memo="" onChangeMemo={jest.fn()} />);
    expect(screen.getByText("메모")).toBeOnTheScreen();
  });

  test("memo 가 빈 문자열이면 placeholder 문구가 보인다", async () => {
    await render(<MemoField memo="" onChangeMemo={jest.fn()} />);
    expect(screen.getByPlaceholderText(PLACEHOLDER)).toBeOnTheScreen();
  });

  test("memo 에 값이 있으면 해당 값이 입력 필드에 렌더된다", async () => {
    await render(<MemoField memo="저장한 이유" onChangeMemo={jest.fn()} />);
    expect(screen.getByDisplayValue("저장한 이유")).toBeOnTheScreen();
  });

  test("입력하면 onChangeMemo 가 새 값으로 호출된다", async () => {
    const onChangeMemo = jest.fn();
    await render(<MemoField memo="" onChangeMemo={onChangeMemo} />);
    fireEvent.changeText(screen.getByPlaceholderText(PLACEHOLDER), "메모 내용");
    expect(onChangeMemo).toHaveBeenCalledWith("메모 내용");
  });

  test("개행이 포함된 값을 입력하면 onChangeMemo 에 개행이 그대로 포함돼 호출된다", async () => {
    const onChangeMemo = jest.fn();
    await render(<MemoField memo="" onChangeMemo={onChangeMemo} />);
    fireEvent.changeText(
      screen.getByPlaceholderText(PLACEHOLDER),
      "첫 줄\n둘째 줄",
    );
    expect(onChangeMemo).toHaveBeenCalledWith("첫 줄\n둘째 줄");
  });

  test("memo 가 비어 있어도 글자 수 카운터를 '0/300' 으로 항상 노출한다", async () => {
    await render(<MemoField memo="" onChangeMemo={jest.fn()} />);
    expect(screen.getByText("0/300")).toBeOnTheScreen();
  });

  test("memo 에 값이 있으면 '글자수/300' 카운터를 노출한다", async () => {
    await render(<MemoField memo="가나다" onChangeMemo={jest.fn()} />);
    expect(screen.getByText("3/300")).toBeOnTheScreen();
  });

  test("입력 필드에 300자 제한(maxLength)이 걸려 있다", async () => {
    await render(<MemoField memo="" onChangeMemo={jest.fn()} />);
    expect(screen.getByPlaceholderText(PLACEHOLDER).props.maxLength).toBe(300);
  });
});

describe("공유 익스텐션 플래그", () => {
  afterEach(() => {
    globalThis.__promise9ShareExtension = undefined;
  });

  test("익스텐션에서는 allowFontScaling 을 끈다", async () => {
    globalThis.__promise9ShareExtension = true;
    await render(<MemoField memo="" onChangeMemo={jest.fn()} />);
    expect(
      screen.getByPlaceholderText(PLACEHOLDER).props.allowFontScaling,
    ).toBe(false);
  });

  test("앱에서는 기본값을 건드리지 않는다", async () => {
    await render(<MemoField memo="" onChangeMemo={jest.fn()} />);
    expect(
      screen.getByPlaceholderText(PLACEHOLDER).props.allowFontScaling,
    ).toBeUndefined();
  });
});

describe("바텀시트 안팎의 입력 컴포넌트", () => {
  // gorhom 은 BottomSheetTextInput 이 포커스를 알려줘야 키보드에 맞춰 시트를 올린다 —
  // 시트 안에서만 그 입력을 쓰고, 상세 화면처럼 시트 밖에서는 일반 TextInput 을 유지한다.
  test("시트 안에서는 BottomSheetTextInput 을 쓴다", async () => {
    await render(
      <BottomSheet onChange={jest.fn()}>
        <MemoField memo="" onChangeMemo={jest.fn()} />
      </BottomSheet>,
    );
    expect(screen.getByPlaceholderText(PLACEHOLDER).props.nativeID).toBe(
      "bottom-sheet-text-input",
    );
  });

  test("시트 밖에서는 일반 TextInput 을 쓴다", async () => {
    await render(<MemoField memo="" onChangeMemo={jest.fn()} />);
    expect(
      screen.getByPlaceholderText(PLACEHOLDER).props.nativeID,
    ).toBeUndefined();
  });
});

describe("SheetTextInput", () => {
  afterEach(() => {
    mockPlatform.isWeb = false;
  });

  // gorhom 입력은 키보드 높이를 따라가려고 네이티브 핸들을 찾는데, 웹에는 둘 다 없어 경고만 남긴다.
  test("웹에서는 gorhom 입력을 쓰지 않고 ref 는 그대로 넘긴다", async () => {
    mockPlatform.isWeb = true;
    const ref = createRef<TextInput>();
    await render(<SheetTextInput ref={ref} placeholder={PLACEHOLDER} />);
    expect(
      screen.getByPlaceholderText(PLACEHOLDER).props.nativeID,
    ).toBeUndefined();
    expect(ref.current).not.toBeNull();
  });

  // gorhom 의 ref 타입(TextInput | undefined)을 RN TextInput 계약으로 감싼다 — 실제 입력까지 ref 가 닿아야 한다.
  test("객체 ref 에 실제 입력을 넘긴다", async () => {
    const ref = createRef<TextInput>();
    await render(<SheetTextInput ref={ref} placeholder={PLACEHOLDER} />);
    expect(ref.current).not.toBeNull();
  });

  test("콜백 ref 에도 실제 입력을 넘긴다", async () => {
    const ref = jest.fn();
    await render(<SheetTextInput ref={ref} placeholder={PLACEHOLDER} />);
    expect(ref).toHaveBeenCalledWith(expect.anything());
  });
});
