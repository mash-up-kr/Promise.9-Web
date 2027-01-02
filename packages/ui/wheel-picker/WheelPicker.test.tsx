import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import {
  offsetToIndex,
  WheelPicker,
  WheelPickerGroup,
  wheelLabelStyles,
} from "./WheelPicker";

const ITEMS = [
  { value: 0, label: "00" },
  { value: 15, label: "15" },
  { value: 30, label: "30" },
  { value: 45, label: "45" },
];

describe("WheelPicker", () => {
  test("offset → index 는 44 단위 반올림, 범위 클램프", () => {
    expect(offsetToIndex(0, 4)).toBe(0);
    expect(offsetToIndex(66, 4)).toBe(2);
    expect(offsetToIndex(88, 4)).toBe(2);
    expect(offsetToIndex(9999, 4)).toBe(3);
  });

  test("스크롤 멈춤 시 가장 가까운 항목으로 onChange", async () => {
    const onChange = jest.fn();
    await render(
      <WheelPicker
        items={ITEMS}
        selectedValue={0}
        onChange={onChange}
        testID="wheel"
      />,
    );
    fireEvent(screen.getByTestId("wheel"), "momentumScrollEnd", {
      nativeEvent: { contentOffset: { y: 88 } },
    });
    expect(onChange).toHaveBeenCalledWith(30);
  });

  test("모든 라벨을 렌더링한다", async () => {
    await render(
      <WheelPicker items={ITEMS} selectedValue={15} onChange={jest.fn()} />,
    );
    for (const item of ITEMS) expect(screen.getByText(item.label)).toBeTruthy();
  });

  test("빈 items 로 momentumScrollEnd 를 fire 해도 throw 하지 않는다", async () => {
    const onChange = jest.fn();
    await render(
      <WheelPicker
        items={[]}
        selectedValue={0}
        onChange={onChange}
        testID="wheel"
      />,
    );
    fireEvent(screen.getByTestId("wheel"), "momentumScrollEnd", {
      nativeEvent: { contentOffset: { y: 0 } },
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  test("첫 항목과 끝 항목도 휠 가운데에 설 수 있게 위아래를 비운다", async () => {
    await render(
      <WheelPicker
        items={ITEMS}
        selectedValue={0}
        onChange={jest.fn()}
        testID="wheel"
      />,
    );
    const wheel = screen.getByTestId("wheel");
    // 시안 106:11012: 높이 136 안에 44 행 — 위아래 (136 - 44) / 2
    expect(StyleSheet.flatten(wheel.props.contentContainerStyle)).toEqual({
      paddingVertical: 46,
    });
    expect(wheel.props.snapToInterval).toBe(44);
  });

  test("여러 휠을 묶어도 강조 막대는 하나다", async () => {
    await render(
      <WheelPickerGroup>
        <WheelPicker items={ITEMS} selectedValue={0} onChange={jest.fn()} />
        <WheelPicker items={ITEMS} selectedValue={15} onChange={jest.fn()} />
      </WheelPickerGroup>,
    );
    expect(screen.getAllByTestId("wheel-highlight")).toHaveLength(1);
  });
});

// jest 는 className 을 해석하지 않으므로 tv 매핑을 직접 단언한다(expo-pitfalls).
// 시안 106:11012 · 106:10981: 숫자 22/20, 오전 · 오후 20/18, 모두 Regular.
describe("wheelLabelStyles", () => {
  test.each([
    ["medium", true, "text-title", "text-text-strong"],
    ["medium", false, "text-heading-1", "text-text-alternative"],
    ["small", true, "text-heading-1", "text-text-strong"],
    ["small", false, "text-heading-2", "text-text-alternative"],
  ] as const)("%s · 선택 %s → %s %s", (size, isSelected, fontSize, color) => {
    const classNames = wheelLabelStyles({ size, isSelected }).split(" ");
    expect(classNames).toEqual(
      expect.arrayContaining([
        fontSize,
        color,
        "font-pretendard",
        "font-normal",
      ]),
    );
  });
});
