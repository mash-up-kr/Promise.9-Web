import { folderKeys } from "@shared/entities/folder/folder.keys";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createElement, Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  FolderSection,
  FolderSectionFrame,
} from "@/sidepanel/components/FolderSection";

// 캐시를 직접 시딩해 queryFn 은 호출되지 않는다 — client 의 env 요구만 피한다.
vi.mock("@shared/api", () => ({ apiClient: { get: vi.fn() } }));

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

describe("FolderSection", () => {
  // #299 D1 — 팔레트 밖 색(기본색 #000000)은 보관함·링크 상세처럼 회색 폴더로 그린다.
  it("팔레트에 없는 색의 폴더는 회색 글리프, 팔레트 색은 그 색으로 그린다", async () => {
    const client = new QueryClient();
    client.setQueryData(folderKeys.list(), {
      systemFolders: {
        all: { linkCount: 0 },
        uncategorized: { linkCount: 0 },
        favorite: { linkCount: 0 },
        recentlyDeleted: { linkCount: 0 },
      },
      folders: [
        {
          folderId: 1,
          folderName: "기본색",
          color: "#000000",
          linkCount: 0,
          lastSavedAt: null,
        },
        {
          folderId: 2,
          folderName: "디자인",
          color: "#d5d76a",
          linkCount: 0,
          lastSavedAt: null,
        },
      ],
    });
    render(
      <QueryClientProvider client={client}>
        <Suspense fallback={null}>
          <FolderSection
            selectedFolderId={null}
            onSelect={vi.fn()}
            onCreateFolder={vi.fn()}
          />
        </Suspense>
      </QueryClientProvider>,
    );

    const glyphFill = (name: string) =>
      screen
        .getByRole("button", { name })
        .querySelector("path")
        ?.getAttribute("fill");
    expect(glyphFill("기본색")).toBe("var(--color-folder-gray)");
    expect(glyphFill("디자인")).toBe("#d5d76a");
  });
});
