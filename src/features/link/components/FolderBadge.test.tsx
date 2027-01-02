import type { LinkFolderRef } from "@shared/types/link.types";
import { fireEvent, render, screen } from "@testing-library/react-native";

// 칩이 어떤 색으로 폴더 아이콘을 그리는지 보려고 색을 prop 으로 드러내는 스텁으로 바꾼다.
jest.mock("@promise9/ui/icon/FolderIcon", () => {
  const { View } = jest.requireActual("react-native");
  return {
    FolderIcon: ({ color }: { color?: string }) => (
      <View testID="folder-icon" color={color} />
    ),
  };
});

import { FolderBadge } from "./FolderBadge";

const FOLDER: LinkFolderRef = { folderId: 1, folderName: "디자인" };

describe("FolderBadge", () => {
  test("폴더가 지정되면 폴더명을 렌더하고 '폴더선택'은 노출하지 않는다", async () => {
    await render(<FolderBadge folder={FOLDER} folderColor="purple" />);
    expect(screen.getByText("디자인")).toBeOnTheScreen();
    expect(screen.queryByText("폴더선택")).toBeNull();
  });

  test("폴더가 없으면(미분류) '미분류'와 '폴더선택'을 함께 노출한다", async () => {
    await render(<FolderBadge folder={null} />);
    expect(screen.getByText("미분류")).toBeOnTheScreen();
    expect(screen.getByText("폴더선택")).toBeOnTheScreen();
  });

  // #299 D15 — 시안 Folder Chip 의 Color=Gray(106:10395): r8 · gray-700 배경, 글자 white/60, 아이콘 white/50.
  // 미분류(1657:20752)와 팔레트 밖 색 폴더가 이 변형을 함께 쓴다.
  test.each([
    ["미분류", null],
    ["디자인", FOLDER],
  ])("%s: 회색 칩은 시안 Color=Gray 로 그린다", async (name, folder) => {
    await render(<FolderBadge folder={folder} folderColor="gray" />);
    const label = screen.getByText(name);
    expect(label.props.className).toContain("text-label-2-semibold");
    expect(label.props.className).toContain("text-opacity-white-60");
    expect(label.parent?.props.className).toContain("bg-gray-700");
    expect(label.parent?.props.className).toContain("rounded-lg");
    expect(screen.getByTestId("folder-icon").props.color).toBe(
      "rgba(255, 255, 255, 0.5)",
    );
  });

  test("미분류 상태에서 '폴더선택'을 누르면 onSelectFolder 가 호출된다", async () => {
    const onSelectFolder = jest.fn();
    await render(<FolderBadge folder={null} onSelectFolder={onSelectFolder} />);
    fireEvent.press(screen.getByText("폴더선택"));
    expect(onSelectFolder).toHaveBeenCalledTimes(1);
  });

  test("지정 폴더 칩을 누르면 onOpenFolder 가 호출된다", async () => {
    const onOpenFolder = jest.fn();
    await render(
      <FolderBadge
        folder={FOLDER}
        folderColor="purple"
        onOpenFolder={onOpenFolder}
      />,
    );
    fireEvent.press(screen.getByRole("button", { name: "디자인 폴더 열기" }));
    expect(onOpenFolder).toHaveBeenCalledTimes(1);
  });
});
