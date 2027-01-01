import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text, TextInput, type TextInputProps } from "react-native";

import {
  Input,
  InputField,
  InputSlot,
  inputFieldStyles,
  inputStyles,
} from "./Input";

describe("Input", () => {
  test("슬롯과 필드를 함께 렌더한다", async () => {
    await render(
      <Input variant="pill">
        <InputSlot>
          <Text>아이콘</Text>
        </InputSlot>
        <InputField placeholder="입력" />
      </Input>,
    );
    expect(screen.getByText("아이콘")).toBeOnTheScreen();
    expect(screen.getByPlaceholderText("입력")).toBeOnTheScreen();
  });

  test("InputField 는 입력 값을 onChangeText 로 전달한다", async () => {
    const onChangeText = jest.fn();
    await render(
      <Input variant="pill">
        <InputField placeholder="입력" onChangeText={onChangeText} />
      </Input>,
    );
    fireEvent.changeText(screen.getByPlaceholderText("입력"), "값");
    expect(onChangeText).toHaveBeenCalledWith("값");
  });

  test("InputField 커서는 디자인 스펙(흰색)을 따른다", async () => {
    await render(
      <Input variant="pill">
        <InputField placeholder="입력" />
      </Input>,
    );
    const field = screen.getByPlaceholderText("입력");
    expect(field.props.cursorColor).toBe("#ffffff");
    expect(field.props.selectionColor).toBe("#ffffff");
  });

  test("pill(Search) placeholder 는 gray-400(text-assistive)", async () => {
    await render(
      <Input variant="pill">
        <InputField placeholder="입력" />
      </Input>,
    );
    expect(screen.getByPlaceholderText("입력").props.placeholderTextColor).toBe(
      "#65656b",
    );
  });

  test("field(Default) placeholder 는 white-30", async () => {
    await render(
      <Input variant="field">
        <InputField placeholder="폴더" />
      </Input>,
    );
    expect(screen.getByPlaceholderText("폴더").props.placeholderTextColor).toBe(
      "#ffffff4d",
    );
  });

  test("InputSlot 은 onPress 를 지원한다", async () => {
    const onPress = jest.fn();
    await render(
      <Input variant="pill">
        <InputSlot onPress={onPress} accessibilityLabel="지우기">
          <Text>X</Text>
        </InputSlot>
        <InputField placeholder="입력" />
      </Input>,
    );
    fireEvent.press(screen.getByLabelText("지우기"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("Input variant", () => {
  test("pill(Search) 변형은 완전 둥근 pill · gray-800 배경이다", () => {
    const cls = inputStyles({ variant: "pill" });
    expect(cls).toContain("rounded-full");
    expect(cls).toContain("h-10");
    expect(cls).toContain("bg-gray-800");
    expect(cls).not.toContain("bg-old-background-input");
  });

  test("field(Default) 변형은 radius 20 · white-10 배경이다", () => {
    const cls = inputStyles({ variant: "field" });
    expect(cls).toContain("rounded-[20px]");
    expect(cls).toContain("bg-opacity-white-10");
    expect(cls).not.toContain("rounded-full");
  });
});

describe("InputField 타입별 폰트 스펙", () => {
  test("field(Default) 는 Pretendard Regular 14(body-2-reading)", () => {
    const cls = inputFieldStyles({ variant: "field" });
    expect(cls).toContain("font-pretendard");
    expect(cls).not.toContain("font-pretendard-medium");
    expect(cls).toContain("text-body-2-reading");
    expect(cls).toContain("text-text-normal");
  });

  test("pill(Search) 는 Pretendard Medium 16(heading-3-medium)", () => {
    const cls = inputFieldStyles({ variant: "pill" });
    expect(cls).toContain("font-pretendard-medium");
    expect(cls).toContain("text-heading-3-medium");
    expect(cls).toContain("text-text-normal");
  });
});

describe("InputField 입력 컴포넌트", () => {
  test("TextInputComponent 를 주면 기본 입력 대신 그 컴포넌트로 그리고 clear 버튼은 그대로 둔다", async () => {
    const CustomInput = (props: TextInputProps) => (
      <TextInput {...props} testID="custom-input" />
    );
    await render(
      <Input variant="field">
        <InputField
          TextInputComponent={CustomInput}
          value="https://toss.tech"
          onChangeText={jest.fn()}
        />
      </Input>,
    );
    expect(screen.getByTestId("custom-input")).toHaveProp(
      "value",
      "https://toss.tech",
    );
    expect(screen.getByLabelText("입력 지우기")).toBeOnTheScreen();
  });
});

describe("InputField clear 버튼", () => {
  test("값이 있으면 clear(X) 버튼이 나타난다", async () => {
    await render(
      <Input variant="field">
        <InputField
          placeholder="폴더"
          value="디자인"
          onChangeText={jest.fn()}
        />
      </Input>,
    );
    expect(screen.getByLabelText("입력 지우기")).toBeOnTheScreen();
  });

  test("clear 버튼을 누르면 값이 지워진다(onChangeText 빈 문자열)", async () => {
    const onChangeText = jest.fn();
    await render(
      <Input variant="field">
        <InputField
          placeholder="폴더"
          value="디자인"
          onChangeText={onChangeText}
        />
      </Input>,
    );
    fireEvent.press(screen.getByLabelText("입력 지우기"));
    expect(onChangeText).toHaveBeenCalledWith("");
  });

  // 왼쪽은 글자 칸과의 간격(8)까지만 — 더 넓히면 주소 끝을 누를 때 입력이 지워진다.
  test("clear 버튼은 보이는 크기(16)는 두고 글자 칸을 덮지 않게 터치 타깃을 44 로 넓힌다", async () => {
    await render(
      <Input variant="field">
        <InputField
          placeholder="폴더"
          value="디자인"
          onChangeText={jest.fn()}
        />
      </Input>,
    );
    expect(screen.getByLabelText("입력 지우기").props.hitSlop).toEqual({
      top: 14,
      bottom: 14,
      left: 8,
      right: 20,
    });
    expect(inputStyles({ variant: "field" })).toContain("gap-2");
  });

  test("값이 비어 있으면 clear 버튼이 없다", async () => {
    await render(
      <Input variant="field">
        <InputField placeholder="폴더" value="" onChangeText={jest.fn()} />
      </Input>,
    );
    expect(screen.queryByLabelText("입력 지우기")).toBeNull();
  });

  test("clearable=false 면 값이 있어도 clear 버튼이 없다", async () => {
    await render(
      <Input variant="field">
        <InputField
          placeholder="폴더"
          value="디자인"
          clearable={false}
          onChangeText={jest.fn()}
        />
      </Input>,
    );
    expect(screen.queryByLabelText("입력 지우기")).toBeNull();
  });
});

describe("공유 익스텐션 플래그", () => {
  afterEach(() => {
    globalThis.__promise9ShareExtension = undefined;
  });

  test("익스텐션에서는 allowFontScaling 을 끈다", async () => {
    globalThis.__promise9ShareExtension = true;
    await render(
      <Input variant="field">
        <InputField placeholder="입력" />
      </Input>,
    );
    expect(screen.getByPlaceholderText("입력").props.allowFontScaling).toBe(
      false,
    );
  });

  test("앱에서는 기본값을 건드리지 않는다", async () => {
    await render(
      <Input variant="field">
        <InputField placeholder="입력" />
      </Input>,
    );
    expect(
      screen.getByPlaceholderText("입력").props.allowFontScaling,
    ).toBeUndefined();
  });
});

// Safari 는 <input> 의 최소 폭(min-width: auto)을 Chrome 보다 넓게 잡아 flex 안에서 줄어들지 않고
// 우측 clear(X) 버튼을 컨테이너 밖으로 밀어냈다 — 필드는 내용 폭보다 작아질 수 있어야 한다.
describe("InputField 폭", () => {
  test("flex 안에서 내용 폭보다 줄어들 수 있다(min-w-0)", () => {
    expect(inputFieldStyles({ variant: "field" })).toContain("min-w-0");
    expect(inputFieldStyles({ variant: "pill" })).toContain("min-w-0");
  });
});
