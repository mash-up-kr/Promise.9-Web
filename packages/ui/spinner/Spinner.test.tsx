import { render, screen } from "@testing-library/react-native";

import { Spinner } from "./Spinner";

jest.mock("../icon/SpinnerArcIcon", () => {
  const { View } = jest.requireActual("react-native");
  return {
    SpinnerArcIcon: (props: object) => (
      <View testID="icon-spinner-arc" {...props} />
    ),
  };
});

describe("Spinner", () => {
  test("progressbar 역할로 조회된다", async () => {
    await render(<Spinner />);
    expect(screen.getByRole("progressbar")).toBeOnTheScreen();
  });

  test.each([
    ["small", 16],
    ["medium", 20],
    ["large", 24],
  ] as const)("%s 는 시안의 270° 호를 %ipx 로 그린다", async (size, px) => {
    await render(<Spinner size={size} />);
    expect(screen.getByTestId("icon-spinner-arc").props.size).toBe(px);
  });

  test.each([
    ["on-light", "#000000"],
    ["on-dark", "#ffffff"],
  ] as const)("%s 호는 %s 로 채운다", async (tone, color) => {
    await render(<Spinner tone={tone} />);
    expect(screen.getByTestId("icon-spinner-arc").props.color).toBe(color);
  });
});
