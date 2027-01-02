import { render, screen, userEvent } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LoadError } from "./LoadError";

test("공용 오류 문구를 보여주고, 다시 불러오기를 누르면 onRetry 를 부른다", async () => {
  const onRetry = jest.fn();
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 375, height: 812 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <LoadError onRetry={onRetry} />
    </SafeAreaProvider>,
  );

  expect(screen.getByText("일시적인 오류가 발생했어요")).toBeOnTheScreen();
  expect(screen.getByText("잠시 후 다시 시도해주세요")).toBeOnTheScreen();
  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "다시 불러오기" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
