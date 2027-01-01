import { cleanup, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FolderSectionFrame } from "@/sidepanel/components/FolderSection";

// 어떤 글리프를 어떤 크기로 그리는지 보려고 해당 아이콘만 testid 스텁으로 바꾼다.
vi.mock("lucide-react-native", async (importOriginal) => ({
  ...(await importOriginal<typeof import("lucide-react-native")>()),
  Plus: ({ size, strokeWidth }: { size?: number; strokeWidth?: number }) =>
    createElement("span", {
      "data-testid": "icon-plus",
      "data-size": size,
      "data-stroke-width": strokeWidth,
    }),
}));

afterEach(cleanup);

describe("FolderSectionFrame", () => {
  // Figma Plus Button 106:8319: 24px · 선 길이 14 · 선 2(#276).
  it("새 폴더 버튼은 시안의 24px plus 를 쓴다", () => {
    render(
      <FolderSectionFrame onCreateFolder={vi.fn()}>{null}</FolderSectionFrame>,
    );

    const icon = within(
      screen.getByRole("button", { name: "새 폴더 만들기" }),
    ).getByTestId("icon-plus");

    expect(icon.dataset.size).toBe("24");
    expect(icon.dataset.strokeWidth).toBe("2");
  });
});
