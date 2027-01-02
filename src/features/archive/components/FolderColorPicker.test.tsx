import { FOLDER_COLOR_OPTIONS } from "@shared/folder/folder.constants";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { FolderColorPicker } from "./FolderColorPicker";

describe("FolderColorPicker", () => {
  test("모든 색상 옵션을 렌더한다", async () => {
    await render(<FolderColorPicker value="blue" onChange={jest.fn()} />);
    for (const color of FOLDER_COLOR_OPTIONS) {
      expect(screen.getByTestId(`folder-color-${color}`)).toBeOnTheScreen();
    }
  });

  test("색 버튼은 팔레트 순서대로 한국어 색 이름으로 읽힌다", async () => {
    await render(<FolderColorPicker value="blue" onChange={jest.fn()} />);
    expect(
      screen
        .getAllByRole("button")
        .map((swatch) => swatch.props.accessibilityLabel),
    ).toEqual([
      "연두색",
      "노란색",
      "주황색",
      "다홍색",
      "빨간색",
      "분홍색",
      "라임색",
      "초록색",
      "민트색",
      "파란색",
      "청회색",
      "보라색",
    ]);
  });

  test("선택된 색상만 selected 상태로 표시한다", async () => {
    await render(<FolderColorPicker value="blue" onChange={jest.fn()} />);
    expect(
      screen.getByTestId("folder-color-blue").props.accessibilityState.selected,
    ).toBe(true);
    expect(
      screen.getByTestId("folder-color-red").props.accessibilityState.selected,
    ).toBe(false);
  });

  // react-native-web 은 accessibilityState 를 내보내지 않는다(#317).
  test("웹에는 고른 색을 aria-pressed 로 알린다", async () => {
    await render(<FolderColorPicker value="blue" onChange={jest.fn()} />);
    expect(screen.getByTestId("folder-color-blue")).toHaveProp(
      "aria-pressed",
      true,
    );
    expect(screen.getByTestId("folder-color-red")).toHaveProp(
      "aria-pressed",
      false,
    );
  });

  test("색상을 누르면 해당 색상으로 onChange 를 호출한다", async () => {
    const onChange = jest.fn();
    await render(<FolderColorPicker value="blue" onChange={onChange} />);
    fireEvent.press(screen.getByTestId("folder-color-red"));
    expect(onChange).toHaveBeenCalledWith("red");
  });
});
