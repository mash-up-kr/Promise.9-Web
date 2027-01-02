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
    // 설정을 읽은 뒤 다시 도는 effect 까지 포함해 마운트 전체를 본다.
    NativeAnimatedModule.startAnimatingNode.mockClear();
    await render(<Toggle value onChange={jest.fn()} />);
    await act(async () => {});

    expect(NativeAnimatedModule.startAnimatingNode).not.toHaveBeenCalled();
  });

  it("전환 중에 동작 줄이기 설정이 바뀌어도 진행 중인 전환을 멈추지 않는다", async () => {
    jest.useFakeTimers();
    try {
      const { rerender, onChange } = await renderSettled(false);
      await rerender(<Toggle value onChange={onChange} />);
      NativeAnimatedModule.stopAnimation.mockClear();

      const addEventListener: jest.Mock = jest.mocked(
        AccessibilityInfo.addEventListener,
      );
      const [, onReduceMotionChange] = addEventListener.mock.calls
        .filter(([eventName]) => eventName === "reduceMotionChanged")
        .at(-1);
      await act(async () => {
        onReduceMotionChange(true);
      });

      expect(NativeAnimatedModule.stopAnimation).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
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
