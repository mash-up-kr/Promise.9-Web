import { render, screen, userEvent } from "@testing-library/react-native";

import { TitleEditButton } from "./TitleEditButton";

test("수정 전에는 '제목 수정', 수정 중에는 '제목 수정 완료' 버튼이다", async () => {
  const { rerender } = await render(
    <TitleEditButton isEditing={false} onPress={jest.fn()} />,
  );
  expect(screen.getByRole("button", { name: "제목 수정" })).toBeOnTheScreen();

  await rerender(<TitleEditButton isEditing onPress={jest.fn()} />);
  expect(
    screen.getByRole("button", { name: "제목 수정 완료" }),
  ).toBeOnTheScreen();
});

test("누르면 onPress 를 부른다", async () => {
  const onPress = jest.fn();
  await render(<TitleEditButton isEditing={false} onPress={onPress} />);
  await userEvent.setup().press(screen.getByRole("button"));
  expect(onPress).toHaveBeenCalledTimes(1);
});
