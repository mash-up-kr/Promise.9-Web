import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, NativeModules } from "react-native";

import { Toggle } from "./Toggle";

const { NativeAnimatedModule } = NativeModules;
const isReduceMotionEnabled = jest.mocked(
  AccessibilityInfo.isReduceMotionEnabled,
);

afterEach(() => {
  isReduceMotionEnabled.mockImplementation(() => Promise.resolve(false));
});

// 동작 줄이기 설정은 비동기로 읽힌다 — 읽힌 뒤의 전환을 본다.
async function renderSettled(value: boolean) {
  const onChange = jest.fn();
  const result = await render(<Toggle value={value} onChange={onChange} />);
  await act(async () => {});
  NativeAnimatedModule.startAnimatingNode.mockClear();
  return { ...result, onChange };
}

describe("Toggle", () => {
  it("탭하면 반전된 값으로 onChange 를 부른다", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(<Toggle value={false} onChange={onChange} />);

    await user.press(screen.getByRole("switch"));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("checked 접근성 상태가 value 를 반영한다", async () => {
    const onChange = jest.fn();
    const { rerender } = await render(
      <Toggle value={false} onChange={onChange} />,
    );
    expect(screen.getByRole("switch").props.accessibilityState.checked).toBe(
      false,
    );

    await rerender(<Toggle value onChange={onChange} />);
    expect(screen.getByRole("switch").props.accessibilityState.checked).toBe(
      true,
    );
  });

  it("처음 그릴 때는 움직이지 않는다", async () => {
    await renderSettled(true);

    expect(NativeAnimatedModule.startAnimatingNode).not.toHaveBeenCalled();
  });

  it("값이 바뀌면 전환 애니메이션을 시작한다", async () => {
    const { rerender, onChange } = await renderSettled(false);

    await rerender(<Toggle value onChange={onChange} />);

    expect(NativeAnimatedModule.startAnimatingNode).toHaveBeenCalled();
  });

  it("동작 줄이기가 켜져 있으면 애니메이션 없이 바로 바뀐다", async () => {
    isReduceMotionEnabled.mockResolvedValue(true);
    const { rerender, onChange } = await renderSettled(false);

    await rerender(<Toggle value onChange={onChange} />);

    expect(NativeAnimatedModule.startAnimatingNode).not.toHaveBeenCalled();
    expect(screen.getByRole("switch").props.accessibilityState.checked).toBe(
      true,
    );
  });
});
