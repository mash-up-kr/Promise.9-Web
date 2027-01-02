import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useEffect } from "react";
import { AccessibilityInfo, Text } from "react-native";

import { ReminderCardTransition } from "./ReminderCardTransition";

const isReduceMotionEnabled = jest.mocked(
  AccessibilityInfo.isReduceMotionEnabled,
);
const OFF_TEXT = "잊지 않도록 다시 알려드려요";

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  isReduceMotionEnabled.mockImplementation(() => Promise.resolve(false));
});

async function layout(testId: string, height: number) {
  await fireEvent(screen.getByTestId(testId), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 335, height } },
  });
}

// 설정을 읽고 지금 높이를 잰 뒤(전환의 출발점)의 화면을 돌려준다.
async function renderMeasured(isOn: boolean) {
  const view = await render(
    <ReminderCardTransition>
      {isOn ? <Text>카드</Text> : null}
    </ReminderCardTransition>,
  );
  await act(async () => {});
  await layout("reminder-card-transition", isOn ? 205 : 54);
  return view;
}

async function finishTransition() {
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
}

it("꺼져 있으면 안내 줄만, 켜져 있으면 카드만 보인다", async () => {
  const { rerender } = await render(
    <ReminderCardTransition>{null}</ReminderCardTransition>,
  );
  expect(screen.getByText(OFF_TEXT)).toBeOnTheScreen();
  expect(screen.queryByText("카드")).toBeNull();

  await rerender(
    <ReminderCardTransition>
      <Text>카드</Text>
    </ReminderCardTransition>,
  );
  expect(screen.getByText("카드")).toBeOnTheScreen();
  expect(screen.queryByText(OFF_TEXT)).toBeNull();
});

it("켜면 안내 줄이 사라지는 동안 카드가 나타나고, 전환이 끝나면 카드만 남는다", async () => {
  const { rerender } = await renderMeasured(false);

  await rerender(
    <ReminderCardTransition>
      <Text>카드</Text>
    </ReminderCardTransition>,
  );
  expect(screen.getByText(OFF_TEXT)).toBeOnTheScreen();
  expect(screen.getByText("카드")).toBeOnTheScreen();

  await layout("reminder-card-transition-incoming", 205);
  await finishTransition();
  expect(screen.queryByText(OFF_TEXT)).toBeNull();
  expect(screen.getByText("카드")).toBeOnTheScreen();
});

it("끄면 카드가 사라지는 동안 남아 있다가, 전환이 끝나면 안내 줄만 남는다", async () => {
  const { rerender } = await renderMeasured(true);

  await rerender(<ReminderCardTransition>{null}</ReminderCardTransition>);
  expect(screen.getByText("카드")).toBeOnTheScreen();
  expect(screen.getByText(OFF_TEXT)).toBeOnTheScreen();

  await layout("reminder-card-transition-incoming", 54);
  await finishTransition();
  expect(screen.queryByText("카드")).toBeNull();
  expect(screen.getByText(OFF_TEXT)).toBeOnTheScreen();
});

// 다시 마운트되면 주사위 흔들림·포커스처럼 카드 안의 상태가 전환 끝에 끊긴다.
it("켜는 전환이 끝나도 카드를 다시 마운트하지 않는다", async () => {
  const onMount = jest.fn();
  function Card() {
    useEffect(onMount, []);
    return <Text>카드</Text>;
  }
  const { rerender } = await renderMeasured(false);

  await rerender(
    <ReminderCardTransition>
      <Card />
    </ReminderCardTransition>,
  );
  await layout("reminder-card-transition-incoming", 205);
  await finishTransition();

  expect(onMount).toHaveBeenCalledTimes(1);
});

it("동작 줄이기가 켜져 있으면 전환 없이 바로 바뀐다", async () => {
  isReduceMotionEnabled.mockResolvedValue(true);
  const { rerender } = await renderMeasured(false);

  await rerender(
    <ReminderCardTransition>
      <Text>카드</Text>
    </ReminderCardTransition>,
  );
  expect(screen.getByText("카드")).toBeOnTheScreen();
  expect(screen.queryByText(OFF_TEXT)).toBeNull();
});
