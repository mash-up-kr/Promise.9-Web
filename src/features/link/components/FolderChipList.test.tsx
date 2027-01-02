import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  render,
  screen,
  userEvent,
  within,
} from "@testing-library/react-native";
import { Suspense } from "react";

// client.ts 는 import 시 EXPO_PUBLIC_API_BASE_URL 를 요구하므로 apiClient 만 mock 한다.
// 캐시를 직접 시딩해 queryFn 은 호출되지 않는다.
jest.mock("@shared/api", () => ({ apiClient: { get: jest.fn() } }));
// 칩마다 어떤 색으로 폴더 아이콘을 그리는지 보려고 색을 prop 으로 드러내는 스텁으로 바꾼다.
jest.mock("@promise9/ui/icon/FolderIcon", () => {
  const { View } = jest.requireActual("react-native");
  return {
    FolderIcon: ({ color }: { color?: string }) => (
      <View testID="folder-icon" color={color} />
    ),
  };
});

import { folderKeys } from "@shared/entities/folder/folder.keys";

import { FolderChipList } from "./FolderChipList";

const FOLDERS_RESPONSE = {
  systemFolders: {
    all: { linkCount: 3 },
    uncategorized: { linkCount: 1 },
    favorite: { linkCount: 0 },
    recentlyDeleted: { linkCount: 0 },
  },
  folders: [
    {
      folderId: 1,
      folderName: "디자인",
      color: "#d5d76a",
      linkCount: 2,
      lastSavedAt: null,
    },
    {
      folderId: 2,
      folderName: "개발",
      color: "#6a9fd7",
      linkCount: 1,
      lastSavedAt: null,
    },
  ],
};

const renderList = async (props: {
  value: number | null;
  onChange: jest.Mock;
  onAddFolder?: jest.Mock;
}) => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(folderKeys.list(), FOLDERS_RESPONSE);
  await render(
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={null}>
        <FolderChipList
          value={props.value}
          onChange={props.onChange}
          onAddFolder={props.onAddFolder ?? jest.fn()}
        />
      </Suspense>
    </QueryClientProvider>,
  );
  return queryClient;
};

describe("FolderChipList", () => {
  it("미분류 + 폴더 순서대로 칩을 그린다", async () => {
    await renderList({ value: null, onChange: jest.fn() });
    expect(screen.getByText("미분류")).toBeTruthy();
    expect(screen.getByText("디자인")).toBeTruthy();
    expect(screen.getByText("개발")).toBeTruthy();
  });

  it("칩 탭 → onChange(folderId), 미분류 탭 → onChange(null)", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await renderList({ value: null, onChange });
    await user.press(screen.getByText("디자인"));
    expect(onChange).toHaveBeenCalledWith(1);
    await user.press(screen.getByText("미분류"));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  // react-native-web 은 accessibilityState 를 내보내지 않아 aria-pressed 를 함께 둔다(#317).
  it("고른 칩만 앱에는 selected, 웹에는 aria-pressed 로 알린다", async () => {
    await renderList({ value: 1, onChange: jest.fn() });
    const chosen = screen.getByRole("button", { name: "디자인" });
    const others = ["미분류", "개발"].map((name) =>
      screen.getByRole("button", { name }),
    );

    expect(chosen).toBeSelected();
    expect(chosen).toHaveProp("aria-pressed", true);
    for (const other of others) {
      expect(other).not.toBeSelected();
      expect(other).toHaveProp("aria-pressed", false);
    }
  });

  // #266 — 선택한 칩만 테두리가 빠지면 칩 폭이 2px 줄어 뒤 칩들이 당겨진다.
  it("선택한 칩도 비선택 칩과 같은 폭의 테두리를 둔다(투명)", async () => {
    await renderList({ value: 1, onChange: jest.fn() });
    const selected: string = screen.getByRole("button", { name: "디자인" })
      .props.className;
    const unselected: string = screen.getByRole("button", { name: "개발" })
      .props.className;
    expect(unselected.split(" ")).toContain("border");
    expect(selected.split(" ")).toContain("border");
    expect(selected.split(" ")).toContain("border-transparent");
  });

  // #299 D1 — 팔레트 밖 색(기본색 #000000 등)은 보관함·링크 상세처럼 회색 폴더로 그린다.
  it("팔레트 색은 그 색으로, 팔레트에 없는 색은 회색으로 폴더 아이콘을 그린다", async () => {
    await renderList({ value: null, onChange: jest.fn() });
    const iconColor = (name: string) =>
      within(screen.getByRole("button", { name })).getByTestId("folder-icon")
        .props.color;
    expect(iconColor("디자인")).toBe("#d5d76a");
    expect(iconColor("개발")).toBe("#65656B");
  });

  it("'+' 탭 → onAddFolder 호출", async () => {
    const user = userEvent.setup();
    const onAddFolder = jest.fn();
    await renderList({ value: null, onChange: jest.fn(), onAddFolder });
    await user.press(screen.getByRole("button", { name: "폴더 추가" }));
    expect(onAddFolder).toHaveBeenCalled();
  });

  it("새 폴더가 목록에 나타나면 자동 선택한다", async () => {
    const onChange = jest.fn();
    const queryClient = await renderList({ value: null, onChange });
    queryClient.setQueryData(folderKeys.list(), {
      ...FOLDERS_RESPONSE,
      folders: [
        ...FOLDERS_RESPONSE.folders,
        {
          folderId: 9,
          folderName: "새폴더",
          color: "#b282cc",
          linkCount: 0,
          lastSavedAt: null,
        },
      ],
    });
    await screen.findByText("새폴더");
    expect(onChange).toHaveBeenCalledWith(9);
  });
});
