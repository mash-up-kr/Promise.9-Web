import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DatePickerScreen } from "@/sidepanel/screens/DatePickerScreen";

// 어떤 글리프를 어떤 크기로 그리는지 보려고 해당 아이콘만 testid 스텁으로 바꾼다.
vi.mock("lucide-react-native", async (importOriginal) => {
  const stub =
    (testId: string) =>
    ({ size, strokeWidth }: { size?: number; strokeWidth?: number }) =>
      createElement("span", {
        "data-testid": testId,
        "data-size": size,
        "data-stroke-width": strokeWidth,
      });
  return {
    ...(await importOriginal<typeof import("lucide-react-native")>()),
    ChevronLeft: stub("icon-chevron-left"),
    ChevronRight: stub("icon-chevron-right"),
    ChevronDown: stub("icon-chevron-down"),
  };
});

const renderScreen = () =>
  render(
    <DatePickerScreen
      value={new Date(2027, 0, 15)}
      today={new Date(2027, 0, 1)}
      onCancel={vi.fn()}
      onConfirm={vi.fn()}
    />,
  );

afterEach(cleanup);

describe("DatePickerScreen 아이콘", () => {
  // Figma date picker Month Nav: 32 버튼 안 24px chevron · 선 2(#276).
  it("월 이동 버튼은 시안의 24px chevron 을 쓴다", () => {
    renderScreen();

    const previous = within(
      screen.getByRole("button", { name: "이전 달" }),
    ).getByTestId("icon-chevron-left");
    const next = within(
      screen.getByRole("button", { name: "다음 달" }),
    ).getByTestId("icon-chevron-right");

    for (const icon of [previous, next]) {
      expect(icon.dataset.size).toBe("24");
      expect(icon.dataset.strokeWidth).toBe("2");
    }
  });

  // Figma: 닫힘(date picker)은 chevron-right, 펼침(date picker-month)은 chevron-down(#276).
  it("월 선택 토글은 닫혀 있으면 → 를, 펼치면 ↓ 를 가리킨다", async () => {
    const user = userEvent.setup();
    renderScreen();
    const toggle = screen.getByRole("button", { name: /2027년 1월/ });

    expect(
      within(toggle).getByTestId("icon-chevron-right"),
    ).toBeInTheDocument();

    await user.click(toggle);

    expect(within(toggle).getByTestId("icon-chevron-down")).toBeInTheDocument();
    expect(within(toggle).queryByTestId("icon-chevron-right")).toBeNull();
  });
});
